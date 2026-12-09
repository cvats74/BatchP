-- =====================================================================
-- BachParty : payments v3  (simple "pay any amount" flow)  -- safe to re-run
-- Run once in SQL Editor AFTER payments_v2.sql.
--  * payments.batch_id groups the rows created by ONE payment the guest made
--  * submit_payment_auto(): guest enters one amount; the server splits it across
--    their open charges (chosen charge first, then earliest due date). Anything
--    left over is stored as extra credit (charge_id null).
--  * update_my_payment_batch() / delete_my_payment_batch(): edit or remove a
--    payment (all of its split rows) while it is still waiting for confirmation
--  * admin_add_payment(): organiser records money received (cash etc.); it is
--    confirmed immediately and split the same way
-- The app never moves money. The organiser confirms against the bank statement.
-- =====================================================================

-- ---------- 1. Batch id (existing rows each get their own batch) ----------
alter table public.payments
  add column if not exists batch_id uuid not null default gen_random_uuid();
create index if not exists payments_batch_idx on public.payments(batch_id);

-- ---------- 2. Internal allocator (not callable from the app) ----------
create or replace function public._allocate_payment(
  p_guest        uuid,
  p_batch        uuid,
  p_amount       numeric,
  p_method       text,
  p_reference    text,
  p_note         text,
  p_paid_on      date,
  p_status       text,
  p_first_charge uuid
)
returns setof public.payments
language plpgsql security definer set search_path = public
as $$
declare
  v_left  numeric := round(p_amount, 2);
  v_alloc numeric;
  v_row   public.payments;
  r       record;
begin
  for r in
    select c.id,
           c.amount - coalesce((select sum(p.amount)
                                  from public.payments p
                                 where p.charge_id = c.id
                                   and p.status in ('confirmed', 'submitted')), 0) as remaining
      from public.charges c
     where c.guest_id = p_guest
     order by (c.id = p_first_charge) desc nulls last,
              c.due_date asc nulls last,
              c.created_at asc
  loop
    exit when v_left <= 0;
    if r.remaining > 0 then
      v_alloc := least(v_left, r.remaining);
      insert into public.payments
        (guest_id, charge_id, batch_id, amount, method, reference, note, paid_on, status, confirmed_at)
      values
        (p_guest, r.id, p_batch, v_alloc, p_method, p_reference, p_note, p_paid_on, p_status,
         case when p_status = 'confirmed' then now() end)
      returning * into v_row;
      return next v_row;
      v_left := v_left - v_alloc;
    end if;
  end loop;

  if v_left > 0 then
    insert into public.payments
      (guest_id, charge_id, batch_id, amount, method, reference, note, paid_on, status, confirmed_at)
    values
      (p_guest, null, p_batch, v_left, p_method, p_reference, p_note, p_paid_on, p_status,
       case when p_status = 'confirmed' then now() end)
    returning * into v_row;
    return next v_row;
  end if;

  return;
end $$;

revoke all on function public._allocate_payment(uuid, uuid, numeric, text, text, text, date, text, uuid)
  from public, anon, authenticated;

-- ---------- 3. Guest RPCs ----------
create or replace function public.submit_payment_auto(
  p_amount    numeric,
  p_method    text default 'upi',
  p_reference text default '',
  p_note      text default '',
  p_paid_on   date default null,
  p_charge_id uuid default null
)
returns setof public.payments
language plpgsql security definer set search_path = public
as $$
declare
  v_guest uuid := public.my_guest_id();
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if v_guest is null then raise exception 'not_logged_in'; end if;
  if p_amount is null or p_amount <= 0 or p_amount > 1000000 then raise exception 'bad_amount'; end if;
  if p_method not in ('upi','cash','bank','other') then raise exception 'bad_method'; end if;
  if p_paid_on is not null and p_paid_on > v_today + 1 then raise exception 'bad_date'; end if;
  if p_charge_id is not null and not exists (
       select 1 from public.charges where id = p_charge_id and guest_id = v_guest) then
    raise exception 'charge_not_found';
  end if;
  if (select count(*) from public.payments
       where guest_id = v_guest and status = 'submitted') >= 40 then
    raise exception 'too_many_pending';
  end if;

  return query
    select * from public._allocate_payment(
      v_guest, gen_random_uuid(), p_amount, p_method,
      left(coalesce(p_reference, ''), 40), left(coalesce(p_note, ''), 140),
      coalesce(p_paid_on, v_today), 'submitted', p_charge_id);
end $$;

create or replace function public.update_my_payment_batch(
  p_batch_id  uuid,
  p_amount    numeric,
  p_method    text,
  p_reference text,
  p_note      text,
  p_paid_on   date,
  p_charge_id uuid default null
)
returns setof public.payments
language plpgsql security definer set search_path = public
as $$
declare
  v_guest uuid := public.my_guest_id();
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if v_guest is null then raise exception 'not_logged_in'; end if;
  if p_amount is null or p_amount <= 0 or p_amount > 1000000 then raise exception 'bad_amount'; end if;
  if p_method not in ('upi','cash','bank','other') then raise exception 'bad_method'; end if;
  if p_paid_on is not null and p_paid_on > v_today + 1 then raise exception 'bad_date'; end if;
  if p_charge_id is not null and not exists (
       select 1 from public.charges where id = p_charge_id and guest_id = v_guest) then
    raise exception 'charge_not_found';
  end if;

  if not exists (select 1 from public.payments where batch_id = p_batch_id and guest_id = v_guest)
     or exists (select 1 from public.payments
                 where batch_id = p_batch_id and guest_id = v_guest and status <> 'submitted') then
    raise exception 'payment_not_editable';
  end if;

  delete from public.payments where batch_id = p_batch_id and guest_id = v_guest;

  return query
    select * from public._allocate_payment(
      v_guest, p_batch_id, p_amount, p_method,
      left(coalesce(p_reference, ''), 40), left(coalesce(p_note, ''), 140),
      coalesce(p_paid_on, v_today), 'submitted', p_charge_id);
end $$;

create or replace function public.delete_my_payment_batch(p_batch_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_guest uuid := public.my_guest_id();
begin
  if v_guest is null then raise exception 'not_logged_in'; end if;
  if not exists (select 1 from public.payments where batch_id = p_batch_id and guest_id = v_guest)
     or exists (select 1 from public.payments
                 where batch_id = p_batch_id and guest_id = v_guest and status <> 'submitted') then
    raise exception 'payment_not_editable';
  end if;
  delete from public.payments where batch_id = p_batch_id and guest_id = v_guest;
end $$;

-- ---------- 4. Admin RPC: money received (cash etc.), confirmed immediately ----------
create or replace function public.admin_add_payment(
  p_guest_id  uuid,
  p_amount    numeric,
  p_method    text default 'cash',
  p_note      text default '',
  p_paid_on   date default null,
  p_charge_id uuid default null
)
returns setof public.payments
language plpgsql security definer set search_path = public
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  if p_amount is null or p_amount <= 0 or p_amount > 1000000 then raise exception 'bad_amount'; end if;
  if p_method not in ('upi','cash','bank','other') then raise exception 'bad_method'; end if;
  if not exists (select 1 from public.guests where id = p_guest_id) then raise exception 'guest_not_found'; end if;

  return query
    select * from public._allocate_payment(
      p_guest_id, gen_random_uuid(), p_amount, p_method, '',
      left(coalesce(p_note, ''), 140), coalesce(p_paid_on, v_today), 'confirmed', p_charge_id);
end $$;

-- ---------- 5. Privileges ----------
revoke all on function public.submit_payment_auto(numeric, text, text, text, date, uuid)                 from public, anon;
revoke all on function public.update_my_payment_batch(uuid, numeric, text, text, text, date, uuid)       from public, anon;
revoke all on function public.delete_my_payment_batch(uuid)                                              from public, anon;
revoke all on function public.admin_add_payment(uuid, numeric, text, text, date, uuid)                   from public, anon;

grant execute on function public.submit_payment_auto(numeric, text, text, text, date, uuid)              to authenticated;
grant execute on function public.update_my_payment_batch(uuid, numeric, text, text, text, date, uuid)    to authenticated;
grant execute on function public.delete_my_payment_batch(uuid)                                           to authenticated;
grant execute on function public.admin_add_payment(uuid, numeric, text, text, date, uuid)                to authenticated;
