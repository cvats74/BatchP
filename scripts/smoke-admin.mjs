import { createClient } from '@supabase/supabase-js'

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

async function main() {
  const adminClient = makeClient()
  const anonClient = makeClient()
  let testChargeId = null
  let testPollId = null
  let testScheduleId = null
  let originalTripSetting = null
  let hadTripSetting = false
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
  } finally {
    if (testChargeId) {
      await adminClient.from('charges').delete().eq('id', testChargeId)
    }
    if (testPollId) {
      await adminClient.from('polls').delete().eq('id', testPollId)
    }
    if (testScheduleId) {
      await adminClient.from('schedule_items').delete().eq('id', testScheduleId)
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
