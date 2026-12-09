import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.VITE_SUPABASE_URL
const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY
const inviteCode = process.argv[2]?.trim()

if (!supabaseUrl || !supabaseAnonKey) {
  console.error(
    'FAIL  env: Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY. Run with: node --env-file=.env scripts/smoke.mjs [INVITE_CODE]',
  )
  process.exit(1)
}

const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
})

let failures = 0

function pass(name, detail = '') {
  console.log(`PASS  ${name}${detail ? ` — ${detail}` : ''}`)
}

function fail(name, detail = '') {
  failures += 1
  console.error(`FAIL  ${name}${detail ? ` — ${detail}` : ''}`)
}

async function main() {
  // 1. Anonymous sign-in
  const { data: anonData, error: anonErr } =
    await supabase.auth.signInAnonymously()
  if (anonErr || !anonData.session) {
    fail('auth.signInAnonymously', anonErr?.message ?? 'No session returned')
    process.exit(1)
  }
  pass('auth.signInAnonymously', `uid=${anonData.session.user.id}`)

  // 2. Read crew_public (expects rows without invite_code)
  const { data: crew, error: crewErr } = await supabase
    .from('crew_public')
    .select('*')
  if (crewErr) {
    fail('crew_public select', crewErr.message)
  } else if (!Array.isArray(crew) || crew.length === 0) {
    fail('crew_public select', 'Expected >= 1 row in crew_public')
  } else if (crew.some((row) => 'invite_code' in row)) {
    fail('crew_public privacy', 'invite_code column leaked in crew_public')
  } else {
    pass('crew_public select', `${crew.length} rows, no invite_code`)
  }

  // 3. Read guests before claim (expects empty array due to RLS)
  const { data: guestsData, error: guestsErr } = await supabase
    .from('guests')
    .select('*')
  if (guestsErr) {
    fail('guests select (unclaimed)', guestsErr.message)
  } else if (!Array.isArray(guestsData) || guestsData.length !== 0) {
    fail(
      'guests select (unclaimed)',
      `Expected [] but got ${guestsData?.length ?? 'non-array'} rows`,
    )
  } else {
    pass('guests select (unclaimed)', '[] (protected by RLS)')
  }

  // 4. Read charges before claim (expects empty array due to RLS)
  const { data: chargesData, error: chargesErr } = await supabase
    .from('charges')
    .select('*')
  if (chargesErr) {
    fail('charges select (unclaimed)', chargesErr.message)
  } else if (!Array.isArray(chargesData) || chargesData.length !== 0) {
    fail(
      'charges select (unclaimed)',
      `Expected [] but got ${chargesData?.length ?? 'non-array'} rows`,
    )
  } else {
    pass('charges select (unclaimed)', '[] (protected by RLS)')
  }

  // 4b. Read payments and charge_balances before claim (expects empty arrays due to RLS)
  const { data: paymentsData, error: paymentsErr } = await supabase
    .from('payments')
    .select('*')
  if (paymentsErr) {
    fail('payments select (unclaimed)', paymentsErr.message)
  } else if (!Array.isArray(paymentsData) || paymentsData.length !== 0) {
    fail(
      'payments select (unclaimed)',
      `Expected [] but got ${paymentsData?.length ?? 'non-array'} rows`,
    )
  } else {
    pass('payments select (unclaimed)', '[] (protected by RLS)')
  }

  const { data: cbData, error: cbErr } = await supabase
    .from('charge_balances')
    .select('*')
  if (cbErr) {
    fail('charge_balances select (unclaimed)', cbErr.message)
  } else if (!Array.isArray(cbData) || cbData.length !== 0) {
    fail(
      'charge_balances select (unclaimed)',
      `Expected [] but got ${cbData?.length ?? 'non-array'} rows`,
    )
  } else {
    pass('charge_balances select (unclaimed)', '[] (protected by RLS)')
  }

  const { error: anonAdjustErr } = await supabase.rpc('admin_adjust_batch', {
    p_batch_id: '00000000-0000-0000-0000-000000000000',
    p_new_total: 90,
    p_kind: 'returned',
    p_note: '',
  })
  if (anonAdjustErr) {
    pass('payments_v4.anon_admin_adjust_blocked', anonAdjustErr.message)
  } else {
    fail(
      'payments_v4.anon_admin_adjust_blocked',
      'Unclaimed anon unexpectedly called admin_adjust_batch',
    )
  }

  // 5. Read site_settings
  const { data: settingsData, error: settingsErr } = await supabase
    .from('site_settings')
    .select('key, value')
    .eq('key', 'trip')
  if (settingsErr) {
    fail('site_settings select', settingsErr.message)
  } else if (!Array.isArray(settingsData) || settingsData.length === 0) {
    fail('site_settings select', "Expected 'trip' row in site_settings")
  } else {
    pass(
      'site_settings select',
      `key='trip' (${settingsData[0]?.value?.title ?? 'loaded'})`,
    )
  }

  // 6. Optional invite code verification: claim_guest + get_me + own charges
  if (inviteCode) {
    const { data: claimed, error: claimErr } = await supabase.rpc(
      'claim_guest',
      { p_code: inviteCode },
    )
    if (claimErr) {
      fail('rpc.claim_guest', claimErr.message)
    } else if (!claimed || !claimed.id) {
      fail('rpc.claim_guest', 'Returned null (code not recognized)')
    } else {
      pass('rpc.claim_guest', `claimed ${claimed.name} (${claimed.id})`)
    }

    const { data: me, error: meErr } = await supabase.rpc('get_me')
    if (meErr) {
      fail('rpc.get_me', meErr.message)
    } else if (!me || !me.id) {
      fail('rpc.get_me', 'Returned null after claim_guest')
    } else {
      pass('rpc.get_me', `restored ${me.name} (${me.id})`)
    }

    const { data: ownCharges, error: ownChargesErr } = await supabase
      .from('charge_balances')
      .select(
        'id, title, amount, status, due_date, confirmed_amount, pending_amount',
      )
      .order('due_date', { ascending: true })
    if (ownChargesErr) {
      fail('charge_balances select (claimed)', ownChargesErr.message)
    } else if (!Array.isArray(ownCharges)) {
      fail('charge_balances select (claimed)', 'Expected array of own charges')
    } else {
      pass('charge_balances select (claimed)', `${ownCharges.length} charge(s)`)
    }

    const { data: ownPayments, error: ownPaymentsErr } = await supabase
      .from('payments')
      .select(
        'id, batch_id, charge_id, amount, claimed_amount, adjust_kind, method, status, paid_on',
      )
    if (ownPaymentsErr) {
      fail('payments select (claimed)', ownPaymentsErr.message)
    } else if (!Array.isArray(ownPayments)) {
      fail('payments select (claimed)', 'Expected array of own payments')
    } else {
      pass('payments select (claimed)', `${ownPayments.length} payment(s)`)
    }

    const { error: guestAdjustErr } = await supabase.rpc('admin_adjust_batch', {
      p_batch_id: '00000000-0000-0000-0000-000000000000',
      p_new_total: 90,
      p_kind: 'returned',
      p_note: '',
    })
    if (guestAdjustErr) {
      pass('payments_v4.guest_admin_adjust_blocked', guestAdjustErr.message)
    } else {
      fail(
        'payments_v4.guest_admin_adjust_blocked',
        'Claimed guest unexpectedly called admin_adjust_batch',
      )
    }
  } else {
    console.log(
      'SKIP  claim_guest / get_me / own charges — pass [INVITE_CODE] to test',
    )
  }

  if (failures > 0) {
    console.error(`\nSmoke test finished with ${failures} failure(s).`)
    process.exit(1)
  }
  console.log('\nAll smoke checks passed.')
}

main().catch((err) => {
  console.error('FAIL  unhandled:', err)
  process.exit(1)
})
