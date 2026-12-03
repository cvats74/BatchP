-- =====================================================================
-- BachParty : Supabase schema  (re-runnable; paste into SQL Editor > Run)
-- Run this FIRST, then seed.sql ONCE.
-- Design: guests log in with a personal code (anonymous sign-in + claim),
-- admin logs in with email/password. Security is enforced by RLS + RPCs.
-- =====================================================================

-- ---------- 0. Invite-code generator (8 chars, no I L O 0 1) ----------
create or replace function public.gen_invite_code()
returns text
language sql
volatile
as $$
  select string_agg(
           substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789',
                  1 + floor(random() * 31)::int, 1), '')
  from generate_series(1, 8)
$$;

-- ---------- 1. Tables ----------
create table if not exists public.guests (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  nickname    text not null default '',
  tagline     text not null default '',
  initials    text not null default '',
  role        text not null default 'crew' check (role in ('groom','organiser','crew')),
  accent      text not null default 'cyan' check (accent in ('magenta','cyan','teal','coral','gold')),
  rsvp_status text not null default 'pending' check (rsvp_status in ('pending','in','out')),
  invite_code text not null unique default public.gen_invite_code(),
  created_at  timestamptz not null default now()
);

-- A guest can be logged in on several devices (Safari, home-screen app, laptop).
create table if not exists public.guest_sessions (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  guest_id   uuid not null references public.guests(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

-- Public details (anyone with the link): title, villa name, place, times, deadline
create table if not exists public.site_settings (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);

-- Private details (only guests with a code, and admin): address, maps, phones, UPI
create table if not exists public.member_settings (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.schedule_items (
  id         uuid primary key default gen_random_uuid(),
  day        int  not null check (day between 1 and 3),
  title      text not null,
  subtitle   text not null default '',
  start_at   timestamptz not null,
  end_at     timestamptz,
  location   text not null default '',
  dress_code text,
  accent     text not null default 'cyan',
  highlight  boolean not null default false,
  icon       text,
  sort_order int not null default 0
);

create table if not exists public.charges (
  id         uuid primary key default gen_random_uuid(),
  guest_id   uuid not null references public.guests(id) on delete cascade,
  title      text not null,
  amount     numeric(10,2) not null default 0 check (amount >= 0),
  currency   text not null default 'INR',
  due_date   date,
  status     text not null default 'unpaid' check (status in ('unpaid','marked_paid','confirmed')),
  admin_note text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists charges_guest_idx on public.charges(guest_id);

create table if not exists public.polls (
  id         uuid primary key default gen_random_uuid(),
  question   text not null,
  closes_at  timestamptz,
  is_open    boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.poll_options (
  id         uuid primary key default gen_random_uuid(),
  poll_id    uuid not null references public.polls(id) on delete cascade,
  label      text not null,
  sort_order int not null default 0
);

create table if not exists public.poll_votes (
  poll_id   uuid not null references public.polls(id) on delete cascade,
  guest_id  uuid not null references public.guests(id) on delete cascade,
  option_id uuid not null references public.poll_options(id) on delete cascade,
  voted_at  timestamptz not null default now(),
  primary key (poll_id, guest_id)
);

create table if not exists public.photos (
  id         uuid primary key default gen_random_uuid(),
  guest_id   uuid not null references public.guests(id) on delete cascade,
  path       text not null,
  thumb_path text not null,
  width      int  not null,
  height     int  not null,
  caption    text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists photos_created_idx on public.photos(created_at desc);

-- ---------- 2. Helper functions (used by RLS) ----------
create or replace function public.my_guest_id()
returns uuid
language sql stable security definer set search_path = public
as $$
  select guest_id from public.guest_sessions where user_id = auth.uid()
$$;

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid())
$$;

grant execute on function public.my_guest_id() to anon, authenticated;
grant execute on function public.is_admin()    to anon, authenticated;

-- ---------- 3. Public views (hide invite codes and who-voted-what) ----------
create or replace view public.crew_public as
  select id, name, nickname, tagline, initials, role, accent, rsvp_status
  from public.guests;

create or replace view public.poll_results as
  select o.poll_id, o.id as option_id, count(v.guest_id)::int as votes
  from public.poll_options o
  left join public.poll_votes v on v.option_id = o.id
  group by o.poll_id, o.id;

grant select on public.crew_public  to anon, authenticated;
grant select on public.poll_results to anon, authenticated;

-- ---------- 4. Row Level Security ----------
alter table public.guests          enable row level security;
alter table public.guest_sessions  enable row level security;
alter table public.admins          enable row level security;
alter table public.site_settings   enable row level security;
alter table public.member_settings enable row level security;
alter table public.schedule_items  enable row level security;
alter table public.charges         enable row level security;
alter table public.polls           enable row level security;
alter table public.poll_options    enable row level security;
alter table public.poll_votes      enable row level security;
alter table public.photos          enable row level security;

revoke all on public.guest_sessions from anon, authenticated;

-- guests: own row (includes own invite code) + admin full access
drop policy if exists guests_select_own on public.guests;
create policy guests_select_own on public.guests
  for select to authenticated using (id = public.my_guest_id());
drop policy if exists guests_admin_all on public.guests;
create policy guests_admin_all on public.guests
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- admins: a user may see only their own row
drop policy if exists admins_select_own on public.admins;
create policy admins_select_own on public.admins
  for select to authenticated using (user_id = auth.uid());

-- site_settings: public read, admin write
drop policy if exists site_settings_read on public.site_settings;
create policy site_settings_read on public.site_settings
  for select to anon, authenticated using (true);
drop policy if exists site_settings_admin on public.site_settings;
create policy site_settings_admin on public.site_settings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- member_settings: guests with a code (and admin) read, admin write
drop policy if exists member_settings_read on public.member_settings;
create policy member_settings_read on public.member_settings
  for select to authenticated
  using (public.my_guest_id() is not null or public.is_admin());
drop policy if exists member_settings_admin on public.member_settings;
create policy member_settings_admin on public.member_settings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- schedule_items: public read, admin write
drop policy if exists schedule_read on public.schedule_items;
create policy schedule_read on public.schedule_items
  for select to anon, authenticated using (true);
drop policy if exists schedule_admin on public.schedule_items;
create policy schedule_admin on public.schedule_items
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- charges: a guest sees only their own; admin full access
drop policy if exists charges_select_own on public.charges;
create policy charges_select_own on public.charges
  for select to authenticated using (guest_id = public.my_guest_id());
drop policy if exists charges_admin on public.charges;
create policy charges_admin on public.charges
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- polls + options: public read, admin write
drop policy if exists polls_read on public.polls;
create policy polls_read on public.polls
  for select to anon, authenticated using (true);
drop policy if exists polls_admin on public.polls;
create policy polls_admin on public.polls
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists poll_options_read on public.poll_options;
create policy poll_options_read on public.poll_options
  for select to anon, authenticated using (true);
drop policy if exists poll_options_admin on public.poll_options;
create policy poll_options_admin on public.poll_options
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- poll_votes: a guest sees only their own vote; admin full access
drop policy if exists poll_votes_select_own on public.poll_votes;
create policy poll_votes_select_own on public.poll_votes
  for select to authenticated using (guest_id = public.my_guest_id());
drop policy if exists poll_votes_admin on public.poll_votes;
create policy poll_votes_admin on public.poll_votes
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- photos: public read, owner or admin delete (inserts go through add_photo)
drop policy if exists photos_read on public.photos;
create policy photos_read on public.photos
  for select to anon, authenticated using (true);
drop policy if exists photos_delete_own on public.photos;
create policy photos_delete_own on public.photos
  for delete to authenticated using (guest_id = public.my_guest_id());
drop policy if exists photos_admin on public.photos;
create policy photos_admin on public.photos
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------- 5. RPCs (the only way guests write data) ----------
-- Link this device's anonymous session to a guest by invite code.
-- Re-linking is allowed (new device / home-screen app) and multi-device works.
create or replace function public.claim_guest(p_code text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_guest_id uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;

  select id into v_guest_id
  from public.guests
  where invite_code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));

  if v_guest_id is null then return null; end if;

  insert into public.guest_sessions (user_id, guest_id)
  values (auth.uid(), v_guest_id)
  on conflict (user_id) do update set guest_id = excluded.guest_id;

  return (select to_jsonb(c) from public.crew_public c where c.id = v_guest_id);
end $$;

-- Who am I? (session restore on app start). Returns null if not claimed.
create or replace function public.get_me()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select to_jsonb(c) from public.crew_public c where c.id = public.my_guest_id()
$$;

create or replace function public.set_rsvp(p_status text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_guest uuid := public.my_guest_id();
begin
  if v_guest is null then raise exception 'not_logged_in'; end if;
  if p_status not in ('in','out') then raise exception 'bad_status'; end if;
  update public.guests set rsvp_status = p_status where id = v_guest;
  return (select to_jsonb(c) from public.crew_public c where c.id = v_guest);
end $$;

create or replace function public.mark_charge_paid(p_charge_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_guest uuid := public.my_guest_id();
begin
  if v_guest is null then raise exception 'not_logged_in'; end if;
  update public.charges
     set status = 'marked_paid'
   where id = p_charge_id and guest_id = v_guest and status = 'unpaid';
  if not found then raise exception 'charge_not_found_or_not_unpaid'; end if;
end $$;

create or replace function public.cast_vote(p_poll_id uuid, p_option_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_guest  uuid := public.my_guest_id();
  v_open   boolean;
  v_closes timestamptz;
begin
  if v_guest is null then raise exception 'not_logged_in'; end if;

  select is_open, closes_at into v_open, v_closes
  from public.polls where id = p_poll_id;
  if not found then raise exception 'poll_not_found'; end if;
  if not v_open or (v_closes is not null and v_closes <= now()) then
    raise exception 'poll_closed';
  end if;

  if not exists (select 1 from public.poll_options
                 where id = p_option_id and poll_id = p_poll_id) then
    raise exception 'bad_option';
  end if;

  insert into public.poll_votes (poll_id, guest_id, option_id)
  values (p_poll_id, v_guest, p_option_id)
  on conflict (poll_id, guest_id)
  do update set option_id = excluded.option_id, voted_at = now();
end $$;

-- Register an uploaded photo (files are uploaded to Storage first).
create or replace function public.add_photo(
  p_path text, p_thumb_path text, p_width int, p_height int, p_caption text default ''
)
returns public.photos
language plpgsql security definer set search_path = public
as $$
declare
  v_guest uuid := public.my_guest_id();
  v_row   public.photos;
begin
  if v_guest is null then raise exception 'not_logged_in'; end if;
  if (select count(*) from public.photos where guest_id = v_guest) >= 30 then
    raise exception 'photo_limit';
  end if;
  if split_part(p_path, '/', 1) <> v_guest::text
     or split_part(p_thumb_path, '/', 1) <> v_guest::text then
    raise exception 'bad_path';
  end if;
  if p_width not between 1 and 4000 or p_height not between 1 and 4000 then
    raise exception 'bad_size';
  end if;

  insert into public.photos (guest_id, path, thumb_path, width, height, caption)
  values (v_guest, p_path, p_thumb_path, p_width, p_height, left(coalesce(p_caption, ''), 140))
  returning * into v_row;
  return v_row;
end $$;

-- Only logged-in sessions (including anonymous ones) may call the RPCs.
revoke all on function public.claim_guest(text)                          from public, anon;
revoke all on function public.get_me()                                   from public, anon;
revoke all on function public.set_rsvp(text)                             from public, anon;
revoke all on function public.mark_charge_paid(uuid)                     from public, anon;
revoke all on function public.cast_vote(uuid, uuid)                      from public, anon;
revoke all on function public.add_photo(text, text, int, int, text)     from public, anon;

grant execute on function public.claim_guest(text)                       to authenticated;
grant execute on function public.get_me()                                to authenticated;
grant execute on function public.set_rsvp(text)                          to authenticated;
grant execute on function public.mark_charge_paid(uuid)                  to authenticated;
grant execute on function public.cast_vote(uuid, uuid)                   to authenticated;
grant execute on function public.add_photo(text, text, int, int, text)   to authenticated;

-- ---------- 6. Storage bucket for Moments ----------
-- Public read (fast image URLs), 2 MB per file, images only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('moments', 'moments', true, 2097152, array['image/webp','image/jpeg'])
on conflict (id) do update
  set public = true,
      file_size_limit = 2097152,
      allowed_mime_types = array['image/webp','image/jpeg'];

-- If any "create policy" below fails with an ownership error, create the same
-- three policies in Dashboard > Storage > Policies instead (bucket: moments).
drop policy if exists moments_read on storage.objects;
create policy moments_read on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'moments');

-- Upload only into your own folder: moments/<your guest id>/...
drop policy if exists moments_insert on storage.objects;
create policy moments_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'moments'
    and ((storage.foldername(name))[1] = public.my_guest_id()::text or public.is_admin())
  );

drop policy if exists moments_delete on storage.objects;
create policy moments_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'moments'
    and ((storage.foldername(name))[1] = public.my_guest_id()::text or public.is_admin())
  );