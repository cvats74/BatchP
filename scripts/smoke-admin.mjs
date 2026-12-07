import { createClient } from '@supabase/supabase-js'
import { randomUUID } from 'node:crypto'

const supabaseUrl = process.env.VITE_SUPABASE_URL
const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY
const adminEmail = process.env.ADMIN_EMAIL
const adminPassword = process.env.ADMIN_PASSWORD

if (!supabaseUrl || !supabaseAnonKey || !adminEmail || !adminPassword) {
  console.error(
    'FAIL  env: Missing VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, ADMIN_EMAIL, or ADMIN_PASSWORD. Run with: node --env-file=.env.local scripts/smoke-admin.mjs',
  )
  process.exit(1)
}

function makeClient() {
  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  })
}

let failures = 0

function pass(name, detail = '') {
  console.log(`PASS  ${name}${detail ? ` — ${detail}` : ''}`)
}

function fail(name, detail = '') {
  failures += 1
  console.error(`FAIL  ${name}${detail ? ` — ${detail}` : ''}`)
}

function createTinyJpegBuffer() {
  return Buffer.from([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
    0x01, 0x01, 0x00, 0x48, 0x00, 0x48, 0x00, 0x00, 0xff, 0xdb, 0x00, 0x43,
    0x00, ...new Array(64).fill(0x01), 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00,
    0x01, 0x00, 0x01, 0x01, 0x01, 0x11, 0x00, 0xff, 0xc4, 0x00, 0x14, 0x00,
    0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x00, 0xff, 0xc4, 0x00, 0x14, 0x10, 0x01, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f,
    0x00, 0x3f, 0xff, 0xd9,
  ])
}

async function main() {
  const adminClient = makeClient()
  const anonClient = makeClient()
  let testChargeId = null
  let testPayChargeId = null
  let testGuestAId = null
  let testGuestBId = null
  let testPollId = null
  let testScheduleId = null
  let testCoverPath = null
  let originalTripSetting = null
  let hadTripSetting = false
  const originalExtraSettings = new Map()
  let targetGuestId = null

  try {
    // 1. Admin signInWithPassword
    const { data: signInData, error: signInErr } =
      await adminClient.auth.signInWithPassword({
        email: adminEmail,
        password: adminPassword,
      })

    if (signInErr || !signInData.session) {
      fail(
        'admin.signInWithPassword',
        signInErr?.message ?? 'No session returned',
      )
      process.exit(1)
    }
    pass('admin.signInWithPassword', `uid=${signInData.session.user.id}`)

    // 2. Confirm is_admin is true
    const { data: isAdmin, error: adminErr } =
      await adminClient.rpc('is_admin')
    if (adminErr || isAdmin !== true) {
      fail(
        'admin.rpc.is_admin',
        adminErr?.message ?? `Expected true, got ${String(isAdmin)}`,
      )
    } else {
      pass('admin.rpc.is_admin', 'true')
    }

    // 3. List guests including invite_code
    const { data: guests, error: guestsErr } = await adminClient
      .from('guests')
      .select('*')
      .order('created_at', { ascending: true })

    if (guestsErr || !Array.isArray(guests) || guests.length === 0) {
      fail(
        'admin.guests.list',
        guestsErr?.message ?? 'Expected >= 1 guest row',
      )
    } else if (
      guests.some(
        (g) => typeof g.invite_code !== 'string' || g.invite_code.length === 0,
      )
    ) {
      fail('admin.guests.list', 'Missing invite_code on one or more guests')
    } else {
      targetGuestId = guests[0].id
      pass('admin.guests.list', `${guests.length} guests with invite_code`)
    }

    // 4. Insert a test charge as admin
    if (targetGuestId) {
      const { data: inserted, error: insertErr } = await adminClient
        .from('charges')
        .insert({
          guest_id: targetGuestId,
          title: '__smoke_admin_charge__',
          amount: 100,
          currency: 'INR',
          status: 'unpaid',
          admin_note: 'smoke test',
        })
        .select('id, guest_id, title, amount')
        .single()

      if (insertErr || !inserted?.id) {
        fail(
          'admin.charges.insert',
          insertErr?.message ?? 'No charge returned',
        )
      } else {
        testChargeId = inserted.id
        pass('admin.charges.insert', `id=${testChargeId}`)
      }
    }

    // 5. Delete the test charge as admin
    if (testChargeId) {
      const { error: delErr } = await adminClient
        .from('charges')
        .delete()
        .eq('id', testChargeId)

      if (delErr) {
        fail('admin.charges.delete', delErr.message)
      } else {
        const { data: checkRow } = await adminClient
          .from('charges')
          .select('id')
          .eq('id', testChargeId)
        if (checkRow && checkRow.length > 0) {
          fail('admin.charges.delete', 'Test charge still present')
        } else {
          testChargeId = null
          pass('admin.charges.delete', 'test charge deleted')
        }
      }
    }

    // 5b. Upsert and restore site_settings ('trip') as admin
    const { data: existingSetting, error: readSettingErr } = await adminClient
      .from('site_settings')
      .select('key, value')
      .eq('key', 'trip')
      .maybeSingle()

    if (readSettingErr) {
      fail('admin.site_settings.read', readSettingErr.message)
    } else if (existingSetting) {
      hadTripSetting = true
      originalTripSetting = existingSetting.value
      const patchedValue = {
        ...(typeof existingSetting.value === 'object' &&
        existingSetting.value !== null
          ? existingSetting.value
          : {}),
        _smoke_check: true,
      }
      const { error: upsertErr } = await adminClient
        .from('site_settings')
        .upsert(
          {
            key: 'trip',
            value: patchedValue,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'key' },
        )

      if (upsertErr) {
        fail('admin.site_settings.upsert', upsertErr.message)
      } else {
        const { error: restoreErr } = await adminClient
          .from('site_settings')
          .upsert(
            {
              key: 'trip',
              value: originalTripSetting,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'key' },
          )
        if (restoreErr) {
          fail('admin.site_settings.restore', restoreErr.message)
        } else {
          hadTripSetting = false
          pass('admin.site_settings.upsert + restore', "key='trip'")
        }
      }
    } else {
      const { error: upsertErr } = await adminClient
        .from('site_settings')
        .upsert(
          {
            key: '__smoke_trip__',
            value: { ok: true },
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'key' },
        )
      if (upsertErr) {
        fail('admin.site_settings.upsert', upsertErr.message)
      } else {
        await adminClient
          .from('site_settings')
          .delete()
          .eq('key', '__smoke_trip__')
        pass('admin.site_settings.upsert + restore', "key='__smoke_trip__'")
      }
    }

    // 5c. Insert and delete a test poll as admin
    const { data: pollRow, error: pollInsertErr } = await adminClient
      .from('polls')
      .insert({
        question: '__smoke_admin_poll__',
        is_open: true,
      })
      .select('id')
      .single()

    if (pollInsertErr || !pollRow?.id) {
      fail('admin.polls.insert', pollInsertErr?.message ?? 'No poll returned')
    } else {
      testPollId = pollRow.id
      const { error: optErr } = await adminClient.from('poll_options').insert([
        { poll_id: testPollId, label: 'Option A', sort_order: 1 },
        { poll_id: testPollId, label: 'Option B', sort_order: 2 },
      ])
      if (optErr) {
        fail('admin.poll_options.insert', optErr.message)
      } else {
        const { error: pollDelErr } = await adminClient
          .from('polls')
          .delete()
          .eq('id', testPollId)
        if (pollDelErr) {
          fail('admin.polls.delete', pollDelErr.message)
        } else {
          testPollId = null
          pass('admin.polls.insert + delete', 'poll and options cleaned up')
        }
      }
    }

    // 5d. Insert, update, and delete a test schedule item as admin
    const { data: schInserted, error: schInsertErr } = await adminClient
      .from('schedule_items')
      .insert({
        day: 1,
        title: '__smoke_schedule_item__',
        subtitle: 'Smoke test event',
        start_at: '2026-12-11T12:00:00+05:30',
        end_at: '2026-12-11T13:00:00+05:30',
        location: 'Bhimtal',
        accent: 'cyan',
        highlight: false,
        icon: 'compass',
        sort_order: 999,
      })
      .select('id, title, sort_order')
      .single()

    if (schInsertErr || !schInserted?.id) {
      fail(
        'admin.schedule_items.insert',
        schInsertErr?.message ?? 'No schedule item returned',
      )
    } else {
      testScheduleId = schInserted.id
      pass('admin.schedule_items.insert', `id=${testScheduleId}`)

      const { data: schUpdated, error: schUpdateErr } = await adminClient
        .from('schedule_items')
        .update({
          title: '__smoke_schedule_updated__',
          sort_order: 998,
        })
        .eq('id', testScheduleId)
        .select('id, title, sort_order')
        .single()

      if (
        schUpdateErr ||
        schUpdated?.title !== '__smoke_schedule_updated__' ||
        schUpdated?.sort_order !== 998
      ) {
        fail(
          'admin.schedule_items.update',
          schUpdateErr?.message ?? 'Updated values mismatch',
        )
      } else {
        pass('admin.schedule_items.update', 'title & sort_order updated')
      }

      const { error: schDelErr } = await adminClient
        .from('schedule_items')
        .delete()
        .eq('id', testScheduleId)

      if (schDelErr) {
        fail('admin.schedule_items.delete', schDelErr.message)
      } else {
        testScheduleId = null
        pass('admin.schedule_items.delete', 'test schedule item deleted')
      }
    }

    // 5e. Upsert, verify round-trip, and restore 'appearance', 'texts', and 'layout' in site_settings
    const smokeSiteKeys = [
      {
        key: 'appearance',
        testValue: {
          poster: {
            mode: 'generated',
            template: 'neon-sign',
            accent: 'cyan',
            copy: {
              kicker: { mode: 'custom', custom: 'VIP NIGHT', visible: true },
              name: { mode: 'auto', custom: '', visible: true },
              title: { mode: 'auto', custom: '', visible: true },
              tagline: { mode: 'auto', custom: '', visible: true },
              date: { mode: 'auto', custom: '', visible: true },
              location: { mode: 'auto', custom: '', visible: false },
              footer: { mode: 'auto', custom: '', visible: true },
              cta: { mode: 'auto', custom: '', visible: true },
            },
            path: '',
            focalX: 50,
            focalY: 50,
            overlay: 0.5,
          },
          covers: {
            stay: [],
            countdown: [],
            planDay1: [],
            planDay2: [],
            planDay3: [],
          },
          _smoke: true,
        },
        verify: (val) =>
          val?.poster?.template === 'neon-sign' &&
          val?.poster?.accent === 'cyan' &&
          val?.poster?.copy?.kicker?.custom === 'VIP NIGHT' &&
          val?.poster?.copy?.location?.visible === false,
      },
      {
        key: 'texts',
        testValue: { 'home.tagline': 'Smoke Test Tagline' },
        verify: (val) => val?.['home.tagline'] === 'Smoke Test Tagline',
      },
      {
        key: 'layout',
        testValue: {
          homeTiles: [
            { id: 'hero', visible: true, w: 2, h: 'l' },
            { id: 'countdown', visible: true, w: 2, h: 's' },
            { id: 'stay', visible: true, w: 1, h: 'm' },
            { id: 'rsvp', visible: true, w: 1, h: 'm' },
            { id: 'nextUp', visible: true, w: 2, h: 'm' },
            { id: 'moments', visible: true, w: 1, h: 'l' },
            { id: 'crew', visible: true, w: 1, h: 's' },
          ],
          _smoke: true,
        },
        verify: (val) =>
          Array.isArray(val?.homeTiles) &&
          val.homeTiles[0]?.w === 2 &&
          val.homeTiles[0]?.h === 'l' &&
          val.homeTiles[2]?.w === 1 &&
          val.homeTiles[6]?.h === 's',
      },
    ]

    for (const { key, testValue, verify } of smokeSiteKeys) {
      const { data: existingRow, error: readErr } = await adminClient
        .from('site_settings')
        .select('key, value')
        .eq('key', key)
        .maybeSingle()

      if (readErr) {
        fail(`admin.site_settings.${key}.read`, readErr.message)
        continue
      }
      originalExtraSettings.set(key, {
        existed: Boolean(existingRow),
        value: existingRow?.value ?? null,
      })

      const { error: upErr } = await adminClient.from('site_settings').upsert(
        {
          key,
          value: testValue,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'key' },
      )
      if (upErr) {
        fail(`admin.site_settings.${key}.upsert`, upErr.message)
        continue
      }

      const { data: roundTripRow, error: rtErr } = await adminClient
        .from('site_settings')
        .select('value')
        .eq('key', key)
        .maybeSingle()

      if (rtErr || !verify(roundTripRow?.value)) {
        fail(
          `admin.site_settings.${key}.roundtrip`,
          rtErr?.message ?? 'Stored JSON shape did not round-trip',
        )
      }

      if (existingRow) {
        const { error: restErr } = await adminClient
          .from('site_settings')
          .upsert(
            {
              key,
              value: existingRow.value,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'key' },
          )
        if (restErr) {
          fail(`admin.site_settings.${key}.restore`, restErr.message)
        } else {
          originalExtraSettings.delete(key)
          pass(`admin.site_settings.${key}.upsert + restore`, 'restored')
        }
      } else {
        const { error: delErr } = await adminClient
          .from('site_settings')
          .delete()
          .eq('key', key)
        if (delErr) {
          fail(`admin.site_settings.${key}.cleanup`, delErr.message)
        } else {
          originalExtraSettings.delete(key)
          pass(`admin.site_settings.${key}.upsert + restore`, 'cleaned up')
        }
      }
    }

    // 5f. Upload and delete a tiny test image in bucket 'covers'
    const coverPath = `site/smoke/${randomUUID()}.jpg`
    const coverBytes = createTinyJpegBuffer()
    const { error: coverUploadErr } = await adminClient.storage
      .from('covers')
      .upload(coverPath, coverBytes, {
        contentType: 'image/jpeg',
        cacheControl: '31536000',
        upsert: false,
      })
    if (coverUploadErr) {
      fail('admin.covers.upload', coverUploadErr.message)
    } else {
      testCoverPath = coverPath
      pass('admin.covers.upload', coverPath)

      const { error: coverRemoveErr } = await adminClient.storage
        .from('covers')
        .remove([coverPath])
      if (coverRemoveErr) {
        fail('admin.covers.delete', coverRemoveErr.message)
      } else {
        testCoverPath = null
        pass('admin.covers.delete', 'removed test cover object')
      }
    }

    // 6. Confirm anonymous session CANNOT act as admin
    const { data: anonData, error: anonErr } =
      await anonClient.auth.signInAnonymously()
    if (anonErr || !anonData.session) {
      fail('anon.signInAnonymously', anonErr?.message ?? 'No session returned')
    } else {
      pass('anon.signInAnonymously', `uid=${anonData.session.user.id}`)
    }

    const { data: anonIsAdmin, error: anonAdminErr } =
      await anonClient.rpc('is_admin')
    if (anonAdminErr || anonIsAdmin !== false) {
      fail(
        'anon.rpc.is_admin',
        anonAdminErr?.message ?? `Expected false, got ${String(anonIsAdmin)}`,
      )
    } else {
      pass('anon.rpc.is_admin', 'false')
    }

    const { data: anonGuests, error: anonGuestsErr } = await anonClient
      .from('guests')
      .select('*')
    if (anonGuestsErr) {
      fail('anon.guests.list (blocked)', anonGuestsErr.message)
    } else if (!Array.isArray(anonGuests) || anonGuests.length !== 0) {
      fail(
        'anon.guests.list (blocked)',
        `Expected [] due to RLS, got ${anonGuests?.length ?? 'non-array'}`,
      )
    } else {
      pass('anon.guests.list (blocked)', '[] (protected by RLS)')
    }

    if (targetGuestId) {
      const { data: anonCharge, error: anonInsertErr } = await anonClient
        .from('charges')
        .insert({
          guest_id: targetGuestId,
          title: '__smoke_anon_charge__',
          amount: 50,
          currency: 'INR',
          status: 'unpaid',
        })
        .select('id')
        .maybeSingle()

      if (anonInsertErr) {
        pass('anon.charges.insert (blocked)', anonInsertErr.message)
      } else {
        if (anonCharge?.id) {
          await adminClient.from('charges').delete().eq('id', anonCharge.id)
        }
        fail(
          'anon.charges.insert (blocked)',
          'Anonymous session unexpectedly inserted a charge',
        )
      }
    }

    const { error: anonSiteErr } = await anonClient
      .from('site_settings')
      .upsert(
        {
          key: '__smoke_anon_trip__',
          value: { bad: true },
        },
        { onConflict: 'key' },
      )
    if (anonSiteErr) {
      pass('anon.site_settings.write (blocked)', anonSiteErr.message)
    } else {
      await adminClient
        .from('site_settings')
        .delete()
        .eq('key', '__smoke_anon_trip__')
      fail(
        'anon.site_settings.write (blocked)',
        'Anonymous session unexpectedly wrote site_settings',
      )
    }

    const { data: anonPoll, error: anonPollErr } = await anonClient
      .from('polls')
      .insert({
        question: '__smoke_anon_poll__',
        is_open: true,
      })
      .select('id')
      .maybeSingle()
    if (anonPollErr) {
      pass('anon.polls.insert (blocked)', anonPollErr.message)
    } else {
      if (anonPoll?.id) {
        await adminClient.from('polls').delete().eq('id', anonPoll.id)
      }
      fail(
        'anon.polls.insert (blocked)',
        'Anonymous session unexpectedly inserted a poll',
      )
    }

    const { data: anonSch, error: anonSchErr } = await anonClient
      .from('schedule_items')
      .insert({
        day: 1,
        title: '__smoke_anon_schedule__',
        start_at: '2026-12-11T12:00:00+05:30',
        sort_order: 1,
      })
      .select('id')
      .maybeSingle()
    if (anonSchErr) {
      pass('anon.schedule_items.insert (blocked)', anonSchErr.message)
    } else {
      if (anonSch?.id) {
        await adminClient.from('schedule_items').delete().eq('id', anonSch.id)
      }
      fail(
        'anon.schedule_items.insert (blocked)',
        'Anonymous session unexpectedly inserted a schedule item',
      )
    }

    for (const key of ['appearance', 'texts', 'layout']) {
      const { error: anonKeyErr } = await anonClient
        .from('site_settings')
        .upsert(
          { key, value: { bad: true } },
          { onConflict: 'key' },
        )
      if (anonKeyErr) {
        pass(`anon.site_settings.${key} (blocked)`, anonKeyErr.message)
      } else {
        fail(
          `anon.site_settings.${key} (blocked)`,
          `Anonymous session unexpectedly wrote ${key}`,
        )
      }
    }

    const anonCoverPath = `site/smoke/${randomUUID()}-anon.jpg`
    const { error: anonCoverErr } = await anonClient.storage
      .from('covers')
      .upload(anonCoverPath, coverBytes, {
        contentType: 'image/jpeg',
        upsert: false,
      })
    if (anonCoverErr) {
      pass('anon.covers.upload (blocked)', anonCoverErr.message)
    } else {
      await adminClient.storage.from('covers').remove([anonCoverPath])
      fail(
        'anon.covers.upload (blocked)',
        'Anonymous session unexpectedly uploaded to covers',
      )
    }

    // Payments v2 end-to-end + RLS isolation check using isolated disposable guests
    const suffix = randomUUID().replace(/-/g, '').slice(0, 5).toUpperCase()
    const codeA = `SMKA${suffix.slice(0, 4)}`
    const codeB = `SMKB${suffix.slice(0, 4)}`

    const { data: guestARow, error: gaErr } = await adminClient
      .from('guests')
      .insert({
        name: '__smoke_pay_a__',
        nickname: 'Smoke A',
        tagline: 'Smoke test',
        initials: 'SA',
        role: 'guest',
        accent: 'cyan',
        rsvp_status: 'in',
        invite_code: codeA,
      })
      .select('id')
      .single()
    if (gaErr || !guestARow?.id) {
      fail('payments_v2.setup_guest_a', gaErr?.message ?? 'No row')
    } else {
      testGuestAId = guestARow.id
    }

    const { data: guestBRow, error: gbErr } = await adminClient
      .from('guests')
      .insert({
        name: '__smoke_pay_b__',
        nickname: 'Smoke B',
        tagline: 'Smoke test',
        initials: 'SB',
        role: 'guest',
        accent: 'magenta',
        rsvp_status: 'in',
        invite_code: codeB,
      })
      .select('id')
      .single()
    if (gbErr || !guestBRow?.id) {
      fail('payments_v2.setup_guest_b', gbErr?.message ?? 'No row')
    } else {
      testGuestBId = guestBRow.id
    }

    if (testGuestAId && testGuestBId) {
      const { data: chRow, error: chErr } = await adminClient
        .from('charges')
        .insert({
          guest_id: testGuestAId,
          title: '__smoke_pay_charge__',
          amount: 1000,
          currency: 'INR',
          admin_note: 'smoke v2',
        })
        .select('id')
        .single()

      if (chErr || !chRow?.id) {
        fail('payments_v2.setup_charge', chErr?.message ?? 'No charge')
      } else {
        testPayChargeId = chRow.id
      }

      // Unclaimed anon cannot read payments or charge_balances
      const { data: anonPayRows } = await anonClient
        .from('payments')
        .select('id')
      const { data: anonCbRows } = await anonClient
        .from('charge_balances')
        .select('id')
      const { error: anonSubmitErr } = await anonClient.rpc('submit_payment', {
        p_charge_id: testPayChargeId,
        p_amount: 100,
        p_method: 'upi',
        p_reference: 'ANON',
        p_note: '',
        p_paid_on: '2026-12-07',
      })

      if (
        Array.isArray(anonPayRows) &&
        anonPayRows.length === 0 &&
        Array.isArray(anonCbRows) &&
        anonCbRows.length === 0 &&
        anonSubmitErr
      ) {
        pass('payments_v2.anon_blocked', 'unclaimed reads [] & submit blocked')
      } else {
        fail(
          'payments_v2.anon_blocked',
          'Unclaimed anon accessed payments/charge_balances or submitted payment',
        )
      }

      if (testPayChargeId) {
        const guestAClient = makeClient()
        await guestAClient.auth.signInAnonymously()
        const { error: claimAErr } = await guestAClient.rpc('claim_guest', {
          p_code: codeA,
        })
        if (claimAErr) {
          fail('payments_v2.claim_a', claimAErr.message)
        } else {
          // Submit partial payment (400)
          const { error: sub1Err } = await guestAClient.rpc('submit_payment', {
            p_charge_id: testPayChargeId,
            p_amount: 400,
            p_method: 'upi',
            p_reference: 'UTR-SMOKE-1',
            p_note: 'partial 1',
            p_paid_on: '2026-12-07',
          })
          const { data: aPayList1 } = await guestAClient
            .from('payments')
            .select('id, amount, status')
            .eq('charge_id', testPayChargeId)

          const pay1 = aPayList1?.[0]
          if (sub1Err || !pay1 || Number(pay1.amount) !== 400) {
            fail('payments_v2.submit_partial', sub1Err?.message ?? 'missing row')
          } else {
            pass('payments_v2.submit_partial', `id=${pay1.id} amt=400`)

            // Update pending payment to 450
            const { error: updErr } = await guestAClient.rpc(
              'update_my_payment',
              {
                p_payment_id: pay1.id,
                p_amount: 450,
                p_method: 'upi',
                p_reference: 'UTR-SMOKE-2',
                p_note: 'updated 450',
                p_paid_on: '2026-12-07',
              },
            )
            const { data: cbAfterUpd } = await guestAClient
              .from('charge_balances')
              .select('confirmed_amount, pending_amount')
              .eq('id', testPayChargeId)
              .single()

            if (
              updErr ||
              Number(cbAfterUpd?.pending_amount) !== 450 ||
              Number(cbAfterUpd?.confirmed_amount) !== 0
            ) {
              fail(
                'payments_v2.update_my_payment',
                updErr?.message ?? JSON.stringify(cbAfterUpd),
              )
            } else {
              pass('payments_v2.update_my_payment', 'pending_amount=450')
            }

            // Admin confirm payment & verify charge_balances math
            const { error: confErr } = await adminClient
              .from('payments')
              .update({
                status: 'confirmed',
                confirmed_at: new Date().toISOString(),
              })
              .eq('id', pay1.id)

            const { data: cbAfterConf } = await adminClient
              .from('charge_balances')
              .select('confirmed_amount, pending_amount, status')
              .eq('id', testPayChargeId)
              .single()

            if (
              confErr ||
              Number(cbAfterConf?.confirmed_amount) !== 450 ||
              Number(cbAfterConf?.pending_amount) !== 0
            ) {
              fail(
                'payments_v2.admin_confirm',
                confErr?.message ?? JSON.stringify(cbAfterConf),
              )
            } else {
              pass(
                'payments_v2.admin_confirm',
                `confirmed_amount=450, status=${cbAfterConf?.status}`,
              )
            }

            // Submit a second pending payment & delete it
            const { error: sub2Err } = await guestAClient.rpc('submit_payment', {
              p_charge_id: testPayChargeId,
              p_amount: 200,
              p_method: 'cash',
              p_reference: '',
              p_note: 'to delete',
              p_paid_on: '2026-12-07',
            })
            const { data: pay2Rows } = await guestAClient
              .from('payments')
              .select('id, status')
              .eq('charge_id', testPayChargeId)
              .eq('status', 'submitted')

            const pay2 = pay2Rows?.[0]
            if (sub2Err || !pay2) {
              fail('payments_v2.submit_for_delete', sub2Err?.message ?? 'missing')
            } else {
              const { error: delPayErr } = await guestAClient.rpc(
                'delete_my_payment',
                { p_payment_id: pay2.id },
              )
              const { data: cbAfterDel } = await guestAClient
                .from('charge_balances')
                .select('confirmed_amount, pending_amount')
                .eq('id', testPayChargeId)
                .single()

              if (
                delPayErr ||
                Number(cbAfterDel?.confirmed_amount) !== 450 ||
                Number(cbAfterDel?.pending_amount) !== 0
              ) {
                fail(
                  'payments_v2.delete_my_payment',
                  delPayErr?.message ?? JSON.stringify(cbAfterDel),
                )
              } else {
                pass('payments_v2.delete_my_payment', 'pending_amount back to 0')
              }
            }

            // Guest B isolation check
            const guestBClient = makeClient()
            await guestBClient.auth.signInAnonymously()
            await guestBClient.rpc('claim_guest', { p_code: codeB })
            const { data: bPayRows } = await guestBClient
              .from('payments')
              .select('id')
              .eq('id', pay1.id)
            const { data: bCbRows } = await guestBClient
              .from('charge_balances')
              .select('id')
              .eq('id', testPayChargeId)
            const { error: bUpdErr } = await guestBClient.rpc(
              'update_my_payment',
              {
                p_payment_id: pay1.id,
                p_amount: 1,
                p_method: 'upi',
                p_reference: '',
                p_note: '',
                p_paid_on: '2026-12-07',
              },
            )
            if (
              Array.isArray(bPayRows) &&
              bPayRows.length === 0 &&
              Array.isArray(bCbRows) &&
              bCbRows.length === 0 &&
              bUpdErr
            ) {
              pass(
                'payments_v2.cross_guest_isolation',
                'guest B cannot read or modify guest A payments/balances',
              )
            } else {
              fail(
                'payments_v2.cross_guest_isolation',
                'Guest B accessed or modified Guest A data',
              )
            }
          }
        }
      }
    }
  } finally {
    if (testGuestAId) {
      await adminClient.from('payments').delete().eq('guest_id', testGuestAId)
      await adminClient.from('charges').delete().eq('guest_id', testGuestAId)
      await adminClient.from('guests').delete().eq('id', testGuestAId)
    }
    if (testGuestBId) {
      await adminClient.from('payments').delete().eq('guest_id', testGuestBId)
      await adminClient.from('charges').delete().eq('guest_id', testGuestBId)
      await adminClient.from('guests').delete().eq('id', testGuestBId)
    }
    if (testPayChargeId) {
      await adminClient.from('charges').delete().eq('id', testPayChargeId)
    }
    if (testChargeId) {
      await adminClient.from('charges').delete().eq('id', testChargeId)
    }
    if (testPollId) {
      await adminClient.from('polls').delete().eq('id', testPollId)
    }
    if (testScheduleId) {
      await adminClient.from('schedule_items').delete().eq('id', testScheduleId)
    }
    if (testCoverPath) {
      await adminClient.storage.from('covers').remove([testCoverPath])
    }
    for (const [key, info] of originalExtraSettings.entries()) {
      if (info.existed) {
        await adminClient.from('site_settings').upsert(
          {
            key,
            value: info.value,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'key' },
        )
      } else {
        await adminClient.from('site_settings').delete().eq('key', key)
      }
    }
    if (hadTripSetting && originalTripSetting !== null) {
      await adminClient.from('site_settings').upsert(
        {
          key: 'trip',
          value: originalTripSetting,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'key' },
      )
    }
  }

  if (failures > 0) {
    console.error(`\nAdmin smoke test finished with ${failures} failure(s).`)
    process.exit(1)
  }
  console.log('\nAll admin smoke checks passed.')
}

main().catch((err) => {
  console.error('FAIL  unhandled:', err)
  process.exit(1)
})
