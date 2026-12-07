import { Globe, KeyRound } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useToast, useTripSettingsRefresh } from '../../data'
import {
  adminRepo,
  type AdminTripDetailsPayload,
  type AdminTripPrivateDetails,
  type AdminTripPublicDetails,
} from '../../data/adminRepo'
import { mapRpcError } from '../../lib/errors'
import {
  ADMIN_INPUT_CLASS,
  AdminAccordionRow,
  AdminActionBar,
} from './AdminPrimitives'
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

  const [openSection, setOpenSection] = useState<'public' | 'private' | null>(
    'public',
  )
  const [pub, setPub] = useState<AdminTripPublicDetails>(details.publicDetails)
  const [priv, setPriv] = useState<AdminTripPrivateDetails>(
    details.privateDetails,
  )
  const [savingPub, setSavingPub] = useState(false)
  const [savingPriv, setSavingPriv] = useState(false)
  const [publicError, setPublicError] = useState<string | null>(null)
  const [privateErrors, setPrivateErrors] = useState<string[]>([])

  const handleSavePublic = async (e?: FormEvent) => {
    e?.preventDefault()
    if (savingPub) return
    if (
      !pub.title.trim() ||
      !pub.groom.trim() ||
      !pub.villa_name.trim() ||
      !pub.place.trim() ||
      !pub.meeting_point.trim()
    ) {
      setPublicError('All text fields are required.')
      return
    }
    setPublicError(null)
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
      const msg = mapRpcError(err, 'Unable to save public trip details.').message
      setPublicError(msg)
      showToast(msg, 'error')
    } finally {
      setSavingPub(false)
    }
  }

  const handleSavePrivate = async (e?: FormEvent) => {
    e?.preventDefault()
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
        upi_name: priv.upi_name.trim(),
      }
      await adminRepo.saveTripPrivateDetails(normalized)
      onDetailsChange({
        ...details,
        privateDetails: normalized,
      })
      await refreshSettings()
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
    <div className="space-y-3">
      <div className="hidden md:block">
        <h2 className="text-xl font-semibold text-ivory">Trip Details</h2>
        <p className="text-sm text-muted">
          Public weekend info vs. code-gated stay and UPI details (IST +05:30).
        </p>
      </div>

      {/* Public details */}
      <AdminAccordionRow
        expanded={openSection === 'public'}
        onToggle={() =>
          setOpenSection((prev) => (prev === 'public' ? null : 'public'))
        }
        title="Public Trip Details"
        subtitle={`${pub.villa_name} · ${pub.place}`}
        leading={
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-[#0B1026] text-cyan">
            <Globe size={17} />
          </span>
        }
        rightMeta={
          <span className="hidden rounded-full border border-cyan/35 bg-cyan/10 px-2.5 py-0.5 text-xs font-medium text-cyan sm:inline-flex">
            Everyone
          </span>
        }
      >
        <form
          noValidate
          onSubmit={(e) => void handleSavePublic(e)}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Title</span>
              <input
                type="text"
                value={pub.title}
                onChange={(e) => setPub({ ...pub, title: e.target.value })}
                className={ADMIN_INPUT_CLASS}
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Groom</span>
              <input
                type="text"
                value={pub.groom}
                onChange={(e) => setPub({ ...pub, groom: e.target.value })}
                className={ADMIN_INPUT_CLASS}
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Villa name</span>
              <input
                type="text"
                value={pub.villa_name}
                onChange={(e) => setPub({ ...pub, villa_name: e.target.value })}
                className={ADMIN_INPUT_CLASS}
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Place</span>
              <input
                type="text"
                value={pub.place}
                onChange={(e) => setPub({ ...pub, place: e.target.value })}
                className={ADMIN_INPUT_CLASS}
              />
            </label>

            <label className="block space-y-1 sm:col-span-2">
              <span className="text-xs font-medium text-muted">
                Meeting point
              </span>
              <input
                type="text"
                value={pub.meeting_point}
                onChange={(e) =>
                  setPub({ ...pub, meeting_point: e.target.value })
                }
                className={ADMIN_INPUT_CLASS}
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
                <span className="text-xs font-medium text-muted">{label}</span>
                <input
                  type="datetime-local"
                  value={isoToIstLocalInput(pub[key])}
                  onChange={(e) => updateTimestampField(key, e.target.value)}
                  className={ADMIN_INPUT_CLASS}
                />
              </label>
            ))}
          </div>

          {publicError && (
            <p role="alert" className="text-sm text-coral">
              {publicError}
            </p>
          )}

          <AdminActionBar
            saving={savingPub}
            saveLabel="Save public"
            saveAsSubmit
            onCancel={() => {
              setPub(details.publicDetails)
              setPublicError(null)
              setOpenSection(null)
            }}
          />
        </form>
      </AdminAccordionRow>

      {/* Private details */}
      <AdminAccordionRow
        expanded={openSection === 'private'}
        onToggle={() =>
          setOpenSection((prev) => (prev === 'private' ? null : 'private'))
        }
        title="Private Stay & UPI Details"
        subtitle={priv.upi_id ? `UPI: ${priv.upi_id}` : 'Code-gated address, phones & UPI'}
        leading={
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-[#0B1026] text-gold">
            <KeyRound size={17} />
          </span>
        }
        rightMeta={
          <span className="hidden rounded-full border border-gold/35 bg-gold/10 px-2.5 py-0.5 text-xs font-medium text-gold sm:inline-flex">
            Signed in
          </span>
        }
      >
        <form
          noValidate
          onSubmit={(e) => void handleSavePrivate(e)}
          className="space-y-4"
        >
          {privateErrors.length > 0 && (
            <div
              role="alert"
              className="rounded-xl border border-coral/40 bg-coral/12 px-3.5 py-2.5 text-sm text-coral"
            >
              {privateErrors.map((msg) => (
                <p key={msg}>{msg}</p>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1 sm:col-span-2">
              <span className="text-xs font-medium text-muted">
                Villa Address
              </span>
              <textarea
                rows={2}
                value={priv.address}
                onChange={(e) => setPriv({ ...priv, address: e.target.value })}
                placeholder="Full villa street address & landmark"
                className="w-full rounded-xl border border-white/15 bg-[#0B1026] px-3.5 py-2.5 text-base text-ivory placeholder:text-muted/50 focus:border-cyan focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Maps URL</span>
              <input
                type="url"
                value={priv.maps_url}
                onChange={(e) => setPriv({ ...priv, maps_url: e.target.value })}
                placeholder="https://maps.google.com/..."
                className={ADMIN_INPUT_CLASS}
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Listing URL</span>
              <input
                type="url"
                value={priv.listing_url}
                onChange={(e) =>
                  setPriv({ ...priv, listing_url: e.target.value })
                }
                placeholder="https://airbnb.com/..."
                className={ADMIN_INPUT_CLASS}
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">Host phone</span>
              <input
                type="tel"
                value={priv.host_phone}
                onChange={(e) =>
                  setPriv({ ...priv, host_phone: e.target.value })
                }
                placeholder="+91 98..."
                className={ADMIN_INPUT_CLASS}
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">
                Organiser phone
              </span>
              <input
                type="tel"
                value={priv.organiser_phone}
                onChange={(e) =>
                  setPriv({ ...priv, organiser_phone: e.target.value })
                }
                placeholder="+91 98..."
                className={ADMIN_INPUT_CLASS}
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">UPI ID</span>
              <input
                type="text"
                value={priv.upi_id}
                onChange={(e) => setPriv({ ...priv, upi_id: e.target.value })}
                placeholder="name@upi"
                className={ADMIN_INPUT_CLASS}
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-muted">
                UPI Payee Name
              </span>
              <input
                type="text"
                value={priv.upi_name}
                onChange={(e) => setPriv({ ...priv, upi_name: e.target.value })}
                placeholder="Organiser bank name"
                className={ADMIN_INPUT_CLASS}
              />
            </label>
          </div>

          <AdminActionBar
            saving={savingPriv}
            saveLabel="Save private"
            saveAsSubmit
            onCancel={() => {
              setPriv(details.privateDetails)
              setPrivateErrors([])
              setOpenSection(null)
            }}
          />
        </form>
      </AdminAccordionRow>
    </div>
  )
}
