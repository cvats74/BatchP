import { AnimatePresence, motion, type PanInfo } from 'framer-motion'
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Maximize2,
  Minimize2,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { EmptyMomentsCard } from '../components/EmptyMomentsCard'
import { ProfileButton } from '../components/ProfileMenu'
import { UploadSheet } from '../components/UploadSheet'
import {
  tripRepo,
  useSession,
  useToast,
  type Guest,
  type Photo,
} from '../data'
import { notifyRepoError } from '../lib/errors'
import { downloadImageAsJpeg } from '../lib/image'
import { usePerfBudget } from '../lib/perf'
import { useText } from '../lib/texts'
import { usePollingRefresh } from '../lib/usePollingRefresh'

const SPRING_MOTION = {
  type: 'spring' as const,
  stiffness: 260,
  damping: 28,
}

function formatPhotoTime(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(ms / 60000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins}m ago`
  return new Date(iso).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  })
}

function MomentFullscreenViewer({
  photos,
  guests,
  activeIndex,
  activeGuestId,
  isLoggedIn,
  onChangeIndex,
  onDeletePhoto,
  onClose,
}: {
  photos: Photo[]
  guests: Guest[]
  activeIndex: number | null
  activeGuestId: string | null
  isLoggedIn: boolean
  onChangeIndex: (index: number) => void
  onDeletePhoto: (photoId: string) => void
  onClose: () => void
}) {
  const { isConstrained } = usePerfBudget()
  const { showToast } = useToast()
  const [zoomedIndex, setZoomedIndex] = useState<number | null>(null)
  const [downloading, setDownloading] = useState(false)

  const current = activeIndex !== null ? photos[activeIndex] : null
  const zoomed = activeIndex !== null && zoomedIndex === activeIndex

  const toggleZoom = () => {
    if (activeIndex === null) return
    setZoomedIndex((prev) => (prev === activeIndex ? null : activeIndex))
  }

  const handleDownload = async () => {
    if (!current || activeIndex === null || downloading) {
      return
    }
    setDownloading(true)
    try {
      const filename = `monty-weekend-${activeIndex + 1}.jpg`
      const outcome = await downloadImageAsJpeg(current.url, filename)
      if (outcome === 'downloaded') {
        showToast(`Saved ${filename}`, 'success')
      }
    } catch {
      showToast('Could not download photo. Please try again.', 'error')
    } finally {
      setDownloading(false)
    }
  }

  const handleDragEnd = (
    _e: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo,
  ) => {
    if (zoomed || activeIndex === null) return

    if (info.offset.y > 85 || info.velocity.y > 300) {
      onClose()
      return
    }
    if (info.offset.x < -55 && activeIndex < photos.length - 1) {
      onChangeIndex(activeIndex + 1)
    } else if (info.offset.x > 55 && activeIndex > 0) {
      onChangeIndex(activeIndex - 1)
    }
  }

  const uploaderName = useMemo(() => {
    if (!current) return ''
    if (current.uploaderName) return current.uploaderName
    const g = guests.find((item) => item.id === current.guestId)
    return g?.name ?? 'Crew member'
  }, [current, guests])

  const canDelete =
    Boolean(current) && isLoggedIn && activeGuestId === current?.guestId

  return (
    <AnimatePresence>
      {current && activeIndex !== null && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={current.caption || 'Crew photo'}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          className="fixed inset-0 z-50 flex flex-col justify-between bg-bg/96 px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[max(24px,env(safe-area-inset-bottom))]"
        >
          <div className="relative z-20 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="caps-label truncate text-gold/90">
                {uploaderName}
              </p>
              <p className="text-xs text-muted">
                {activeIndex + 1} of {photos.length} ·{' '}
                {formatPhotoTime(current.createdAt)}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                disabled={downloading}
                onClick={() => void handleDownload()}
                aria-label="Download photo"
                className="flex h-11 w-11 items-center justify-center rounded-full border border-gold/35 bg-white/8 text-ivory disabled:opacity-50"
              >
                {downloading ? (
                  <Loader2 size={17} className="animate-spin text-cyan" />
                ) : (
                  <Download size={17} />
                )}
              </button>

              {canDelete && (
                <button
                  type="button"
                  onClick={() => onDeletePhoto(current.id)}
                  aria-label="Delete photo"
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-coral/50 bg-coral/15 text-coral"
                >
                  <Trash2 size={17} />
                </button>
              )}

              <button
                type="button"
                onClick={toggleZoom}
                aria-label={zoomed ? 'Reset zoom' : 'Zoom moment'}
                className="flex h-11 w-11 items-center justify-center rounded-full border border-gold/35 bg-white/8 text-ivory"
              >
                {zoomed ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
              </button>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close moment viewer"
                className="flex h-11 w-11 items-center justify-center rounded-full border border-gold/35 bg-white/8 text-ivory"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          <div className="relative my-auto flex items-center justify-center overflow-hidden py-4">
            <motion.div
              key={current.id}
              layoutId={
                !isConstrained ? `moment-card-${current.id}` : undefined
              }
              drag={isConstrained ? false : true}
              dragConstraints={
                zoomed
                  ? { top: -110, bottom: 110, left: -110, right: 110 }
                  : { top: 0, bottom: 220, left: -140, right: 140 }
              }
              dragElastic={0.28}
              onDragEnd={handleDragEnd}
              onDoubleClick={toggleZoom}
              initial={
                isConstrained ? { opacity: 0 } : { opacity: 0, scale: 0.94 }
              }
              animate={{ opacity: 1, scale: zoomed ? 1.65 : 1 }}
              exit={{ opacity: 0 }}
              transition={SPRING_MOTION}
              className="relative flex aspect-[3/4] w-full max-w-[340px] cursor-grab flex-col justify-between overflow-hidden rounded-[24px] border border-gold/40 bg-bg2 shadow-[0_24px_60px_rgba(0,0,0,0.65)] active:cursor-grabbing"
            >
              {/* Full display resolution loaded in viewer */}
              <img
                src={current.url}
                alt={current.caption || 'Crew moment'}
                width={current.width}
                height={current.height}
                className="h-full w-full object-cover"
              />
              {current.caption && (
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-4 pt-10">
                  <p className="text-sm font-medium text-ivory">
                    {current.caption}
                  </p>
                </div>
              )}
            </motion.div>
          </div>

          <div className="relative z-20 flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={activeIndex <= 0}
              onClick={() => onChangeIndex(activeIndex - 1)}
              aria-label="Previous moment"
              className="flex min-h-[44px] items-center gap-1 rounded-full border border-gold/30 bg-white/6 px-4 text-xs text-ivory disabled:opacity-35"
            >
              <ChevronLeft size={16} />
              <span>Prev</span>
            </button>

            <p className="text-center text-[11px] text-muted">
              {zoomed
                ? 'Drag to pan · tap zoom to reset'
                : 'Swipe · double-tap zoom · drag down'}
            </p>

            <button
              type="button"
              disabled={activeIndex >= photos.length - 1}
              onClick={() => onChangeIndex(activeIndex + 1)}
              aria-label="Next moment"
              className="flex min-h-[44px] items-center gap-1 rounded-full border border-gold/30 bg-white/6 px-4 text-xs text-ivory disabled:opacity-35"
            >
              <span>Next</span>
              <ChevronRight size={16} />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function MomentsScreen() {
  const { isLoggedIn, activeGuestId, openLoginSheet } = useSession()
  const { showToast } = useToast()
  const { isConstrained } = usePerfBudget()
  const momentsTitle = useText('moments.title')

  const [loading, setLoading] = useState(true)
  const [photos, setPhotos] = useState<Photo[]>([])
  const [guests, setGuests] = useState<Guest[]>([])
  const [viewerPhotoId, setViewerPhotoId] = useState<string | null>(null)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [newBadgeCount, setNewBadgeCount] = useState(0)
  const knownPhotoIdsRef = useRef<Set<string>>(new Set())
  const hasLoadedRef = useRef(false)

  const refreshWall = useCallback(async () => {
    const [uploaded, crew] = await Promise.all([
      tripRepo.listPhotos(),
      tripRepo.getGuests(),
    ])
    if (hasLoadedRef.current) {
      let addedCount = 0
      for (const photo of uploaded) {
        if (!knownPhotoIdsRef.current.has(photo.id)) {
          addedCount += 1
        }
      }
      if (addedCount > 0) {
        setNewBadgeCount((c) => c + addedCount)
      }
    } else {
      hasLoadedRef.current = true
    }
    knownPhotoIdsRef.current = new Set(uploaded.map((p) => p.id))
    setPhotos(uploaded)
    setGuests(crew)
    setLoading(false)
  }, [])

  useEffect(() => {
    let active = true
    void Promise.all([tripRepo.listPhotos(), tripRepo.getGuests()])
      .then(([uploaded, crew]) => {
        if (!active) return
        knownPhotoIdsRef.current = new Set(uploaded.map((p) => p.id))
        hasLoadedRef.current = true
        setPhotos(uploaded)
        setGuests(crew)
        setLoading(false)
      })
      .catch((err) => {
        if (!active) return
        setLoading(false)
        notifyRepoError(err, { showToast })
      })
    return () => {
      active = false
    }
  }, [showToast])

  usePollingRefresh(async () => {
    try {
      await refreshWall()
    } catch {
      // Silent on background refresh
    }
  }, 20000)

  const viewerIndex = useMemo(() => {
    if (!viewerPhotoId) return null
    const idx = photos.findIndex((item) => item.id === viewerPhotoId)
    return idx >= 0 ? idx : null
  }, [photos, viewerPhotoId])

  const handleOpenUpload = () => {
    if (!isLoggedIn || !activeGuestId) {
      openLoginSheet(() => {
        setUploadOpen(true)
      })
      return
    }
    setUploadOpen(true)
  }

  const handleUploaded = (added: Photo[]) => {
    for (const p of added) {
      knownPhotoIdsRef.current.add(p.id)
    }
    setPhotos((prev) => {
      const existingIds = new Set(prev.map((p) => p.id))
      const uniqueAdded = added.filter((p) => !existingIds.has(p.id))
      return [...uniqueAdded, ...prev]
    })
    setNewBadgeCount((c) => c + added.length)
  }

  const handleDeletePhoto = (photoId: string) => {
    if (!activeGuestId) return
    void tripRepo
      .deletePhoto(photoId, activeGuestId)
      .then(() => {
        knownPhotoIdsRef.current.delete(photoId)
        setViewerPhotoId(null)
        setPhotos((prev) => prev.filter((p) => p.id !== photoId))
        showToast('Photo removed.', 'info')
        void refreshWall()
      })
      .catch((err) => {
        notifyRepoError(err, { showToast, openLoginSheet })
      })
  }

  const isFirstUploadForGuest = useMemo(() => {
    if (!activeGuestId) return false
    return !photos.some((p) => p.guestId === activeGuestId)
  }, [photos, activeGuestId])

  const renderPhotoCard = (photo: Photo) => {
    const uploader =
      photo.uploaderName ??
      guests.find((g) => g.id === photo.guestId)?.name ??
      'Crew'
    return (
      <motion.button
        key={photo.id}
        type="button"
        layoutId={!isConstrained ? `moment-card-${photo.id}` : undefined}
        onClick={() => setViewerPhotoId(photo.id)}
        initial={isConstrained ? false : { opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true, amount: 0.1 }}
        transition={{ duration: 0.28 }}
        className="relative block w-full overflow-hidden rounded-[22px] border border-gold/35 bg-bg2 text-left transition-transform active:scale-[0.98]"
      >
        <img
          src={photo.thumbUrl}
          alt={photo.caption || `Photo by ${uploader}`}
          width={photo.width}
          height={photo.height}
          loading="lazy"
          decoding="async"
          className="block h-auto w-full object-cover"
        />
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/82 via-black/35 to-transparent p-3 pt-8">
          <p className="truncate text-[10.5px] font-medium text-gold/95">
            {uploader} · {formatPhotoTime(photo.createdAt)}
          </p>
          {photo.caption && (
            <p className="mt-0.5 line-clamp-2 text-xs text-ivory">
              {photo.caption}
            </p>
          )}
        </div>
      </motion.button>
    )
  }

  return (
    <div className="mx-auto w-full max-w-[390px] px-4 pt-[max(16px,env(safe-area-inset-top))] pb-32">
      <header className="mb-4 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <h1 className="font-display text-3xl font-semibold tracking-tight text-ivory">
            {momentsTitle}
          </h1>

          <AnimatePresence>
            {newBadgeCount > 0 && (
              <motion.button
                type="button"
                onClick={() => {
                  setNewBadgeCount(0)
                  window.scrollTo({ top: 0, behavior: 'smooth' })
                }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-full border border-cyan/50 bg-cyan/15 px-2.5 text-[11px] font-medium text-cyan"
              >
                <Sparkles size={11} />
                <span>
                  {newBadgeCount} new
                </span>
              </motion.button>
            )}
          </AnimatePresence>
        </div>

        <ProfileButton />
      </header>

      {/* Shimmer skeleton state */}
      {loading ? (
        <div
          aria-label="Loading moments"
          className="grid grid-cols-2 items-start gap-3"
        >
          <div className="flex flex-col gap-3">
            <div className="shimmer-skeleton aspect-[3/4] w-full rounded-[22px] border border-gold/20" />
            <div className="shimmer-skeleton aspect-[4/5] w-full rounded-[22px] border border-gold/20" />
          </div>
          <div className="flex flex-col gap-3">
            <div className="shimmer-skeleton aspect-square w-full rounded-[22px] border border-gold/20" />
            <div className="shimmer-skeleton aspect-[4/3] w-full rounded-[22px] border border-gold/20" />
          </div>
        </div>
      ) : photos.length === 0 ? (
        <div className="glass-card p-4">
          <EmptyMomentsCard onAddMoment={handleOpenUpload} />
        </div>
      ) : (
        <section aria-label="Moments wall">
          <div className="grid grid-cols-2 items-start gap-3">
            <div className="flex flex-col gap-3">
              {photos
                .filter((_, idx) => idx % 2 === 0)
                .map((p) => renderPhotoCard(p))}
            </div>
            <div className="flex flex-col gap-3">
              {photos
                .filter((_, idx) => idx % 2 === 1)
                .map((p) => renderPhotoCard(p))}
            </div>
          </div>
        </section>
      )}

      {/* Floating neon "+" upload button */}
      <motion.button
        type="button"
        onClick={handleOpenUpload}
        whileTap={isConstrained ? undefined : { scale: 0.92 }}
        aria-label="Upload photos"
        className="fixed right-[max(16px,calc(50%-179px))] bottom-[calc(84px+env(safe-area-inset-bottom))] z-30 flex h-[54px] w-[54px] items-center justify-center rounded-full border border-magenta/75 bg-bg2 text-ivory shadow-[0_0_26px_rgba(255,46,147,0.55),inset_0_0_12px_rgba(34,211,238,0.28)] transition-colors hover:bg-magenta/25"
      >
        <Plus size={24} className="text-cyan" />
      </motion.button>

      <UploadSheet
        open={uploadOpen}
        isFirstUploadForGuest={isFirstUploadForGuest}
        onClose={() => setUploadOpen(false)}
        onUploaded={handleUploaded}
      />

      <MomentFullscreenViewer
        photos={photos}
        guests={guests}
        activeIndex={viewerIndex}
        activeGuestId={activeGuestId}
        isLoggedIn={isLoggedIn}
        onChangeIndex={(nextIdx) =>
          setViewerPhotoId(photos[nextIdx]?.id ?? null)
        }
        onDeletePhoto={handleDeletePhoto}
        onClose={() => setViewerPhotoId(null)}
      />
    </div>
  )
}
