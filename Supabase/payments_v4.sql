-- =====================================================================
-- BachParty : payments v4  (consistency fixes)  -- safe to re-run
-- Run once in SQL Editor AFTER payments_v3.sql.
--
-- 1) Unallocated "extra credit" payments (charge_id null) are now applied to a
--    guest's open charges automatically (when a charge is created or raised,
--    and when a payment is edited, rejected or deleted). This removes the
--    mismatch where the top balance said "all paid" but an expense row still
--    said "you owe Rs 80".
-- 2) admin_adjust_batch(): atomic "adjust and confirm" that remembers what the
--    guest originally entered (claimed_amount) and why it changed (adjust_kind).
-- 3) One-time repair of existing data.
-- =====================================================================

-- ---------- 1. Audit columns ----------
alter table public.payments add column if not exists claimed_amount numeric(10,2);
alter table public.payments add column if not exists adjust_kind text;

alter table public.payments drop constraint if exists payments_adjust_kind_check;
alter table public.payments add constraint payments_adjust_kind_check
  check (adjust_kind is null or adjust_kind in ('corrected', 'returned'));

-- ---------- 2. Apply unallocated credit to open charges ----------
create or replace function public.apply_credit(p_guest uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  cr     record;
  ch     record;
  v_left numeric;
  v_take numeric;
begin
  if p_guest is null then return; end if;

  perform set_config('bachparty.in_credit', '1', true);   -- stop trigger recursion

  for cr in
    select * from public.payments
     where guest_id = p_guest
       and charge_id is null
       and status in ('confirmed', 'submitted')
     order by created_at, id
  loop
    v_left := cr.amount;

    for ch in
      select c.id,
             c.amount - coalesce((select sum(p.amount)
                                    from public.payments p
                                   where p.charge_id = c.id
                                     and p.status in ('confirmed', 'submitted')), 0) as remaining
        from public.charges c
       where c.guest_id = p_guest
       order by c.due_date asc nulls last, c.created_at asc
    loop
      exit when v_left <= 0;
      if ch.remaining > 0 then
        v_take := least(v_left, ch.remaining);
        if v_take >= v_left then
          -- the whole (remaining) credit row belongs to this charge
          update public.payments set charge_id = ch.id where id = cr.id;
        else
          -- split: a new row for the charge, the rest stays as credit
          insert into public.payments
            (guest_id, charge_id, batch_id, amount, method, reference, note, paid_on,
             status, admin_note, confirmed_at, claimed_amount, adjust_kind)
          values
            (cr.guest_id, ch.id, cr.batch_id, v_take, cr.method, cr.reference, cr.note, cr.paid_on,
             cr.status, cr.admin_note, cr.confirmed_at, cr.claimed_amount, cr.adjust_kind);
          update public.payments set amount = amount - v_take where id = cr.id;
        end if;
        v_left := v_left - v_take;
      end if;
    end loop;
  end loop;

  perform set_config('bachparty.in_credit', '', true);
end $$;

revoke all on function public.apply_credit(uuid) from public, anon, authenticated;

create or replace function public.credit_after_charge_change()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if coalesce(current_setting('bachparty.in_credit', true), '') = '1' then return null; end if;
  perform public.apply_credit(new.guest_id);
  return null;
end $$;

drop trigger if exists charges_credit on public.charges;
create trigger charges_credit after insert or update of amount, guest_id on public.charges
  for each row execute function public.credit_after_charge_change();

create or replace function public.credit_after_payment_change()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if coalesce(current_setting('bachparty.in_credit', true), '') = '1' then return null; end if;
  perform public.apply_credit(coalesce(new.guest_id, old.guest_id));
  return null;
end $$;

drop trigger if exists payments_credit on public.payments;
create trigger payments_credit after update of amount, status, charge_id or delete on public.payments
  for each row execute function public.credit_after_payment_change();

-- ---------- 3. Admin: adjust the received amount of a payment and confirm it ----------
-- p_kind: 'corrected' (the guest entered the wrong amount / less arrived) or
--         'returned'  (the organiser sent the difference back to the guest).
create or replace function public.admin_adjust_batch(
  p_batch_id  uuid,
  p_new_total numeric,
  p_kind      text default 'corrected',
  p_note      text default ''
)
returns setof public.payments
language plpgsql security definer set search_path = public
as $$
declare
  v_old   numeric;
  v_guest uuid;
  v_first public.payments;
  v_note  text;
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  if p_new_total is null or p_new_total <= 0 or p_new_total > 1000000 then raise exception 'bad_amount'; end if;
  if p_kind not in ('corrected', 'returned') then raise exception 'bad_kind'; end if;

  select * into v_first from public.payments
   where batch_id = p_batch_id and status = 'submitted'
   order by created_at, id limit 1;
  if not found then raise exception 'payment_not_editable'; end if;

  v_guest := v_first.guest_id;
  select coalesce(sum(amount), 0) into v_old
    from public.payments where batch_id = p_batch_id and status = 'submitted';

  p_new_total := round(p_new_total, 2);

  if p_new_total = v_old then
    update public.payments
       set status = 'confirmed', confirmed_at = now()
     where batch_id = p_batch_id and status = 'submitted';
    return query select * from public.payments where batch_id = p_batch_id order by created_at, id;
    return;
  end if;

  v_note := case
    when p_kind = 'returned' and p_new_total < v_old then
      'Rs ' || trim(to_char(v_old - p_new_total, 'FM999999990.00')) || ' of Rs ' ||
      trim(to_char(v_old, 'FM999999990.00')) || ' was returned to you'
    else
      'Corrected from Rs ' || trim(to_char(v_old, 'FM999999990.00')) || ' to Rs ' ||
      trim(to_char(p_new_total, 'FM999999990.00'))
  end;
  if coalesce(trim(p_note), '') <> '' then v_note := v_note || ' - ' || left(trim(p_note), 100); end if;

  delete from public.payments where batch_id = p_batch_id and status = 'submitted';

  perform * from public._allocate_payment(
    v_guest, p_batch_id, p_new_total, v_first.method, v_first.reference, v_first.note,
    v_first.paid_on, 'confirmed', v_first.charge_id);

  update public.payments
     set claimed_amount = v_old,
         adjust_kind    = p_kind,
         admin_note     = v_note
   where batch_id = p_batch_id;

  return query select * from public.payments where batch_id = p_batch_id order by created_at, id;
end $$;

revoke all on function public.admin_adjust_batch(uuid, numeric, text, text) from public, anon;
grant execute on function public.admin_adjust_batch(uuid, numeric, text, text) to authenticated;

-- ---------- 4. One-time repair of existing data ----------
do $$
declare g record;
begin
  for g in select id from public.guests loop
    perform public.apply_credit(g.id);
  end loop;
end $$;
