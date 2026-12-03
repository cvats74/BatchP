-- =====================================================================
-- BachParty : seed data  (run ONCE, after schema.sql)
-- Edit the names/values first. Running it twice duplicates guests.
-- =====================================================================

-- ---------- 1. Public trip details (anyone with the link) ----------
insert into public.site_settings (key, value) values
  ('trip', jsonb_build_object(
    'title',         'Monty''s Bachelor Weekend',
    'groom',         'Monty',
    'villa_name',    'The Lake Hideout',
    'place',         'Bhimtal, Uttarakhand',
    'meeting_point', 'Monty''s Den',
    'depart_at',     '2026-12-11T10:00:00+05:30',
    'arrive_at',     '2026-12-11T18:00:00+05:30',   -- estimate
    'leave_at',      '2026-12-13T09:30:00+05:30',   -- estimate
    'home_at',       '2026-12-13T18:00:00+05:30',   -- estimate
    'rsvp_deadline', '2026-12-06T23:59:00+05:30'
  ))
on conflict (key) do update set value = excluded.value, updated_at = now();

-- ---------- 2. Private details (guests with a code + admin) ----------
-- Replace the empty strings with real values (or edit later in Table Editor).
insert into public.member_settings (key, value) values
  ('trip_private', jsonb_build_object(
    'address',         '',
    'maps_url',        'https://www.google.com/maps/search/?api=1&query=The+Lake+Hideout+Bhimtal+Uttarakhand',
    'listing_url',     '',
    'host_phone',      '',
    'organiser_phone', '',
    'upi_id',          ''
  ))
on conflict (key) do update set value = excluded.value, updated_at = now();

-- ---------- 3. Guests (invite codes are generated automatically) ----------
-- Replace these sample rows with your real crew (one row per person).
insert into public.guests (name, nickname, tagline, initials, role, accent) values
    ('Abhishek', 'Monty',   'Last weekend of freedom', 'AM', 'groom',     'gold'),
  ('Chirag',   'Nonu',    'Tagline 2',               'CN', 'organiser', 'magenta'),
  ('Rohit',    'Rohit',   'Tagline 3',               'RO', 'crew',      'cyan'),
  ('Aman',     'Golu',    'Tagline 4',               'AG', 'crew',      'teal'),
  ('Deepak',   'Deepu',   'Tagline 5',               'DD', 'crew',      'cyan'),
  ('Jatin',    'Jatin',   'Tagline 6',               'JA', 'crew',      'teal'),
  ('Aakash',   'Aakash',  'Tagline 7',               'AA', 'crew',      'cyan'),
  ('Eeshan',   'Eeshan',  'Tagline 8',               'EE', 'crew',      'teal'),
  ('Sagnik',   'Sagnik',  'Tagline 9',               'SA', 'crew',      'cyan'),
  ('Deepak',   'Deepak',  'Tagline 10',              'DE', 'crew',      'teal'),
  ('Kevin',    'Kevin',   'Tagline 11',              'KE', 'crew',      'cyan'),
  ('Shreyas',  'Shreyas', 'Tagline 12',              'SH', 'crew',      'teal'),
  ('Aishyo',   'Aishyo',  'Tagline 13',              'AI', 'crew',      'cyan'),
  ('Sujeet',   'Sujeet',  'Tagline 14',              'SU', 'crew',      'teal'),
  ('Harsh',    'Harsh',   'Tagline 15',              'HA', 'crew',      'cyan');


-- ---------- 4. Sample charges (amounts 0 = edit in Table Editor / admin) ----------
insert into public.charges (guest_id, title, amount, due_date)
select id, 'Villa share', 0, date '2026-12-08' from public.guests where role <> 'groom';
insert into public.charges (guest_id, title, amount, due_date)
select id, 'Food & drinks', 0, date '2026-12-10' from public.guests where role <> 'groom';

-- ---------- 5. Sample poll ----------
with p as (
  insert into public.polls (question, closes_at)
  values ('What is the Saturday afternoon plan?', timestamptz '2026-12-10 20:00:00+05:30')
  returning id
)
insert into public.poll_options (poll_id, label, sort_order)
select p.id, o.label, o.ord
from p, (values ('Lake walk & boating', 1), ('Cricket + cards', 2), ('Chill at the villa', 3)) as o(label, ord);

-- ---------- 6. Make yourself admin (do AFTER creating the Auth user) ----------
-- Dashboard > Authentication > Users > Add user (tick "Auto Confirm User"),
-- then put the same email below and run just this statement.
-- insert into public.admins (user_id)
-- select id from auth.users where email = 'YOUR_ADMIN_EMAIL';

-- ---------- 7. Get each person's invite link ----------
-- Replace the domain with your Vercel URL, run this, and send each link on WhatsApp.
-- select name, invite_code, 'https://YOUR-APP.vercel.app/?code=' || invite_code as link
-- from public.guests order by created_at;