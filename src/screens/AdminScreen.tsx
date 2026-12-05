import { Lock, LogOut, RefreshCw, ShieldCheck } from 'lucide-react'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { AdminAppearanceTab } from '../components/admin/AdminAppearanceTab'
import { AdminDetailsTab } from '../components/admin/AdminDetailsTab'
import { AdminGuestsTab } from '../components/admin/AdminGuestsTab'
import { AdminLayoutTab } from '../components/admin/AdminLayoutTab'
import { AdminPaymentsTab } from '../components/admin/AdminPaymentsTab'
import { AdminPhotosTab } from '../components/admin/AdminPhotosTab'
import { AdminPollsTab } from '../components/admin/AdminPollsTab'
import { AdminRsvpsTab } from '../components/admin/AdminRsvpsTab'
import { AdminScheduleTab } from '../components/admin/AdminScheduleTab'
import { AdminTextTab } from '../components/admin/AdminTextTab'
import { ConfirmDialog } from '../components/admin/ConfirmDialog'
import { useToast, useTripSettings, type SiteConfig } from '../data'
import {
  adminRepo,
  type AdminCharge,
  type AdminGuest,
  type AdminPhoto,
  type AdminPoll,
  type AdminScheduleItem,
  type AdminTripDetailsPayload,
} from '../data/adminRepo'
import { mapRpcError } from '../lib/errors'
import { DEFAULT_SITE_CONFIG } from '../lib/siteConfig'
import { hasSupabaseEnv } from '../lib/supabase'

type AdminTab =
  | 'guests'
  | 'rsvps'
  | 'payments'
  | 'polls'
  | 'details'
  | 'schedule'
  | 'photos'
  | 'appearance'
  | 'text'
  | 'layout'
type AuthState = 'checking' | 'login' | 'authorized'

type PendingConfirm =
  | { kind: 'guest'; guest: AdminGuest }
  | { kind: 'charge'; charge: AdminCharge }
  | { kind: 'title'; title: string; count: number }
  | { kind: 'poll'; poll: AdminPoll }
  | { kind: 'schedule'; item: AdminScheduleItem }
  | { kind: 'photo'; photo: AdminPhoto }

export default function AdminScreen() {
  const { showToast } = useToast()
  const settings = useTripSettings()

  const [authState, setAuthState] = useState<AuthState>(() =>
    hasSupabaseEnv ? 'checking' : 'login',
  )
  const [adminEmail, setAdminEmail] = useState<string | null>(null)

  const [emailInput, setEmailInput] = useState('')
  const [passwordInput, setPasswordInput] = useState('')
  const [authError, setAuthError] = useState<string | null>(() =>
    hasSupabaseEnv
      ? null
      : 'Supabase environment variables are not configured.',
  )
  const [signingIn, setSigningIn] = useState(false)

  const [activeTab, setActiveTab] = useState<AdminTab>('guests')
  const [loadingData, setLoadingData] = useState(false)
  const [dataError, setDataError] = useState<string | null>(null)
  const [guests, setGuests] = useState<AdminGuest[]>([])
  const [charges, setCharges] = useState<AdminCharge[]>([])
  const [polls, setPolls] = useState<AdminPoll[]>([])
  const [tripDetails, setTripDetails] =
    useState<AdminTripDetailsPayload | null>(null)
  const [scheduleItems, setScheduleItems] = useState<AdminScheduleItem[]>([])
  const [photos, setPhotos] = useState<AdminPhoto[]>([])
  const [siteConfig, setSiteConfig] = useState<SiteConfig>(DEFAULT_SITE_CONFIG)

  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(
    null,
  )
  const [confirmBusy, setConfirmBusy] = useState(false)

  const loadAdminData = useCallback(async () => {
    setLoadingData(true)
    setDataError(null)
    try {
      const [
        guestRows,
        chargeRows,
        pollRows,
        detailsPayload,
        scheduleRows,
        photoRows,
        configPayload,
      ] = await Promise.all([
        adminRepo.listGuestsAdmin(),
        adminRepo.listChargesAdmin(),
        adminRepo.listPollsAdmin(),
        adminRepo.getTripDetailsAdmin(),
        adminRepo.listScheduleAdmin(),
        adminRepo.listPhotosAdmin(),
        adminRepo.getSiteConfigAdmin(),
      ])
      setGuests(guestRows)
      setCharges(chargeRows)
      setPolls(pollRows)
      setTripDetails(detailsPayload)
      setScheduleItems(scheduleRows)
      setPhotos(photoRows)
      setSiteConfig(configPayload)
    } catch (err) {
      const msg = mapRpcError(err, 'Unable to load admin data.').message
      setDataError(msg)
      showToast(msg, 'error')
    } finally {
      setLoadingData(false)
    }
  }, [showToast])

  useEffect(() => {
    if (!hasSupabaseEnv) {
      return
    }
    let active = true
    void adminRepo
      .checkSession()
      .then((res) => {
        if (!active) return
        if (res.isAdmin) {
          setAdminEmail(res.email)
          setAuthState('authorized')
          void loadAdminData()
        } else {
          setAuthState('login')
        }
      })
      .catch(() => {
        if (!active) return
        setAuthState('login')
      })
    return () => {
      active = false
    }
  }, [loadAdminData])

  const handleSignIn = async (e: FormEvent) => {
    e.preventDefault()
    if (!hasSupabaseEnv || signingIn) return
    setSigningIn(true)
    setAuthError(null)
    try {
      const res = await adminRepo.signIn(emailInput, passwordInput)
      setAdminEmail(res.email)
      setPasswordInput('')
      setAuthState('authorized')
      showToast('Signed in as admin.', 'success')
      await loadAdminData()
    } catch (err) {
      const msg =
        err instanceof Error && err.message === 'Not authorized'
          ? 'Not authorized'
          : mapRpcError(err, 'Sign-in failed.').message
      setAuthError(msg)
    } finally {
      setSigningIn(false)
    }
  }

  const handleSignOut = async () => {
    await adminRepo.signOut()
    setAdminEmail(null)
    setGuests([])
    setCharges([])
    setPolls([])
    setTripDetails(null)
    setScheduleItems([])
    setPhotos([])
    setSiteConfig(DEFAULT_SITE_CONFIG)
    setAuthState('login')
    showToast('Signed out.', 'info')
  }

  const handleConfirmDelete = async () => {
    if (!pendingConfirm || confirmBusy) return
    setConfirmBusy(true)
    try {
      if (pendingConfirm.kind === 'guest') {
        const target = pendingConfirm.guest
        await adminRepo.deleteGuest(target.id)
        setGuests((prev) => prev.filter((g) => g.id !== target.id))
        setCharges((prev) => prev.filter((c) => c.guestId !== target.id))
        setPhotos((prev) => prev.filter((p) => p.guestId !== target.id))
        showToast(`Deleted ${target.name}.`, 'success')
      } else if (pendingConfirm.kind === 'charge') {
        const target = pendingConfirm.charge
        await adminRepo.deleteCharge(target.id)
        setCharges((prev) => prev.filter((c) => c.id !== target.id))
        showToast(`Deleted "${target.title}" for ${target.guestName}.`, 'success')
      } else if (pendingConfirm.kind === 'title') {
        const targetTitle = pendingConfirm.title
        await adminRepo.deleteChargesByTitle(targetTitle)
        setCharges((prev) => prev.filter((c) => c.title !== targetTitle))
        showToast(`Deleted all "${targetTitle}" charges.`, 'success')
      } else if (pendingConfirm.kind === 'poll') {
        const target = pendingConfirm.poll
        await adminRepo.deletePoll(target.id)
        setPolls((prev) => prev.filter((p) => p.id !== target.id))
        showToast('Deleted poll.', 'success')
      } else if (pendingConfirm.kind === 'schedule') {
        const target = pendingConfirm.item
        await adminRepo.deleteScheduleItem(target.id)
        setScheduleItems((prev) => prev.filter((s) => s.id !== target.id))
        showToast(`Deleted "${target.title}".`, 'success')
      } else {
        const target = pendingConfirm.photo
        await adminRepo.deletePhotoAdmin(target)
        setPhotos((prev) => prev.filter((p) => p.id !== target.id))
        showToast('Deleted photo and storage files.', 'success')
      }
      setPendingConfirm(null)
    } catch (err) {
      showToast(mapRpcError(err, 'Delete failed.').message, 'error')
    } finally {
      setConfirmBusy(false)
    }
  }

  if (authState === 'checking') {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center px-4">
        <div className="glass-card w-full max-w-sm p-6 text-center text-sm text-muted">
          Verifying admin session...
        </div>
      </div>
    )
  }

  if (authState === 'login') {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center px-4 py-10">
        <form
          onSubmit={(e) => void handleSignIn(e)}
          className="glass-card w-full max-w-sm space-y-4 p-6"
        >
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-full border border-gold/40 bg-bg2 text-gold">
              <Lock size={17} />
            </span>
            <div>
              <p className="caps-label text-gold/90">Organiser Access</p>
              <h1 className="font-display text-2xl font-semibold text-ivory">
                Admin Sign In
              </h1>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-muted">
            Sign in with your Supabase admin email and password.
          </p>

          <label className="block space-y-1">
            <span className="caps-label text-muted">Email</span>
            <input
              type="email"
              required
              autoComplete="email"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder="organiser@example.com"
              className="min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg/75 px-3 text-base text-ivory placeholder:text-muted/50 focus:border-cyan focus:outline-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="caps-label text-muted">Password</span>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              placeholder="••••••••"
              className="min-h-[44px] w-full rounded-xl border border-gold/30 bg-bg/75 px-3 text-base text-ivory placeholder:text-muted/50 focus:border-cyan focus:outline-none"
            />
          </label>

          {authError && (
            <p
              role="alert"
              className="rounded-xl border border-coral/45 bg-coral/12 px-3 py-2 text-xs text-coral"
            >
              {authError}
            </p>
          )}

          <button
            type="submit"
            disabled={signingIn || !hasSupabaseEnv}
            className="min-h-[46px] w-full rounded-xl border border-cyan/55 bg-cyan/18 px-4 text-sm font-semibold text-ivory hover:bg-cyan/26 disabled:opacity-50"
          >
            {signingIn ? 'Checking access...' : 'Sign in'}
          </button>
        </form>
      </div>
    )
  }

  const confirmDialogCopy = (() => {
    if (!pendingConfirm) {
      return { title: '', description: '' }
    }
    if (pendingConfirm.kind === 'guest') {
      return {
        title: `Delete ${pendingConfirm.guest.name}?`,
        description:
          'This removes the guest, their invite code, and any charges, votes, or photos tied to them.',
      }
    }
    if (pendingConfirm.kind === 'charge') {
      return {
        title: `Delete "${pendingConfirm.charge.title}"?`,
        description: `Remove this charge for ${pendingConfirm.charge.guestName}.`,
      }
    }
    if (pendingConfirm.kind === 'title') {
      return {
        title: `Delete all "${pendingConfirm.title}"?`,
        description: `This removes all ${pendingConfirm.count} charges titled "${pendingConfirm.title}".`,
      }
    }
    if (pendingConfirm.kind === 'poll') {
      return {
        title: 'Delete this poll?',
        description: `Removes "${pendingConfirm.poll.question}" along with its options and votes.`,
      }
    }
    if (pendingConfirm.kind === 'schedule') {
      return {
        title: `Delete "${pendingConfirm.item.title}"?`,
        description: `Removes this Day ${pendingConfirm.item.day} schedule item.`,
      }
    }
    return {
      title: 'Delete photo?',
      description: `Permanently removes this photo by ${pendingConfirm.photo.uploaderName} from the wall and storage.`,
    }
  })()

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-[max(18px,env(safe-area-inset-top))] pb-16">
      <header className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="caps-label flex items-center gap-1.5 text-gold/90">
            <ShieldCheck size={13} className="text-teal" />
            <span>{settings.title}</span>
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-ivory">
            Admin Console
          </h1>
          {adminEmail && (
            <p className="mt-0.5 text-xs text-muted">Signed in as {adminEmail}</p>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={loadingData}
            onClick={() => void loadAdminData()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-gold/30 bg-white/5 px-3.5 text-xs font-medium text-ivory hover:bg-white/10 disabled:opacity-50"
          >
            <RefreshCw
              size={14}
              className={loadingData ? 'animate-spin text-cyan' : 'text-cyan'}
            />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-gold/30 bg-white/5 px-3.5 text-xs font-medium text-muted hover:text-ivory"
          >
            <LogOut size={14} />
            <span>Sign out</span>
          </button>
        </div>
      </header>

      {/* Segmented navigation */}
      <nav
        aria-label="Admin sections"
        className="mb-5 flex w-full flex-wrap gap-1 rounded-2xl border border-gold/30 bg-bg2/80 p-1 lg:inline-flex lg:w-auto"
      >
        {(
          [
            { id: 'guests', label: 'Guests' },
            { id: 'rsvps', label: 'RSVPs' },
            { id: 'payments', label: 'Payments' },
            { id: 'polls', label: 'Polls' },
            { id: 'details', label: 'Details' },
            { id: 'schedule', label: 'Schedule' },
            { id: 'photos', label: 'Photos' },
            { id: 'appearance', label: 'Appearance' },
            { id: 'text', label: 'Text' },
            { id: 'layout', label: 'Layout' },
          ] as const
        ).map(({ id, label }) => {
          const active = activeTab === id
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              aria-current={active ? 'page' : undefined}
              className={`min-h-[44px] flex-1 rounded-xl px-3.5 text-xs font-medium whitespace-nowrap transition-colors lg:flex-initial lg:px-4 ${
                active
                  ? 'border border-cyan/45 bg-cyan/16 text-ivory'
                  : 'text-muted hover:text-ivory'
              }`}
            >
              {label}
            </button>
          )
        })}
      </nav>

      {loadingData && guests.length === 0 && !tripDetails ? (
        <div className="space-y-3" aria-label="Loading admin data">
          <div className="shimmer-skeleton h-24 rounded-3xl border border-gold/20" />
          <div className="shimmer-skeleton h-48 rounded-3xl border border-gold/20" />
        </div>
      ) : dataError && guests.length === 0 && !tripDetails ? (
        <div className="glass-card space-y-3 p-6 text-center">
          <p className="text-sm text-coral">{dataError}</p>
          <button
            type="button"
            onClick={() => void loadAdminData()}
            className="min-h-[44px] rounded-xl border border-cyan/45 bg-cyan/15 px-4 text-xs font-medium text-ivory"
          >
            Retry
          </button>
        </div>
      ) : (
        <>
          {activeTab === 'guests' && (
            <AdminGuestsTab
              guests={guests}
              villaName={settings.villaName}
              place={settings.place}
              onGuestsChange={setGuests}
              onRequestDeleteGuest={(guest) =>
                setPendingConfirm({ kind: 'guest', guest })
              }
            />
          )}

          {activeTab === 'rsvps' && (
            <AdminRsvpsTab
              guests={guests}
              rsvpDeadlineIso={settings.rsvpDeadlineIso}
              onGuestsChange={setGuests}
            />
          )}

          {activeTab === 'payments' && (
            <AdminPaymentsTab
              guests={guests}
              charges={charges}
              onChargesChange={setCharges}
              onRequestDeleteCharge={(charge) =>
                setPendingConfirm({ kind: 'charge', charge })
              }
              onRequestDeleteTitle={(title, count) =>
                setPendingConfirm({ kind: 'title', title, count })
              }
            />
          )}

          {activeTab === 'polls' && (
            <AdminPollsTab
              polls={polls}
              onPollsChange={setPolls}
              onRequestDeletePoll={(poll) =>
                setPendingConfirm({ kind: 'poll', poll })
              }
            />
          )}

          {activeTab === 'details' && tripDetails && (
            <AdminDetailsTab
              details={tripDetails}
              onDetailsChange={setTripDetails}
            />
          )}

          {activeTab === 'schedule' && (
            <AdminScheduleTab
              items={scheduleItems}
              onItemsChange={setScheduleItems}
              onRequestDeleteItem={(item) =>
                setPendingConfirm({ kind: 'schedule', item })
              }
            />
          )}

          {activeTab === 'photos' && (
            <AdminPhotosTab
              photos={photos}
              onRequestDeletePhoto={(photo) =>
                setPendingConfirm({ kind: 'photo', photo })
              }
            />
          )}

          {activeTab === 'appearance' && (
            <AdminAppearanceTab
              appearance={siteConfig.appearance}
              onAppearanceChange={(next) =>
                setSiteConfig((prev) => ({ ...prev, appearance: next }))
              }
            />
          )}

          {activeTab === 'text' && (
            <AdminTextTab
              texts={siteConfig.texts}
              onTextsChange={(next) =>
                setSiteConfig((prev) => ({ ...prev, texts: next }))
              }
            />
          )}

          {activeTab === 'layout' && (
            <AdminLayoutTab
              layout={siteConfig.layout}
              onLayoutChange={(next) =>
                setSiteConfig((prev) => ({ ...prev, layout: next }))
              }
            />
          )}
        </>
      )}

      <ConfirmDialog
        open={pendingConfirm !== null}
        title={confirmDialogCopy.title}
        description={confirmDialogCopy.description}
        busy={confirmBusy}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => {
          if (!confirmBusy) setPendingConfirm(null)
        }}
      />
    </div>
  )
}
