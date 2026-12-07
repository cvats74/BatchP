-- =====================================================================
-- BachParty : payments v2  (partial / custom amounts)  -- safe to re-run
-- Run once in SQL Editor AFTER schema.sql, grants.sql and phase6.sql.
--  * payments: many payment entries per charge (submitted -> confirmed/rejected)
--  * guests write only through RPCs; admin writes the table directly (RLS)
--  * charges.status is DERIVED by triggers (unpaid / marked_paid / confirmed)
--  * charge_balances view: each charge with confirmed + pending totals
--  * existing marked_paid / confirmed charges are migrated into payments
-- The app never moves money; it records payments made outside it and the
-- organiser confirms them against the bank/UPI statement.
-- =====================================================================

-- ---------- 1. Table ----------
create table if not exists public.payments (
  id           uuid primary key default gen_random_uuid(),
  guest_id     uuid not null references public.guests(id) on delete cascade,
  charge_id    uuid references public.charges(id) on delete set null,  -- null = "on account"
  amount       numeric(10,2) not null check (amount > 0 and amount <= 1000000),
  method       text not null default 'upi' check (method in ('upi','cash','bank','other')),
  reference    text not null default '',   -- UTR / transaction id (optional)
  note         text not null default '',
  paid_on      date not null default ((now() at time zone 'Asia/Kolkata')::date),
  status       text not null default 'submitted' check (status in ('submitted','confirmed','rejected')),
  admin_note   text not null default '',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  confirmed_at timestamptz
);
create index if not exists payments_guest_idx  on public.payments(guest_id);
create index if not exists payments_charge_idx on public.payments(charge_id);
create index if not exists payments_status_idx on public.payments(status);

-- ---------- 2. RLS + privileges ----------
alter table public.payments enable row level security;
grant select, insert, update, delete on public.payments to authenticated;

drop policy if exists payments_select_own on public.payments;
create policy payments_select_own on public.payments
  for select to authenticated using (guest_id = public.my_guest_id());

drop policy if exists payments_admin on public.payments;
create policy payments_admin on public.payments
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------- 3. Keep updated_at fresh ----------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists payments_touch on public.payments;
create trigger payments_touch before update on public.payments
  for each row execute function public.touch_updated_at();

-- ---------- 4. Derive charges.status from payments ----------
create or replace function public.sync_charge_status(p_charge_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_amount numeric;
  v_conf   numeric;
  v_all    numeric;
  v_status text;
begin
  if p_charge_id is null then return; end if;

  select amount into v_amount from public.charges where id = p_charge_id;
  if not found then return; end if;

  select coalesce(sum(amount) filter (where status = 'confirmed'), 0),
         coalesce(sum(amount) filter (where status in ('confirmed','submitted')), 0)
    into v_conf, v_all
    from public.payments
   where charge_id = p_charge_id;

  v_status := case
    when v_amount = 0 or v_conf >= v_amount then 'confirmed'
    when v_all >= v_amount                  then 'marked_paid'
    else 'unpaid'
  end;

  update public.charges
     set status = v_status
   where id = p_charge_id and status is distinct from v_status;
end $$;

create or replace function public.payments_after_change()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    perform public.sync_charge_status(old.charge_id);
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    perform public.sync_charge_status(new.charge_id);
  end if;
  return null;
end $$;

drop trigger if exists payments_sync on public.payments;
create trigger payments_sync after insert or update or delete on public.payments
  for each row execute function public.payments_after_change();

create or replace function public.charges_after_change()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  perform public.sync_charge_status(new.id);
  return null;
end $$;

drop trigger if exists charges_sync on public.charges;
create trigger charges_sync after insert or update of amount on public.charges
  for each row execute function public.charges_after_change();

-- ---------- 5. Charge balances (RLS of the caller applies) ----------
create or replace view public.charge_balances
with (security_invoker = true) as
select c.*,
       coalesce(sum(p.amount) filter (where p.status = 'confirmed'), 0)::numeric(10,2) as confirmed_amount,
       coalesce(sum(p.amount) filter (where p.status = 'submitted'), 0)::numeric(10,2) as pending_amount
from public.charges c
left join public.payments p on p.charge_id = c.id
group by c.id;

grant select on public.charge_balances to authenticated;

-- ---------- 6. Guest RPCs (the only way guests write payments) ----------
create or replace function public.submit_payment(
  p_charge_id uuid,
  p_amount    numeric,
  p_method    text default 'upi',
  p_reference text default '',
  p_note      text default '',
  p_paid_on   date default null
)
returns public.payments
language plpgsql security definer set search_path = public
as $$
declare
  v_guest uuid := public.my_guest_id();
  v_row   public.payments;
begin
  if v_guest is null then raise exception 'not_logged_in'; end if;
  if p_amount is null or p_amount <= 0 or p_amount > 1000000 then
    raise exception 'bad_amount';
  end if;
  if p_method not in ('upi','cash','bank','other') then raise exception 'bad_method'; end if;
  if p_charge_id is not null and not exists (
       select 1 from public.charges where id = p_charge_id and guest_id = v_guest) then
    raise exception 'charge_not_found';
  end if;
  if (select count(*) from public.payments
       where guest_id = v_guest and status = 'submitted') >= 20 then
    raise exception 'too_many_pending';
  end if;

  insert into public.payments (guest_id, charge_id, amount, method, reference, note, paid_on)
  values (v_guest, p_charge_id, round(p_amount, 2), p_method,
          left(coalesce(p_reference, ''), 40), left(coalesce(p_note, ''), 140),
          coalesce(p_paid_on, (now() at time zone 'Asia/Kolkata')::date))
  returning * into v_row;
  return v_row;
end $$;

create or replace function public.update_my_payment(
  p_payment_id uuid,
  p_amount     numeric,
  p_method     text,
  p_reference  text,
  p_note       text,
  p_paid_on    date
)
returns public.payments
language plpgsql security definer set search_path = public
as $$
declare
  v_guest uuid := public.my_guest_id();
  v_row   public.payments;
begin
  if v_guest is null then raise exception 'not_logged_in'; end if;
  if p_amount is null or p_amount <= 0 or p_amount > 1000000 then
    raise exception 'bad_amount';
  end if;
  if p_method not in ('upi','cash','bank','other') then raise exception 'bad_method'; end if;

  update public.payments
     set amount    = round(p_amount, 2),
         method    = p_method,
         reference = left(coalesce(p_reference, ''), 40),
         note      = left(coalesce(p_note, ''), 140),
         paid_on   = coalesce(p_paid_on, paid_on)
   where id = p_payment_id and guest_id = v_guest and status = 'submitted'
   returning * into v_row;

  if not found then raise exception 'payment_not_editable'; end if;
  return v_row;
end $$;

create or replace function public.delete_my_payment(p_payment_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_guest uuid := public.my_guest_id();
begin
  if v_guest is null then raise exception 'not_logged_in'; end if;
  delete from public.payments
   where id = p_payment_id and guest_id = v_guest and status = 'submitted';
  if not found then raise exception 'payment_not_editable'; end if;
end $$;

-- Legacy button ("I've paid"): now records a submitted payment for the remaining amount.
create or replace function public.mark_charge_paid(p_charge_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_guest     uuid := public.my_guest_id();
  v_amount    numeric;
  v_paid      numeric;
  v_remaining numeric;
begin
  if v_guest is null then raise exception 'not_logged_in'; end if;

  select amount into v_amount
    from public.charges where id = p_charge_id and guest_id = v_guest;
  if not found then raise exception 'charge_not_found_or_not_unpaid'; end if;

  select coalesce(sum(amount), 0) into v_paid
    from public.payments
   where charge_id = p_charge_id and status in ('confirmed','submitted');

  v_remaining := v_amount - v_paid;
  if v_remaining <= 0 then raise exception 'charge_not_found_or_not_unpaid'; end if;

  insert into public.payments (guest_id, charge_id, amount, method, note)
  values (v_guest, p_charge_id, v_remaining, 'upi', 'Marked as paid');
end $$;

revoke all on function public.submit_payment(uuid, numeric, text, text, text, date)            from public, anon;
revoke all on function public.update_my_payment(uuid, numeric, text, text, text, date)        from public, anon;
revoke all on function public.delete_my_payment(uuid)                                         from public, anon;
revoke all on function public.mark_charge_paid(uuid)                                          from public, anon;
revoke all on function public.sync_charge_status(uuid)                                        from public, anon, authenticated;

grant execute on function public.submit_payment(uuid, numeric, text, text, text, date)        to authenticated;
grant execute on function public.update_my_payment(uuid, numeric, text, text, text, date)    to authenticated;
grant execute on function public.delete_my_payment(uuid)                                     to authenticated;
grant execute on function public.mark_charge_paid(uuid)                                      to authenticated;

-- ---------- 7. One-time migration of existing marked_paid / confirmed charges ----------
insert into public.payments (guest_id, charge_id, amount, method, status, note, confirmed_at)
select c.guest_id, c.id, c.amount, 'upi',
       case when c.status = 'confirmed' then 'confirmed' else 'submitted' end,
       'Migrated from earlier status',
       case when c.status = 'confirmed' then now() end
from public.charges c
where c.status in ('marked_paid', 'confirmed')
  and c.amount > 0
  and not exists (select 1 from public.payments p where p.charge_id = c.id);

-- Recompute every charge once (also turns zero-amount placeholders into 'confirmed').
do $$
declare r record;
begin
  for r in select id from public.charges loop
    perform public.sync_charge_status(r.id);
  end loop;
end $$;
