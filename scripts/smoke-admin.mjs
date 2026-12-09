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
  let testGuestV4AId = null
  let testGuestV4BId = null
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
              kicker: {
                mode: 'custom',
                custom: 'VIP NIGHT',
                visible: true,
                zone: 'upper',
                align: 'right',
                size: 'l',
              },
              name: {
                mode: 'auto',
                custom: '',
                visible: true,
                zone: 'middle',
                align: 'center',
                size: 'l',
              },
              title: {
                mode: 'auto',
                custom: '',
                visible: true,
                zone: 'middle',
                align: 'center',
                size: 'm',
              },
              tagline: {
                mode: 'auto',
                custom: '',
                visible: true,
                zone: 'middle',
                align: 'center',
                size: 'm',
              },
              date: {
                mode: 'auto',
                custom: '',
                visible: true,
                zone: 'middle',
                align: 'center',
                size: 'm',
              },
              location: {
                mode: 'auto',
                custom: '',
                visible: false,
                zone: 'top',
                align: 'center',
                size: 'm',
              },
              footer: {
                mode: 'auto',
                custom: '',
                visible: true,
                zone: 'bottom',
                align: 'center',
                size: 'm',
              },
              cta: {
                mode: 'auto',
                custom: '',
                visible: true,
                zone: 'bottom',
                align: 'left',
                size: 's',
              },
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
          val?.poster?.copy?.kicker?.zone === 'upper' &&
          val?.poster?.copy?.kicker?.align === 'right' &&
          val?.poster?.copy?.kicker?.size === 'l' &&
          val?.poster?.copy?.cta?.zone === 'bottom' &&
          val?.poster?.copy?.cta?.align === 'left' &&
          val?.poster?.copy?.cta?.size === 's' &&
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

    // Payments v3 batch split end-to-end + RLS isolation check using isolated disposable guests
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
      fail('payments_v3.setup_guest_a', gaErr?.message ?? 'No row')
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
      fail('payments_v3.setup_guest_b', gbErr?.message ?? 'No row')
    } else {
      testGuestBId = guestBRow.id
    }

    if (testGuestAId && testGuestBId) {
      const { data: chRows, error: chErr } = await adminClient
        .from('charges')
        .insert([
          {
            guest_id: testGuestAId,
            title: '__smoke_villa__',
            amount: 600,
            currency: 'INR',
            due_date: '2026-12-05',
            admin_note: 'smoke v3',
          },
          {
            guest_id: testGuestAId,
            title: '__smoke_food__',
            amount: 500,
            currency: 'INR',
            due_date: '2026-12-08',
            admin_note: 'smoke v3',
          },
        ])
        .select('id, title')

      const chVillaId =
        chRows?.find((r) => r.title === '__smoke_villa__')?.id ?? null
      const chFoodId =
        chRows?.find((r) => r.title === '__smoke_food__')?.id ?? null

      if (chErr || !chVillaId || !chFoodId) {
        fail('payments_v3.setup_charges', chErr?.message ?? 'Missing charges')
      } else {
        testPayChargeId = chVillaId

        // Unclaimed anon cannot read payments/charge_balances or call submit_payment_auto / admin_add_payment
        const { data: anonPayRows } = await anonClient
          .from('payments')
          .select('id')
        const { data: anonCbRows } = await anonClient
          .from('charge_balances')
          .select('id')
        const { error: anonAutoErr } = await anonClient.rpc(
          'submit_payment_auto',
          {
            p_amount: 100,
            p_method: 'upi',
            p_reference: 'ANON',
            p_note: '',
            p_paid_on: '2026-12-07',
            p_charge_id: chVillaId,
          },
        )
        const { error: anonAdmAddErr } = await anonClient.rpc(
          'admin_add_payment',
          {
            p_guest_id: testGuestAId,
            p_amount: 100,
            p_method: 'cash',
            p_note: 'anon',
            p_paid_on: '2026-12-07',
            p_charge_id: null,
          },
        )

        if (
          Array.isArray(anonPayRows) &&
          anonPayRows.length === 0 &&
          Array.isArray(anonCbRows) &&
          anonCbRows.length === 0 &&
          anonAutoErr &&
          anonAdmAddErr
        ) {
          pass(
            'payments_v3.anon_blocked',
            'unclaimed reads [], submit_payment_auto & admin_add_payment blocked',
          )
        } else {
          fail(
            'payments_v3.anon_blocked',
            'Unclaimed anon accessed payments or called RPCs',
          )
        }

        const guestAClient = makeClient()
        await guestAClient.auth.signInAnonymously()
        const { error: claimAErr } = await guestAClient.rpc('claim_guest', {
          p_code: codeA,
        })

        if (claimAErr) {
          fail('payments_v3.claim_a', claimAErr.message)
        } else {
          // 1. Submit split payment (800 across 600 Villa + 200 Food)
          const { data: autoRows, error: autoErr } = await guestAClient.rpc(
            'submit_payment_auto',
            {
              p_amount: 800,
              p_method: 'upi',
              p_reference: 'UTR-AUTO-1',
              p_note: 'split 800',
              p_paid_on: '2026-12-07',
              p_charge_id: null,
            },
          )

          const batch1Id = Array.isArray(autoRows)
            ? autoRows[0]?.batch_id
            : autoRows?.batch_id
          const autoArr = Array.isArray(autoRows) ? autoRows : [autoRows]
          const villaRow1 = autoArr.find((r) => r?.charge_id === chVillaId)
          const foodRow1 = autoArr.find((r) => r?.charge_id === chFoodId)

          if (
            autoErr ||
            !batch1Id ||
            Number(villaRow1?.amount) !== 600 ||
            Number(foodRow1?.amount) !== 200
          ) {
            fail(
              'payments_v3.submit_payment_auto',
              autoErr?.message ?? JSON.stringify(autoRows),
            )
          } else {
            pass(
              'payments_v3.submit_payment_auto',
              `batch=${batch1Id} split 600+200`,
            )

            // 2. Edit batch to 1200 prioritising Food first -> 500 Food + 600 Villa + 100 Extra (charge_id null)
            const { data: updRows, error: updErr } = await guestAClient.rpc(
              'update_my_payment_batch',
              {
                p_batch_id: batch1Id,
                p_amount: 1200,
                p_method: 'upi',
                p_reference: 'UTR-AUTO-2',
                p_note: 'resplit 1200',
                p_paid_on: '2026-12-07',
                p_charge_id: chFoodId,
              },
            )
            const updArr = Array.isArray(updRows) ? updRows : []
            const uFood = updArr.find((r) => r.charge_id === chFoodId)
            const uVilla = updArr.find((r) => r.charge_id === chVillaId)
            const uExtra = updArr.find((r) => r.charge_id === null)

            if (
              updErr ||
              Number(uFood?.amount) !== 500 ||
              Number(uVilla?.amount) !== 600 ||
              Number(uExtra?.amount) !== 100
            ) {
              fail(
                'payments_v3.update_my_payment_batch',
                updErr?.message ?? JSON.stringify(updRows),
              )
            } else {
              pass(
                'payments_v3.update_my_payment_batch',
                're-split 500 Food + 600 Villa + 100 Extra',
              )
            }

            // 3. Submit a second batch (150) & delete it via delete_my_payment_batch
            const { data: batch2Rows, error: b2Err } = await guestAClient.rpc(
              'submit_payment_auto',
              {
                p_amount: 150,
                p_method: 'cash',
                p_reference: '',
                p_note: 'to delete',
                p_paid_on: '2026-12-07',
                p_charge_id: null,
              },
            )
            const batch2Id = Array.isArray(batch2Rows)
              ? batch2Rows[0]?.batch_id
              : null
            if (b2Err || !batch2Id) {
              fail('payments_v3.submit_batch_2', b2Err?.message ?? 'missing')
            } else {
              const { error: delBErr } = await guestAClient.rpc(
                'delete_my_payment_batch',
                { p_batch_id: batch2Id },
              )
              const { data: remCheck } = await guestAClient
                .from('payments')
                .select('id')
                .eq('batch_id', batch2Id)
              if (delBErr || (remCheck && remCheck.length > 0)) {
                fail(
                  'payments_v3.delete_my_payment_batch',
                  delBErr?.message ?? 'Batch rows remained',
                )
              } else {
                pass('payments_v3.delete_my_payment_batch', 'batch deleted')
              }
            }

            // 4. Admin confirms batch1 & verifies confirmed state + blocked guest edit
            const { error: confErr } = await adminClient
              .from('payments')
              .update({
                status: 'confirmed',
                confirmed_at: new Date().toISOString(),
              })
              .eq('batch_id', batch1Id)
              .eq('status', 'submitted')

            const { data: cbVilla } = await adminClient
              .from('charge_balances')
              .select('confirmed_amount, status')
              .eq('id', chVillaId)
              .single()

            const { error: editConfirmedErr } = await guestAClient.rpc(
              'delete_my_payment_batch',
              { p_batch_id: batch1Id },
            )

            if (
              confErr ||
              Number(cbVilla?.confirmed_amount) !== 600 ||
              !editConfirmedErr
            ) {
              fail(
                'payments_v3.admin_confirm_batch',
                confErr?.message ?? JSON.stringify(cbVilla),
              )
            } else {
              pass(
                'payments_v3.admin_confirm_batch',
                `confirmed batch=${batch1Id}, guest delete blocked`,
              )
            }

            // 5. Admin calls admin_add_payment for Guest A -> immediately confirmed
            const { error: admAddErr } = await adminClient.rpc(
              'admin_add_payment',
              {
                p_guest_id: testGuestAId,
                p_amount: 250,
                p_method: 'cash',
                p_note: 'smoke cash',
                p_paid_on: '2026-12-07',
                p_charge_id: null,
              },
            )
            const { data: admCashRows } = await adminClient
              .from('payments')
              .select('amount, status')
              .eq('guest_id', testGuestAId)
              .eq('note', 'smoke cash')
            if (
              admAddErr ||
              !admCashRows?.[0] ||
              admCashRows[0].status !== 'confirmed' ||
              Number(admCashRows[0].amount) !== 250
            ) {
              fail(
                'payments_v3.admin_add_payment',
                admAddErr?.message ?? JSON.stringify(admCashRows),
              )
            } else {
              pass(
                'payments_v3.admin_add_payment',
                'inserted 250 cash immediately confirmed',
              )
            }

            // 6. Guest B isolation check (cannot read or modify Guest A batch, cannot call admin_add_payment)
            const guestBClient = makeClient()
            await guestBClient.auth.signInAnonymously()
            await guestBClient.rpc('claim_guest', { p_code: codeB })
            const { data: bPayRows } = await guestBClient
              .from('payments')
              .select('id')
              .eq('batch_id', batch1Id)
            const { error: bUpdBatchErr } = await guestBClient.rpc(
              'update_my_payment_batch',
              {
                p_batch_id: batch1Id,
                p_amount: 10,
                p_method: 'upi',
                p_reference: '',
                p_note: '',
                p_paid_on: '2026-12-07',
                p_charge_id: null,
              },
            )
            const { error: bAdminAddErr } = await guestBClient.rpc(
              'admin_add_payment',
              {
                p_guest_id: testGuestAId,
                p_amount: 50,
                p_method: 'cash',
                p_note: 'hack',
                p_paid_on: '2026-12-07',
                p_charge_id: null,
              },
            )
            if (
              Array.isArray(bPayRows) &&
              bPayRows.length === 0 &&
              bUpdBatchErr &&
              bAdminAddErr
            ) {
              pass(
                'payments_v3.cross_guest_isolation',
                'guest B cannot read/edit guest A batch or call admin_add_payment',
              )
            } else {
              fail(
                'payments_v3.cross_guest_isolation',
                'Guest B accessed/modified Guest A batch or ran admin_add_payment',
              )
            }
          }
        }
      }
    }

    // Payments v4 consistency & admin_adjust_batch smoke tests
    const v4Suffix = randomUUID().replace(/-/g, '').slice(0, 4).toUpperCase()
    const codeV4A = `V4A${v4Suffix}`
    const codeV4B = `V4B${v4Suffix}`

    const { data: gV4A, error: gV4AErr } = await adminClient
      .from('guests')
      .insert({
        name: '__smoke_v4_a__',
        nickname: 'Smoke V4A',
        tagline: 'Smoke v4',
        initials: '4A',
        role: 'guest',
        accent: 'teal',
        rsvp_status: 'in',
        invite_code: codeV4A,
      })
      .select('id')
      .single()

    if (gV4AErr || !gV4A?.id) {
      fail('payments_v4.setup_guest_a', gV4AErr?.message ?? 'No row')
    } else {
      testGuestV4AId = gV4A.id
      const guestV4AClient = makeClient()
      await guestV4AClient.auth.signInAnonymously()
      const { error: claimV4AErr } = await guestV4AClient.rpc('claim_guest', {
        p_code: codeV4A,
      })

      if (claimV4AErr) {
        fail('payments_v4.claim_guest_a', claimV4AErr.message)
      } else {
        // (a) Guest records Rs 80 with no expense -> credit row
        const { data: creditRows, error: crErr } = await guestV4AClient.rpc(
          'submit_payment_auto',
          {
            p_amount: 80,
            p_method: 'upi',
            p_reference: 'V4-CRED-80',
            p_note: 'ahead 80',
            p_paid_on: '2026-12-07',
            p_charge_id: null,
          },
        )
        const crArr = Array.isArray(creditRows) ? creditRows : []
        if (
          crErr ||
          crArr.length !== 1 ||
          crArr[0]?.charge_id !== null ||
          Number(crArr[0]?.amount) !== 80
        ) {
          fail(
            'payments_v4.credit_before_expense',
            crErr?.message ?? JSON.stringify(creditRows),
          )
        } else {
          // Admin adds Rs 100 expense -> trigger auto-applies Rs 80 credit to it
          const { data: exp100, error: expErr } = await adminClient
            .from('charges')
            .insert({
              guest_id: testGuestV4AId,
              title: '__smoke_v4_exp__',
              amount: 100,
              currency: 'INR',
              due_date: '2026-12-08',
              admin_note: 'smoke v4',
            })
            .select('id')
            .single()

          if (expErr || !exp100?.id) {
            fail('payments_v4.add_expense_100', expErr?.message ?? 'No charge')
          } else {
            const { data: afterExpPays } = await adminClient
              .from('payments')
              .select('id, charge_id, amount, status')
              .eq('guest_id', testGuestV4AId)

            const appliedRow = (afterExpPays ?? []).find(
              (r) => r.charge_id === exp100.id,
            )
            const leftCreditRows = (afterExpPays ?? []).filter(
              (r) => r.charge_id === null,
            )

            if (
              !appliedRow ||
              Number(appliedRow.amount) !== 80 ||
              leftCreditRows.length !== 0
            ) {
              fail(
                'payments_v4.credit_auto_applied',
                JSON.stringify(afterExpPays),
              )
            } else {
              pass(
                'payments_v4.credit_auto_applied',
                'Rs 80 credit auto-applied to new Rs 100 expense',
              )

              // Guest pays remaining Rs 20 -> no credit rows remain and expense is fully paid
              const { data: pay20Rows, error: pay20Err } =
                await guestV4AClient.rpc('submit_payment_auto', {
                  p_amount: 20,
                  p_method: 'upi',
                  p_reference: 'V4-REST-20',
                  p_note: 'rest 20',
                  p_paid_on: '2026-12-07',
                  p_charge_id: null,
                })

              await adminClient
                .from('payments')
                .update({
                  status: 'confirmed',
                  confirmed_at: new Date().toISOString(),
                })
                .eq('guest_id', testGuestV4AId)
                .eq('status', 'submitted')

              const { data: finalPaysA } = await adminClient
                .from('payments')
                .select('id, charge_id, amount, status')
                .eq('guest_id', testGuestV4AId)
              const { data: finalBalA } = await adminClient
                .from('charge_balances')
                .select('amount, confirmed_amount, pending_amount, status')
                .eq('id', exp100.id)
                .single()

              const remainingCreditA = (finalPaysA ?? []).filter(
                (r) => r.charge_id === null,
              )

              if (
                pay20Err ||
                !Array.isArray(pay20Rows) ||
                remainingCreditA.length !== 0 ||
                Number(finalBalA?.confirmed_amount) !== 100 ||
                Number(finalBalA?.pending_amount) !== 0 ||
                finalBalA?.status !== 'confirmed'
              ) {
                fail(
                  'payments_v4.credit_plus_topup_fully_paid',
                  pay20Err?.message ??
                    JSON.stringify({ finalPaysA, finalBalA }),
                )
              } else {
                pass(
                  'payments_v4.credit_plus_topup_fully_paid',
                  'Rs 80 + Rs 20 settled Rs 100 expense with 0 credit rows remaining',
                )
              }
            }
          }
        }
      }
    }

    const { data: gV4B, error: gV4BErr } = await adminClient
      .from('guests')
      .insert({
        name: '__smoke_v4_b__',
        nickname: 'Smoke V4B',
        tagline: 'Smoke v4',
        initials: '4B',
        role: 'guest',
        accent: 'gold',
        rsvp_status: 'in',
        invite_code: codeV4B,
      })
      .select('id')
      .single()

    if (gV4BErr || !gV4B?.id) {
      fail('payments_v4.setup_guest_b', gV4BErr?.message ?? 'No row')
    } else {
      testGuestV4BId = gV4B.id
      const { data: chB, error: chBErr } = await adminClient
        .from('charges')
        .insert({
          guest_id: testGuestV4BId,
          title: '__smoke_v4_villa__',
          amount: 100,
          currency: 'INR',
          due_date: '2026-12-08',
          admin_note: 'smoke v4 adjust',
        })
        .select('id')
        .single()

      if (chBErr || !chB?.id) {
        fail('payments_v4.setup_charge_b', chBErr?.message ?? 'No charge')
      } else {
        const guestV4BClient = makeClient()
        await guestV4BClient.auth.signInAnonymously()
        const { error: claimV4BErr } = await guestV4BClient.rpc(
          'claim_guest',
          { p_code: codeV4B },
        )

        if (claimV4BErr) {
          fail('payments_v4.claim_guest_b', claimV4BErr.message)
        } else {
          const { data: bSubmitRows, error: bSubErr } =
            await guestV4BClient.rpc('submit_payment_auto', {
              p_amount: 100,
              p_method: 'upi',
              p_reference: 'V4-ADJ-100',
              p_note: 'sent 100',
              p_paid_on: '2026-12-07',
              p_charge_id: null,
            })

          const batchV4BId = Array.isArray(bSubmitRows)
            ? bSubmitRows[0]?.batch_id
            : null

          if (bSubErr || !batchV4BId) {
            fail(
              'payments_v4.submit_100',
              bSubErr?.message ?? JSON.stringify(bSubmitRows),
            )
          } else {
            // (c) Non-admin cannot call admin_adjust_batch
            const { error: anonAdjErr } = await anonClient.rpc(
              'admin_adjust_batch',
              {
                p_batch_id: batchV4BId,
                p_new_total: 90,
                p_kind: 'returned',
                p_note: '',
              },
            )
            const { error: guestAdjErr } = await guestV4BClient.rpc(
              'admin_adjust_batch',
              {
                p_batch_id: batchV4BId,
                p_new_total: 90,
                p_kind: 'returned',
                p_note: '',
              },
            )
            if (anonAdjErr && guestAdjErr) {
              pass(
                'payments_v4.non_admin_adjust_blocked',
                'unclaimed anon & guest blocked from admin_adjust_batch',
              )
            } else {
              fail(
                'payments_v4.non_admin_adjust_blocked',
                'Non-admin unexpectedly called admin_adjust_batch',
              )
            }

            // (b) Admin adjusts Rs 100 -> Rs 90 with kind 'returned'
            const { data: adjRows, error: adjErr } = await adminClient.rpc(
              'admin_adjust_batch',
              {
                p_batch_id: batchV4BId,
                p_new_total: 90,
                p_kind: 'returned',
                p_note: '',
              },
            )
            const adjArr = Array.isArray(adjRows) ? adjRows : []
            const adjRow = adjArr[0]
            const { data: balB } = await adminClient
              .from('charge_balances')
              .select('amount, confirmed_amount, pending_amount, status')
              .eq('id', chB.id)
              .single()

            const guestRemainingB = Math.max(
              0,
              Number(balB?.amount ?? 0) -
                Number(balB?.confirmed_amount ?? 0) -
                Number(balB?.pending_amount ?? 0),
            )

            if (
              adjErr ||
              adjArr.length === 0 ||
              Number(adjRow?.amount) !== 90 ||
              adjRow?.status !== 'confirmed' ||
              Number(adjRow?.claimed_amount) !== 100 ||
              adjRow?.adjust_kind !== 'returned' ||
              typeof adjRow?.admin_note !== 'string' ||
              !adjRow.admin_note.toLowerCase().includes('returned') ||
              Number(balB?.confirmed_amount) !== 90 ||
              Number(balB?.pending_amount) !== 0 ||
              guestRemainingB !== 10
            ) {
              fail(
                'payments_v4.admin_adjust_batch_returned',
                adjErr?.message ?? JSON.stringify({ adjArr, balB }),
              )
            } else {
              pass(
                'payments_v4.admin_adjust_batch_returned',
                `claimed=100, confirmed=90, note="${adjRow.admin_note}", remaining=${guestRemainingB}`,
              )
            }
          }
        }
      }
    }
  } finally {
    if (testGuestV4AId) {
      await adminClient.from('payments').delete().eq('guest_id', testGuestV4AId)
      await adminClient.from('charges').delete().eq('guest_id', testGuestV4AId)
      await adminClient.from('guests').delete().eq('id', testGuestV4AId)
    }
    if (testGuestV4BId) {
      await adminClient.from('payments').delete().eq('guest_id', testGuestV4BId)
      await adminClient.from('charges').delete().eq('guest_id', testGuestV4BId)
      await adminClient.from('guests').delete().eq('id', testGuestV4BId)
    }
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
