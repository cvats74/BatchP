import { createClient } from '@supabase/supabase-js'
import { randomUUID } from 'node:crypto'

const supabaseUrl = process.env.VITE_SUPABASE_URL
const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY
const inviteCode = process.argv[2]?.trim()

if (!supabaseUrl || !supabaseAnonKey) {
  console.error(
    'FAIL  env: Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY. Run with: node --env-file=.env.local scripts/smoke-photos.mjs <INVITE_CODE>',
  )
  process.exit(1)
}

if (!inviteCode) {
  console.error(
    'FAIL  args: Missing invite code. Run with: node --env-file=.env.local scripts/smoke-photos.mjs <INVITE_CODE>',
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

/**
 * Generates a minimal valid 1x1 grayscale JPEG byte buffer without external deps.
 */
function createTinyJpegBuffer() {
  return Buffer.from([
    // SOI
    0xff, 0xd8,
    // APP0 (JFIF)
    0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x01,
    0x00, 0x48, 0x00, 0x48, 0x00, 0x00,
    // DQT
    0xff, 0xdb, 0x00, 0x43, 0x00,
    ...new Array(64).fill(0x01),
    // SOF0 (1x1, 8-bit, 1 component)
    0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x01, 0x00, 0x01, 0x01, 0x01, 0x11,
    0x00,
    // DHT (DC)
    0xff, 0xc4, 0x00, 0x14, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    // DHT (AC)
    0xff, 0xc4, 0x00, 0x14, 0x10, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    // SOS
    0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00,
    // Entropy-coded data (DC=0, AC=EOB, padded)
    0x3f,
    // EOI
    0xff, 0xd9,
  ])
}

async function main() {
  let uploadedPhotoId = null
  let displayPath = null
  let thumbPath = null

  try {
    // 1. Anonymous sign-in
    const { data: anonData, error: anonErr } =
      await supabase.auth.signInAnonymously()
    if (anonErr || !anonData.session) {
      fail('auth.signInAnonymously', anonErr?.message ?? 'No session returned')
      process.exit(1)
    }
    pass('auth.signInAnonymously', `uid=${anonData.session.user.id}`)

    // 2. Claim guest using invite code argument
    const { data: claimed, error: claimErr } = await supabase.rpc(
      'claim_guest',
      { p_code: inviteCode },
    )
    if (claimErr || !claimed?.id) {
      fail(
        'rpc.claim_guest',
        claimErr?.message ?? 'Returned null (invite code not recognized)',
      )
      process.exit(1)
    }
    pass('rpc.claim_guest', `claimed ${claimed.name} (${claimed.id})`)

    const jpegBytes = createTinyJpegBuffer()

    // 3. Verify uploading to ANOTHER guest's folder fails
    const { data: otherGuests } = await supabase
      .from('crew_public')
      .select('id')
      .neq('id', claimed.id)
      .limit(1)
    const otherGuestId =
      otherGuests?.[0]?.id ?? '00000000-0000-4000-8000-000000000099'
    const forbiddenPath = `${otherGuestId}/${randomUUID()}.jpg`

    const { error: forbiddenErr } = await supabase.storage
      .from('moments')
      .upload(forbiddenPath, jpegBytes, {
        contentType: 'image/jpeg',
        cacheControl: '31536000',
        upsert: false,
      })

    if (forbiddenErr) {
      pass(
        'storage.upload (other guest folder blocked)',
        forbiddenErr.message,
      )
    } else {
      await supabase.storage.from('moments').remove([forbiddenPath])
      fail(
        'storage.upload (other guest folder blocked)',
        `Upload to ${forbiddenPath} unexpectedly succeeded`,
      )
    }

    // 4. Upload display and thumb JPEGs to own guest folder
    const photoUuid = randomUUID()
    displayPath = `${claimed.id}/${photoUuid}.jpg`
    thumbPath = `${claimed.id}/${photoUuid}_t.jpg`

    const { error: displayErr } = await supabase.storage
      .from('moments')
      .upload(displayPath, jpegBytes, {
        contentType: 'image/jpeg',
        cacheControl: '31536000',
        upsert: false,
      })

    if (displayErr) {
      fail('storage.upload (display)', displayErr.message)
    } else {
      pass('storage.upload (display)', displayPath)
    }

    const { error: thumbErr } = await supabase.storage
      .from('moments')
      .upload(thumbPath, jpegBytes, {
        contentType: 'image/jpeg',
        cacheControl: '31536000',
        upsert: false,
      })

    if (thumbErr) {
      fail('storage.upload (thumb)', thumbErr.message)
    } else {
      pass('storage.upload (thumb)', thumbPath)
    }

    // 5. Register photo via add_photo RPC
    if (!displayErr && !thumbErr) {
      const { data: added, error: addErr } = await supabase.rpc('add_photo', {
        p_path: displayPath,
        p_thumb_path: thumbPath,
        p_width: 1,
        p_height: 1,
        p_caption: 'Smoke test photo',
      })

      if (addErr || !added?.id) {
        fail('rpc.add_photo', addErr?.message ?? 'No photo row returned')
      } else {
        uploadedPhotoId = added.id
        pass('rpc.add_photo', `id=${uploadedPhotoId}`)
      }
    }

    // 6. List photos ordered by created_at desc with crew_public(name) join
    if (uploadedPhotoId) {
      const { data: listed, error: listErr } = await supabase
        .from('photos')
        .select(
          'id, guest_id, path, thumb_path, width, height, caption, created_at, crew_public(name)',
        )
        .order('created_at', { ascending: false })

      if (listErr) {
        fail('photos.list', listErr.message)
      } else {
        const match = (listed ?? []).find((row) => row.id === uploadedPhotoId)
        if (!match) {
          fail('photos.list', 'Uploaded photo not found in list')
        } else {
          const crewName = Array.isArray(match.crew_public)
            ? match.crew_public[0]?.name
            : match.crew_public?.name
          const { data: pubFull } = supabase.storage
            .from('moments')
            .getPublicUrl(match.path)
          const { data: pubThumb } = supabase.storage
            .from('moments')
            .getPublicUrl(match.thumb_path)

          if (!crewName || !pubFull?.publicUrl || !pubThumb?.publicUrl) {
            fail(
              'photos.list',
              `Missing join/URL data (crewName=${crewName}, url=${pubFull?.publicUrl})`,
            )
          } else {
            pass(
              'photos.list',
              `${listed.length} photo(s), uploader=${crewName}`,
            )
          }
        }
      }
    }

    // 7. Delete photo row first, then remove storage objects
    if (uploadedPhotoId) {
      const { data: deletedRow, error: delErr } = await supabase
        .from('photos')
        .delete()
        .eq('id', uploadedPhotoId)
        .eq('guest_id', claimed.id)
        .select('path, thumb_path')
        .maybeSingle()

      if (delErr || !deletedRow) {
        fail(
          'photos.delete',
          delErr?.message ?? 'Delete returned no matching row',
        )
      } else {
        const { error: removeErr } = await supabase.storage
          .from('moments')
          .remove([deletedRow.path, deletedRow.thumb_path])

        if (removeErr) {
          fail('storage.remove', removeErr.message)
        } else {
          const { data: remaining } = await supabase
            .from('photos')
            .select('id')
            .eq('id', uploadedPhotoId)
          if (remaining && remaining.length > 0) {
            fail('photos.delete verify', 'Photo row still exists after delete')
          } else {
            uploadedPhotoId = null
            displayPath = null
            thumbPath = null
            pass('photos.delete + storage.remove', 'row and objects deleted')
          }
        }
      }
    }
  } finally {
    // Best-effort cleanup if something failed mid-run
    if (uploadedPhotoId) {
      await supabase.from('photos').delete().eq('id', uploadedPhotoId)
    }
    const leftoverPaths = [displayPath, thumbPath].filter(Boolean)
    if (leftoverPaths.length > 0) {
      await supabase.storage.from('moments').remove(leftoverPaths)
    }
  }

  if (failures > 0) {
    console.error(`\nPhoto smoke test finished with ${failures} failure(s).`)
    process.exit(1)
  }
  console.log('\nAll photo smoke checks passed.')
}

main().catch((err) => {
  console.error('FAIL  unhandled:', err)
  process.exit(1)
})
