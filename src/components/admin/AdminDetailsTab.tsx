import { Globe, KeyRound, Save } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useToast, useTripSettingsRefresh } from '../../data'
import {
  adminRepo,
  type AdminTripDetailsPayload,
  type AdminTripPrivateDetails,
  type AdminTripPublicDetails,
} from '../../data/adminRepo'
import { mapRpcError } from '../../lib/errors'
import { isoToIstLocalInput, istLocalInputToIso } from './adminUtils'

interface AdminDetailsTabProps {
  details: AdminTripDetailsPayload
  onDetailsChange: (next: AdminTripDetailsPayload) => void
}

function validateOptionalHttpUrl(value: string, label: string): string | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return `${label} must start with http:// or https://.`
    }
    return null
  } catch {
    return `${label} must be a valid URL.`
  }
}

function validateOptionalPhone(value: string, label: string): string | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  if (!/^[+\d][\d\s\-()]{5,19}$/.test(trimmed)) {
    return `${label} contains invalid phone characters.`
  }
  const digitCount = trimmed.replace(/\D/g, '').length
  if (digitCount < 7 || digitCount > 15) {
    return `${label} should have 7–15 digits.`
  }
  return null
}

export function AdminDetailsTab({
  details,
  onDetailsChange,
}: AdminDetailsTabProps) {
  const { showToast } = useToast()
  const refreshSettings = useTripSettingsRefresh()

  const [pub, setPub] = useState<AdminTripPublicDetails>(details.publicDetails)
  const [priv, setPriv] = useState<AdminTripPrivateDetails>(
    details.privateDetails,
  )
  const [savingPub, setSavingPub] = useState(false)
  const [savingPriv, setSavingPriv] = useState(false)
  const [privateErrors, setPrivateErrors] = useState<string[]>([])

  const handleSavePublic = async (e: FormEvent) => {
    e.preventDefault()
    if (savingPub) return

    setSavingPub(true)
    try {
      const normalized: AdminTripPublicDetails = {
        title: pub.title.trim(),
        groom: pub.groom.trim(),
        villa_name: pub.villa_name.trim(),
        place: pub.place.trim(),
        meeting_point: pub.meeting_point.trim(),
        depart_at: pub.depart_at,
        arrive_at: pub.arrive_at,
        leave_at: pub.leave_at,
        home_at: pub.home_at,
        rsvp_deadline: pub.rsvp_deadline,
      }
      await adminRepo.saveTripPublicDetails(
        normalized,
        details.extraPublicFields,
      )
      onDetailsChange({
        ...details,
        publicDetails: normalized,
      })
      await refreshSettings()
      showToast('Public trip details saved.', 'success')
    } catch (err) {
      showToast(
        mapRpcError(err, 'Unable to save public trip details.').message,
        'error',
      )
    } finally {
      setSavingPub(false)
    }
  }

  const handleSavePrivate = async (e: FormEvent) => {
    e.preventDefault()
    if (savingPriv) return

    const errs = [
      validateOptionalHttpUrl(priv.maps_url, 'Maps URL'),
      validateOptionalHttpUrl(priv.listing_url, 'Listing URL'),
      validateOptionalPhone(priv.host_phone, 'Host phone'),
      validateOptionalPhone(priv.organiser_phone, 'Organiser phone'),
    ].filter((x): x is string => Boolean(x))

    setPrivateErrors(errs)
    if (errs.length > 0) {
      showToast(errs[0], 'error')
      return
    }

    setSavingPriv(true)
    try {
      const normalized: AdminTripPrivateDetails = {
        address: priv.address.trim(),
        maps_url: priv.maps_url.trim(),
        listing_url: priv.listing_url.trim(),
        host_phone: priv.host_phone.trim(),
        organiser_phone: priv.organiser_phone.trim(),
        upi_id: priv.upi_id.trim(),
      }
      await adminRepo.saveTripPrivateDetails(normalized)
      onDetailsChange({
        ...details,
        privateDetails: normalized,
      })
      showToast('Private stay & payment details saved.', 'success')
    } catch (err) {
      showToast(
        mapRpcError(err, 'Unable to save private trip details.').message,
        'error',
      )
    } finally {
      setSavingPriv(false)
    }
  }

  const updateTimestampField = (
    key:
      | 'depart_at'
      | 'arrive_at'
      | 'leave_at'
      | 'home_at'
      | 'rsvp_deadline',
    localVal: string,
  ) => {
    const iso = istLocalInputToIso(localVal)
    setPub((prev) => ({
      ...prev,
      [key]: iso ?? '',
    }))
  }

  return (
    <div className="space-y-6">
      {/* Public settings: site_settings 'trip' */}
      <form
        onSubmit={(e) => void handleSavePublic(e)}
        className="glass-card space-y-4 p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan/45 bg-cyan/12 px-2.5 py-0.5 text-[11px] font-medium text-cyan">
              <Globe size={12} />
              Visible to everyone
            </span>
            <h2 className="mt-2 font-display text-xl font-semibold text-ivory">
              Public Trip Details
            </h2>
            <p className="text-xs text-muted">
              Stored in <code>site_settings</code> (&lsquo;trip&rsquo;). Times
              are in IST (+05:30).
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="block space-y-1">
            <span className="caps-label text-muted">Title</span>
            <input
              type="text"
              required
              value={pub.title}
              onChange={(e) => setPub({ ...pub, title: e.target.value })}
              className="min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg/70 px-3 text-base text-ivory focus:border-cyan focus:outline-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="caps-label text-muted">Groom</span>
            <input
              type="text"
              required
              value={pub.groom}
              onChange={(e) => setPub({ ...pub, groom: e.target.value })}
              className="min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg/70 px-3 text-base text-ivory focus:border-cyan focus:outline-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="caps-label text-muted">Villa name</span>
            <input
              type="text"
              required
              value={pub.villa_name}
              onChange={(e) => setPub({ ...pub, villa_name: e.target.value })}
              className="min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg/70 px-3 text-base text-ivory focus:border-cyan focus:outline-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="caps-label text-muted">Place</span>
            <input
              type="text"
              required
              value={pub.place}
              onChange={(e) => setPub({ ...pub, place: e.target.value })}
              className="min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg/70 px-3 text-base text-ivory focus:border-cyan focus:outline-none"
            />
          </label>

          <label className="block space-y-1 sm:col-span-2">
            <span className="caps-label text-muted">Meeting point</span>
            <input
              type="text"
              required
              value={pub.meeting_point}
              onChange={(e) =>
                setPub({ ...pub, meeting_point: e.target.value })
              }
              className="min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg/70 px-3 text-base text-ivory focus:border-cyan focus:outline-none"
            />
          </label>

          {(
            [
              { key: 'depart_at', label: 'Depart at (IST)' },
              { key: 'arrive_at', label: 'Arrive at (IST)' },
              { key: 'leave_at', label: 'Leave at (IST)' },
              { key: 'home_at', label: 'Home at (IST)' },
              { key: 'rsvp_deadline', label: 'RSVP deadline (IST)' },
            ] as const
          ).map(({ key, label }) => (
            <label key={key} className="block space-y-1">
              <span className="caps-label text-muted">{label}</span>
              <input
                type="datetime-local"
                required
                value={isoToIstLocalInput(pub[key])}
                onChange={(e) => updateTimestampField(key, e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg/70 px-3 text-base text-ivory focus:border-cyan focus:outline-none"
              />
            </label>
          ))}
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingPub}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-cyan/55 bg-cyan/18 px-4 text-xs font-semibold text-ivory hover:bg-cyan/26 disabled:opacity-50"
          >
            <Save size={14} className="text-cyan" />
            <span>{savingPub ? 'Saving...' : 'Save public details'}</span>
          </button>
        </div>
      </form>

      {/* Private settings: member_settings 'trip_private' */}
      <form
        onSubmit={(e) => void handleSavePrivate(e)}
        className="glass-card space-y-4 p-4 sm:p-5"
      >
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-gold/45 bg-gold/12 px-2.5 py-0.5 text-[11px] font-medium text-gold">
            <KeyRound size={12} />
            Visible only after entering a code
          </span>
          <h2 className="mt-2 font-display text-xl font-semibold text-ivory">
            Private Stay & Payment Details
          </h2>
          <p className="text-xs text-muted">
            Stored in <code>member_settings</code> (&lsquo;trip_private&rsquo;).
            Guests see updates on next refresh.
          </p>
        </div>

        {privateErrors.length > 0 && (
          <div
            role="alert"
            className="rounded-xl border border-coral/45 bg-coral/12 px-3.5 py-2.5 text-xs text-coral"
          >
            {privateErrors.map((msg) => (
              <p key={msg}>{msg}</p>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block space-y-1 sm:col-span-2">
            <span className="caps-label text-muted">Villa Address</span>
            <textarea
              rows={2}
              value={priv.address}
              onChange={(e) => setPriv({ ...priv, address: e.target.value })}
              placeholder="Full villa street address & landmark"
              className="w-full rounded-xl border border-gold/30 bg-bg/70 px-3 py-2.5 text-base text-ivory placeholder:text-muted/50 focus:border-cyan focus:outline-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="caps-label text-muted">Maps URL</span>
            <input
              type="url"
              value={priv.maps_url}
              onChange={(e) => setPriv({ ...priv, maps_url: e.target.value })}
              placeholder="https://maps.google.com/..."
              className="min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg/70 px-3 text-base text-ivory placeholder:text-muted/50 focus:border-cyan focus:outline-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="caps-label text-muted">Listing URL</span>
            <input
              type="url"
              value={priv.listing_url}
              onChange={(e) =>
                setPriv({ ...priv, listing_url: e.target.value })
              }
              placeholder="https://airbnb.com/..."
              className="min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg/70 px-3 text-base text-ivory placeholder:text-muted/50 focus:border-cyan focus:outline-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="caps-label text-muted">Host phone</span>
            <input
              type="tel"
              value={priv.host_phone}
              onChange={(e) => setPriv({ ...priv, host_phone: e.target.value })}
              placeholder="+91 98..."
              className="min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg/70 px-3 text-base text-ivory placeholder:text-muted/50 focus:border-cyan focus:outline-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="caps-label text-muted">Organiser phone</span>
            <input
              type="tel"
              value={priv.organiser_phone}
              onChange={(e) =>
                setPriv({ ...priv, organiser_phone: e.target.value })
              }
              placeholder="+91 98..."
              className="min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg/70 px-3 text-base text-ivory placeholder:text-muted/50 focus:border-cyan focus:outline-none"
            />
          </label>

          <label className="block space-y-1 sm:col-span-2">
            <span className="caps-label text-muted">UPI ID</span>
            <input
              type="text"
              value={priv.upi_id}
              onChange={(e) => setPriv({ ...priv, upi_id: e.target.value })}
              placeholder="name@upi"
              className="min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg/70 px-3 text-base text-ivory placeholder:text-muted/50 focus:border-cyan focus:outline-none"
            />
          </label>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingPriv}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-gold/55 bg-gold/18 px-4 text-xs font-semibold text-ivory hover:bg-gold/26 disabled:opacity-50"
          >
            <Save size={14} className="text-gold" />
            <span>{savingPriv ? 'Saving...' : 'Save private details'}</span>
          </button>
        </div>
      </form>
    </div>
  )
}
