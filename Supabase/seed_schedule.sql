-- =====================================================================
-- BachParty : schedule_items seed data (run ONCE in SQL Editor)
-- Mirrors SCHEDULE_ITEMS in src/data/trip.ts
-- =====================================================================

insert into public.schedule_items (
  day, title, subtitle, start_at, end_at, location, dress_code, accent, highlight, icon, sort_order
) values
  (1, 'Gather at Monty''s den', 'Bags in the boot, chai, and convoy car shuffle', timestamptz '2026-12-11T10:00:00+05:30', timestamptz '2026-12-11T10:30:00+05:30', 'Monty''s den', null, 'cyan', false, 'compass', 1),
  (1, 'Convoy rolls out', 'Windows down, playlist queued, heading for Uttarakhand', timestamptz '2026-12-11T10:30:00+05:30', timestamptz '2026-12-11T13:30:00+05:30', 'NH-9 Highway', null, 'cyan', false, 'car', 2),
  (1, 'Highway lunch stop', 'Parathas, chai & leg stretch mid-drive', timestamptz '2026-12-11T13:30:00+05:30', timestamptz '2026-12-11T14:30:00+05:30', 'En route dhaba', null, 'cyan', false, 'utensils', 3),
  (1, 'Supplies & ice run', 'Final stock-up on the Haldwani / Kathgodam side before climbing', timestamptz '2026-12-11T16:15:00+05:30', timestamptz '2026-12-11T17:00:00+05:30', 'Haldwani / Kathgodam', null, 'cyan', false, 'shopping', 4),
  (1, 'Arrive at The Lake Hideout', 'Estimated check-in, room draw & mountain air', timestamptz '2026-12-11T18:00:00+05:30', timestamptz '2026-12-11T19:30:00+05:30', 'The Lake Hideout, Bhimtal', null, 'cyan', false, 'mountain', 5),
  (1, 'Welcome toast & dinner', 'First pour for Monty and slow fireside feast', timestamptz '2026-12-11T20:00:00+05:30', timestamptz '2026-12-11T22:00:00+05:30', 'Villa Courtyard', null, 'cyan', false, 'flame', 6),
  (1, 'First-night chill', 'Acoustic stories on the deck under Bhimtal stars', timestamptz '2026-12-11T22:00:00+05:30', timestamptz '2026-12-11T23:59:00+05:30', 'Lake Deck', null, 'cyan', false, 'wine', 7),

  (2, 'Mountain breakfast', 'Hot coffee, eggs & misty valley views', timestamptz '2026-12-12T09:00:00+05:30', timestamptz '2026-12-12T10:30:00+05:30', 'Villa Dining Deck', null, 'cyan', false, 'coffee', 8),
  (2, 'Bhimtal lake walk', 'Easy lakeside loop & pine ridge photo stops', timestamptz '2026-12-12T11:00:00+05:30', timestamptz '2026-12-12T13:00:00+05:30', 'Bhimtal Lakefront', null, 'cyan', false, 'footprints', 9),
  (2, 'Lakeside lunch', 'Local Kumaoni plates & chilled beers by the water', timestamptz '2026-12-12T13:30:00+05:30', timestamptz '2026-12-12T15:00:00+05:30', 'Bhimtal Café', null, 'cyan', false, 'utensils', 10),
  (2, 'Villa games', 'Crew bragging rights: cards, darts & forfeits', timestamptz '2026-12-12T16:00:00+05:30', timestamptz '2026-12-12T17:30:00+05:30', 'The Lake Hideout Lounge', null, 'cyan', false, 'dice', 11),
  (2, 'Sunset toast', 'Golden hour cocktails as the hills turn indigo', timestamptz '2026-12-12T17:45:00+05:30', timestamptz '2026-12-12T19:15:00+05:30', 'Upper Terrace', null, 'cyan', false, 'sunset', 12),
  (2, 'NEON NIGHT', 'Lights down, loud synth & midnight roast for Monty', timestamptz '2026-12-12T21:30:00+05:30', timestamptz '2026-12-13T01:30:00+05:30', 'The Lake Hideout Main Hall', 'Midnight black + a flash of neon', 'magenta', true, 'sparkles', 13),

  (3, 'Final breakfast', 'Strong espresso, toast & last-morning debrief', timestamptz '2026-12-13T08:00:00+05:30', timestamptz '2026-12-13T08:50:00+05:30', 'Villa Dining Deck', null, 'cyan', false, 'coffee', 14),
  (3, 'Pack & checkout', 'Room sweep, group photo & keys back to the host', timestamptz '2026-12-13T08:50:00+05:30', timestamptz '2026-12-13T09:30:00+05:30', 'The Lake Hideout Gate', null, 'cyan', false, 'compass', 15),
  (3, 'Convoy departs Bhimtal', 'Estimated mountain descent via Kathgodam', timestamptz '2026-12-13T09:30:00+05:30', timestamptz '2026-12-13T17:30:00+05:30', 'Bhimtal → Highway', null, 'cyan', false, 'car', 16),
  (3, 'Home by evening', 'Estimated arrival back in town', timestamptz '2026-12-13T18:00:00+05:30', timestamptz '2026-12-13T19:00:00+05:30', 'Monty''s den', null, 'cyan', false, 'sunset', 17);
