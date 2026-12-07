import {
  ArrowLeft,
  BarChart3,
  CalendarDays,
  ChevronRight,
  FileText,
  Globe,
  Image,
  Images,
  LayoutGrid,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { AdminAppearanceTab } from '../components/admin/AdminAppearanceTab'
import { AdminDetailsTab } from '../components/admin/AdminDetailsTab'
import { AdminGuestsTab } from '../components/admin/AdminGuestsTab'
import { AdminLayoutTab } from '../components/admin/AdminLayoutTab'
import { AdminPaymentsTab } from '../components/admin/AdminPaymentsTab'
import { AdminPhotosTab } from '../components/admin/AdminPhotosTab'
import { AdminPollsTab } from '../components/admin/AdminPollsTab'
import {
  ADMIN_CARD_CLASS,
  ADMIN_INPUT_CLASS,
  ADMIN_PRIMARY_BTN_CLASS,
  ADMIN_SECONDARY_BTN_CLASS,
} from '../components/admin/AdminPrimitives'
import { AdminScheduleTab } from '../components/admin/AdminScheduleTab'
import { AdminTextTab } from '../components/admin/AdminTextTab'
import { ConfirmDialog } from '../components/admin/ConfirmDialog'
import { formatInr } from '../components/admin/adminUtils'
import { useSession, useToast, useTripSettings, type SiteConfig } from '../data'
import {
  adminRepo,
  type AdminCharge,
  type AdminChargeBalance,
  type AdminGuest,
  type AdminPayment,
  type AdminPhoto,
  type AdminPoll,
  type AdminScheduleItem,
  type AdminTripDetailsPayload,
} from '../data/adminRepo'
import { mapRpcError } from '../lib/errors'
import { DEFAULT_SITE_CONFIG } from '../lib/siteConfig'
import { hasSupabaseEnv } from '../lib/supabase'

type AdminSectionId =
  | 'guests'
  | 'payments'
  | 'schedule'
  | 'polls'
  | 'details'
  | 'appearance'
  | 'layout'
  | 'text'
  | 'photos'

type AuthState = 'checking' | 'login' | 'authorized'

type PendingConfirm =
  | { kind: 'guest'; guest: AdminGuest }
  | { kind: 'charge'; charge: AdminCharge }
  | { kind: 'title'; title: string; count: number }
  | { kind: 'poll'; poll: AdminPoll }
  | { kind: 'schedule'; item: AdminScheduleItem }
  | { kind: 'photo'; photo: AdminPhoto }

interface SectionMeta {
  id: AdminSectionId
  group: 'People' | 'Money' | 'Plan' | 'Look' | 'Media'
  label: string
  tileLabel: string
  summary: string
  icon: typeof Users
}

const GROUP_ORDER: Array<SectionMeta['group']> = [
  'People',
  'Money',
  'Plan',
  'Look',
  'Media',
]

export default function AdminScreen() {
  const { showToast } = useToast()
  const { claimRememberedGuest, refreshAdminStatus, lastGuestRoute } =
    useSession()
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

  const [activeSection, setActiveSection] = useState<AdminSectionId>('guests')
  const [mobileView, setMobileView] = useState<'home' | AdminSectionId>('home')
  const [loadingData, setLoadingData] = useState(false)
  const [dataError, setDataError] = useState<string | null>(null)
  const [guests, setGuests] = useState<AdminGuest[]>([])
  const [charges, setCharges] = useState<AdminCharge[]>([])
  const [chargeBalances, setChargeBalances] = useState<AdminChargeBalance[]>([])
  const [payments, setPayments] = useState<AdminPayment[]>([])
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
        paymentRows,
        pollRows,
        detailsPayload,
        scheduleRows,
        photoRows,
        configPayload,
      ] = await Promise.all([
        adminRepo.listGuestsAdmin(),
        adminRepo.listChargesAdmin(),
        adminRepo.listPaymentsAdmin(),
        adminRepo.listPollsAdmin(),
        adminRepo.getTripDetailsAdmin(),
        adminRepo.listScheduleAdmin(),
        adminRepo.listPhotosAdmin(),
        adminRepo.getSiteConfigAdmin(),
      ])
      const guestNamesById = new Map(guestRows.map((g) => [g.id, g.name]))
      const balanceRows = await adminRepo.listChargeBalancesAdmin(guestNamesById)
      setGuests(guestRows)
      setCharges(chargeRows)
      setChargeBalances(balanceRows)
      setPayments(paymentRows)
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
    if (!hasSupabaseEnv) return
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
      showToast('Signed in as organiser.', 'success')
      void claimRememberedGuest()
      void refreshAdminStatus()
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
    setChargeBalances([])
    setPayments([])
    setPolls([])
    setTripDetails(null)
    setScheduleItems([])
    setPhotos([])
    setSiteConfig(DEFAULT_SITE_CONFIG)
    setAuthState('login')
    void refreshAdminStatus()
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
        setChargeBalances((prev) => prev.filter((c) => c.guestId !== target.id))
        setPayments((prev) => prev.filter((p) => p.guestId !== target.id))
        setPhotos((prev) => prev.filter((p) => p.guestId !== target.id))
        showToast(`Deleted ${target.name}.`, 'success')
      } else if (pendingConfirm.kind === 'charge') {
        const target = pendingConfirm.charge
        await adminRepo.deleteCharge(target.id)
        setCharges((prev) => prev.filter((c) => c.id !== target.id))
        setChargeBalances((prev) => prev.filter((c) => c.id !== target.id))
        setPayments((prev) =>
          prev.map((p) =>
            p.chargeId === target.id
              ? { ...p, chargeId: null, chargeTitle: null }
              : p,
          ),
        )
        showToast(`Deleted "${target.title}" for ${target.guestName}.`, 'success')
      } else if (pendingConfirm.kind === 'title') {
        const targetTitle = pendingConfirm.title
        const deletedIds = new Set(
          charges.filter((c) => c.title === targetTitle).map((c) => c.id),
        )
        await adminRepo.deleteChargesByTitle(targetTitle)
        setCharges((prev) => prev.filter((c) => c.title !== targetTitle))
        setChargeBalances((prev) => prev.filter((c) => c.title !== targetTitle))
        setPayments((prev) =>
          prev.map((p) =>
            p.chargeId && deletedIds.has(p.chargeId)
              ? { ...p, chargeId: null, chargeTitle: null }
              : p,
          ),
        )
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

  const refreshPaymentsState = useCallback(async () => {
    const guestNamesById = new Map(guests.map((g) => [g.id, g.name]))
    const [chargeRows, balanceRows, paymentRows] = await Promise.all([
      adminRepo.listChargesAdmin(),
      adminRepo.listChargeBalancesAdmin(guestNamesById),
      adminRepo.listPaymentsAdmin(),
    ])
    setCharges(chargeRows)
    setChargeBalances(balanceRows)
    setPayments(paymentRows)
  }, [guests])

  const sections = useMemo<SectionMeta[]>(() => {
    const inCount = guests.filter((g) => g.rsvp === 'in').length
    const expected = charges.reduce((sum, c) => sum + c.amount, 0)
    const confirmed = payments
      .filter((p) => p.status === 'confirmed')
      .reduce((sum, p) => sum + p.amount, 0)
    const awaiting = payments
      .filter((p) => p.status === 'submitted')
      .reduce((sum, p) => sum + p.amount, 0)
    const outstanding = Math.max(0, Math.round((expected - confirmed - awaiting) * 100) / 100)
    const visibleTiles = siteConfig.layout.homeTiles.filter(
      (t) => t.visible,
    ).length
    const overrideCount = Object.values(siteConfig.texts).filter(
      (v) => typeof v === 'string' && v.trim().length > 0,
    ).length

    return [
      {
        id: 'guests',
        group: 'People',
        label: 'Guests & RSVPs',
        tileLabel: 'Guests & RSVPs',
        summary: `${guests.length} total · ${inCount} in`,
        icon: Users,
      },
      {
        id: 'payments',
        group: 'Money',
        label: 'Payments',
        tileLabel: 'Payments',
        summary:
          outstanding > 0 ? `${formatInr(outstanding)} due` : 'All settled',
        icon: Wallet,
      },
      {
        id: 'schedule',
        group: 'Plan',
        label: 'Schedule',
        tileLabel: 'Schedule',
        summary: `${scheduleItems.length} events`,
        icon: CalendarDays,
      },
      {
        id: 'polls',
        group: 'Plan',
        label: 'Polls',
        tileLabel: 'Polls',
        summary: `${polls.length} ${polls.length === 1 ? 'poll' : 'polls'}`,
        icon: BarChart3,
      },
      {
        id: 'details',
        group: 'Plan',
        label: 'Trip details',
        tileLabel: 'Trip details',
        summary: settings.villaName || 'Dates & UPI',
        icon: Globe,
      },
      {
        id: 'appearance',
        group: 'Look',
        label: 'Poster & covers',
        tileLabel: 'Poster & covers',
        summary: `Poster: ${siteConfig.appearance.poster.mode}`,
        icon: Image,
      },
      {
        id: 'layout',
        group: 'Look',
        label: 'Home layout',
        tileLabel: 'Home layout',
        summary: `${visibleTiles} tiles shown`,
        icon: LayoutGrid,
      },
      {
        id: 'text',
        group: 'Look',
        label: 'Texts',
        tileLabel: 'Texts',
        summary: `${overrideCount} overrides`,
        icon: FileText,
      },
      {
        id: 'photos',
        group: 'Media',
        label: 'Photos',
        tileLabel: 'Photos',
        summary: `${photos.length} uploaded`,
        icon: Images,
      },
    ]
  }, [
    guests,
    charges,
    payments,
    scheduleItems.length,
    polls.length,
    settings.villaName,
    siteConfig,
    photos.length,
  ])

  const openSection = (id: AdminSectionId) => {
    setActiveSection(id)
    setMobileView(id)
  }

  if (authState === 'checking') {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#0B1026] px-4">
        <div className={`${ADMIN_CARD_CLASS} w-full max-w-sm p-6 text-center text-sm text-muted`}>
          Verifying organiser session...
        </div>
      </div>
    )
  }

  if (authState === 'login') {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#0B1026] px-4 py-10">
        <form
          onSubmit={(e) => void handleSignIn(e)}
          className={`${ADMIN_CARD_CLASS} w-full max-w-sm space-y-4 p-6`}
        >
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-[#0B1026] text-cyan">
              <Lock size={18} />
            </span>
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-cyan">
                Organiser Portal
              </p>
              <h1 className="text-xl font-semibold text-ivory">
                Organiser sign-in
              </h1>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-muted">
            Sign in with your Supabase organiser email and password.
          </p>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted">Email</span>
            <input
              type="email"
              required
              autoComplete="email"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder="organiser@example.com"
              className={ADMIN_INPUT_CLASS}
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-muted">Password</span>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              placeholder="••••••••"
              className={ADMIN_INPUT_CLASS}
            />
          </label>

          {authError && (
            <p
              role="alert"
              className="rounded-xl border border-coral/40 bg-coral/12 px-3 py-2 text-sm text-coral"
            >
              {authError}
            </p>
          )}

          <button
            type="submit"
            disabled={signingIn || !hasSupabaseEnv}
            className={`${ADMIN_PRIMARY_BTN_CLASS} w-full`}
          >
            {signingIn ? 'Checking access...' : 'Sign in'}
          </button>

          <div className="border-t border-white/10 pt-3 text-center">
            <Link
              to={lastGuestRoute}
              className="inline-flex min-h-[44px] items-center gap-1.5 px-3 text-sm font-medium text-muted hover:text-ivory"
            >
              <ArrowLeft size={15} />
              <span>Back to app</span>
            </Link>
          </div>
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

  const activeMeta =
    sections.find((s) => s.id === activeSection) ?? sections[0]

  const renderSectionBody = () => {
    if (loadingData && guests.length === 0 && !tripDetails) {
      return (
        <div className="space-y-3" aria-label="Loading admin data">
          <div className="shimmer-skeleton h-20 rounded-2xl border border-white/10" />
          <div className="shimmer-skeleton h-40 rounded-2xl border border-white/10" />
        </div>
      )
    }
    if (dataError && guests.length === 0 && !tripDetails) {
      return (
        <div className={`${ADMIN_CARD_CLASS} space-y-3 p-6 text-center`}>
          <p className="text-sm text-coral">{dataError}</p>
          <button
            type="button"
            onClick={() => void loadAdminData()}
            className={ADMIN_PRIMARY_BTN_CLASS}
          >
            Retry
          </button>
        </div>
      )
    }

    switch (activeSection) {
      case 'guests':
        return (
          <AdminGuestsTab
            guests={guests}
            rsvpDeadlineIso={settings.rsvpDeadlineIso}
            villaName={settings.villaName}
            place={settings.place}
            onGuestsChange={setGuests}
            onRequestDeleteGuest={(guest) =>
              setPendingConfirm({ kind: 'guest', guest })
            }
          />
        )
      case 'payments':
        return (
          <AdminPaymentsTab
            guests={guests}
            charges={charges}
            chargeBalances={chargeBalances}
            payments={payments}
            onRefreshPayments={refreshPaymentsState}
            onRequestDeleteCharge={(charge) =>
              setPendingConfirm({ kind: 'charge', charge })
            }
            onRequestDeleteTitle={(title, count) =>
              setPendingConfirm({ kind: 'title', title, count })
            }
          />
        )
      case 'schedule':
        return (
          <AdminScheduleTab
            items={scheduleItems}
            onItemsChange={setScheduleItems}
            onRequestDeleteItem={(item) =>
              setPendingConfirm({ kind: 'schedule', item })
            }
          />
        )
      case 'polls':
        return (
          <AdminPollsTab
            polls={polls}
            onPollsChange={setPolls}
            onRequestDeletePoll={(poll) =>
              setPendingConfirm({ kind: 'poll', poll })
            }
          />
        )
      case 'details':
        return tripDetails ? (
          <AdminDetailsTab
            details={tripDetails}
            onDetailsChange={setTripDetails}
          />
        ) : null
      case 'appearance':
        return (
          <AdminAppearanceTab
            appearance={siteConfig.appearance}
            onAppearanceChange={(next) =>
              setSiteConfig((prev) => ({ ...prev, appearance: next }))
            }
          />
        )
      case 'layout':
        return (
          <AdminLayoutTab
            layout={siteConfig.layout}
            onLayoutChange={(next) =>
              setSiteConfig((prev) => ({ ...prev, layout: next }))
            }
          />
        )
      case 'text':
        return (
          <AdminTextTab
            texts={siteConfig.texts}
            onTextsChange={(next) =>
              setSiteConfig((prev) => ({ ...prev, texts: next }))
            }
          />
        )
      case 'photos':
        return (
          <AdminPhotosTab
            photos={photos}
            onRequestDeletePhoto={(photo) =>
              setPendingConfirm({ kind: 'photo', photo })
            }
          />
        )
    }
  }

  return (
    <div className="min-h-[100dvh] bg-[#0B1026] text-ivory">
      {/* MOBILE HEADER / SECTION HOME (< 768px) */}
      <div className="md:hidden">
        {mobileView === 'home' ? (
          <div className="mx-auto w-full max-w-md space-y-5 px-4 pt-[max(16px,env(safe-area-inset-top))] pb-12">
            <header className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <Link
                  to={lastGuestRoute}
                  className={ADMIN_SECONDARY_BTN_CLASS}
                >
                  <ArrowLeft size={15} className="text-cyan" />
                  <span>Back to app</span>
                </Link>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={loadingData}
                    onClick={() => void loadAdminData()}
                    aria-label="Refresh admin data"
                    className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/[0.04] text-cyan hover:bg-white/[0.08] disabled:opacity-45"
                  >
                    <RefreshCw
                      size={16}
                      className={loadingData ? 'animate-spin' : ''}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    aria-label="Sign out"
                    className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/[0.04] text-muted hover:text-ivory"
                  >
                    <LogOut size={16} />
                  </button>
                </div>
              </div>

              <div>
                <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-cyan">
                  <ShieldCheck size={14} />
                  <span>{settings.title}</span>
                </p>
                <h1 className="mt-0.5 text-2xl font-semibold text-ivory">
                  Organiser Portal
                </h1>
                {adminEmail && (
                  <p className="mt-0.5 truncate text-sm text-muted">
                    {adminEmail}
                  </p>
                )}
              </div>
            </header>

            <div className="space-y-5">
              {GROUP_ORDER.map((group) => {
                const groupItems = sections.filter((s) => s.group === group)
                return (
                  <section key={group} className="space-y-2.5">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
                      {group}
                    </h2>
                    <div className="grid grid-cols-2 gap-2.5">
                      {groupItems.map((sec) => {
                        const Icon = sec.icon
                        return (
                          <button
                            key={sec.id}
                            type="button"
                            onClick={() => openSection(sec.id)}
                            className={`${ADMIN_CARD_CLASS} flex min-h-[96px] flex-col justify-between p-3.5 text-left transition-colors active:bg-white/[0.06]`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-[#0B1026] text-cyan">
                                <Icon size={17} />
                              </span>
                              <ChevronRight
                                size={15}
                                className="text-muted/70"
                              />
                            </div>
                            <div className="mt-2.5 min-w-0">
                              <p className="truncate text-sm font-semibold text-ivory">
                                {sec.tileLabel}
                              </p>
                              <p className="mt-0.5 truncate text-xs text-muted">
                                {sec.summary}
                              </p>
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  </section>
                )
              })}
            </div>
          </div>
        ) : (
          <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0B1026]/95 px-4 pt-[max(12px,env(safe-area-inset-top))] pb-3 backdrop-blur-xs">
            <div className="mx-auto flex max-w-md items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setMobileView('home')}
                  aria-label="Back to admin sections"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/[0.04] text-ivory hover:bg-white/[0.08]"
                >
                  <ArrowLeft size={18} />
                </button>
                <h1 className="truncate text-lg font-semibold text-ivory">
                  {activeMeta.label}
                </h1>
              </div>

              <Link
                to={lastGuestRoute}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl border border-white/15 bg-white/[0.04] px-3 text-xs font-medium text-ivory hover:bg-white/[0.08]"
              >
                <span>Back to app</span>
              </Link>
            </div>
          </header>
        )}
      </div>

      {/* SHARED WORKSPACE (Mobile active section OR Desktop sidebar + content) */}
      <div className="mx-auto max-w-7xl md:grid md:grid-cols-[248px_minmax(0,1fr)] md:gap-6 md:px-6 md:py-6">
        <aside className="sticky top-6 hidden h-[calc(100dvh-3rem)] flex-col justify-between rounded-2xl border border-white/10 bg-[#11162B] p-4 md:flex">
          <div className="space-y-5 overflow-y-auto pr-1">
            <div className="space-y-3">
              <Link
                to={lastGuestRoute}
                className={`${ADMIN_SECONDARY_BTN_CLASS} w-full justify-start`}
              >
                <ArrowLeft size={15} className="text-cyan" />
                <span>Back to app</span>
              </Link>

              <div>
                <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-cyan">
                  <ShieldCheck size={13} />
                  <span>{settings.title}</span>
                </p>
                <h1 className="mt-1 text-lg font-semibold text-ivory">
                  Organiser Portal
                </h1>
              </div>
            </div>

            <nav aria-label="Admin sections" className="space-y-4">
              {GROUP_ORDER.map((group) => {
                const groupItems = sections.filter((s) => s.group === group)
                return (
                  <div key={group} className="space-y-1">
                    <p className="px-2 text-xs font-semibold uppercase tracking-wider text-muted/80">
                      {group}
                    </p>
                    {groupItems.map((sec) => {
                      const Icon = sec.icon
                      const active = activeSection === sec.id
                      return (
                        <button
                          key={sec.id}
                          type="button"
                          onClick={() => openSection(sec.id)}
                          aria-current={active ? 'page' : undefined}
                          className={`flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm font-medium transition-colors ${
                            active
                              ? 'bg-cyan/15 text-cyan'
                              : 'text-muted hover:bg-white/[0.04] hover:text-ivory'
                          }`}
                        >
                          <Icon size={16} className="shrink-0" />
                          <span className="truncate">{sec.label}</span>
                        </button>
                      )
                    })}
                  </div>
                )
              })}
            </nav>
          </div>

          <div className="space-y-2 border-t border-white/10 pt-3">
            {adminEmail && (
              <p className="truncate px-1 text-xs text-muted">{adminEmail}</p>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={loadingData}
                onClick={() => void loadAdminData()}
                className={ADMIN_SECONDARY_BTN_CLASS}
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
                className={ADMIN_SECONDARY_BTN_CLASS}
              >
                <LogOut size={14} />
                <span>Sign out</span>
              </button>
            </div>
          </div>
        </aside>

        <main
          className={
            mobileView === 'home'
              ? 'hidden min-w-0 pb-10 md:block'
              : 'mx-auto w-full max-w-md min-w-0 px-4 pt-4 pb-10 md:mx-0 md:max-w-none md:px-0 md:pt-0'
          }
        >
          {renderSectionBody()}
        </main>
      </div>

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
