import { AnimatePresence, motion, type PanInfo } from 'framer-motion'
import { Camera, Check, ImagePlus, Sparkles, X } from 'lucide-react'
import { useRef, useState, type ChangeEvent } from 'react'
import { tripRepo, useSession, useToast, type Photo } from '../data'
import { mapRpcError } from '../lib/errors'
import { processImageFile, type ProcessedImage } from '../lib/image'
import { usePerfBudget } from '../lib/perf'

interface UploadSheetProps {
  open: boolean
  isFirstUploadForGuest: boolean
  onClose: () => void
  onUploaded: (photos: Photo[]) => void
}

interface PolaroidDraft {
  localId: string
  fileName: string
  previewUrl: string
  caption: string
  progress: number
  status:
    | 'compressing'
    | 'ready'
    | 'uploading'
    | 'developing'
    | 'done'
    | 'error'
  summaryLabel?: string
  error?: string
  processed?: ProcessedImage
  uploadedPhoto?: Photo
}

const MAX_BATCH = 10
const SPRING_SHEET = {
  type: 'spring' as const,
  stiffness: 260,
  damping: 28,
}

const CONFETTI_BURST = [
  { id: 0, x: -92, y: -76, rot: -42, color: '#FF2E93' },
  { id: 1, x: -46, y: -96, rot: 28, color: '#22D3EE' },
  { id: 2, x: 0, y: -104, rot: -15, color: '#D4AF37' },
  { id: 3, x: 48, y: -94, rot: 45, color: '#14B8A6' },
  { id: 4, x: 92, y: -74, rot: -55, color: '#FF7A59' },
  { id: 5, x: -68, y: -44, rot: 60, color: '#22D3EE' },
  { id: 6, x: 68, y: -48, rot: -35, color: '#FF2E93' },
] as const

function MiniProgressRing({ progress }: { progress: number }) {
  const radius = 14
  const circumference = 2 * Math.PI * radius
  const dashOffset = circumference * (1 - Math.min(1, Math.max(0, progress / 100)))

  return (
    <svg width="36" height="36" viewBox="0 0 36 36" className="-rotate-90">
      <circle
        cx="18"
        cy="18"
        r={radius}
        fill="rgba(11,16,38,0.68)"
        stroke="rgba(255,255,255,0.22)"
        strokeWidth="3"
      />
      <circle
        cx="18"
        cy="18"
        r={radius}
        fill="none"
        stroke="#22D3EE"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={dashOffset}
        className="transition-[stroke-dashoffset] duration-300 ease-out"
      />
    </svg>
  )
}

export function UploadSheet({
  open,
  isFirstUploadForGuest,
  onClose,
  onUploaded,
}: UploadSheetProps) {
  const { activeGuestId, openLoginSheet } = useSession()
  const { showToast } = useToast()
  const { isConstrained } = usePerfBudget()
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [drafts, setDrafts] = useState<PolaroidDraft[]>([])
  const [batchNotice, setBatchNotice] = useState<string | null>(null)
  const [isUploading, setIsUploading] = useState(false)
  const [showFirstConfetti, setShowFirstConfetti] = useState(false)

  const clearPreviews = (list: PolaroidDraft[]) => {
    for (const d of list) {
      URL.revokeObjectURL(d.previewUrl)
    }
  }

  const handleClose = () => {
    if (isUploading) return
    clearPreviews(drafts)
    setDrafts([])
    setBatchNotice(null)
    setShowFirstConfetti(false)
    onClose()
  }

  const handleFilesSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const rawFiles = Array.from(e.target.files ?? [])
    e.target.value = ''
    if (rawFiles.length === 0) return

    let files = rawFiles
    if (rawFiles.length > MAX_BATCH) {
      files = rawFiles.slice(0, MAX_BATCH)
      setBatchNotice(`Selected first ${MAX_BATCH} of ${rawFiles.length} photos.`)
    } else {
      setBatchNotice(null)
    }

    const newDrafts: PolaroidDraft[] = files.map((file, idx) => ({
      localId: `draft-${Date.now()}-${idx}`,
      fileName: file.name,
      previewUrl: URL.createObjectURL(file),
      caption: '',
      progress: 18,
      status: 'compressing',
    }))

    setDrafts((prev) => {
      const combined = [...prev, ...newDrafts].slice(0, MAX_BATCH)
      return combined
    })

    for (let i = 0; i < files.length; i++) {
      const file = files[i]
      const targetId = newDrafts[i].localId
      try {
        setDrafts((prev) =>
          prev.map((d) =>
            d.localId === targetId ? { ...d, progress: 52 } : d,
          ),
        )
        const processed = await processImageFile(file)
        const thumbPreviewUrl = URL.createObjectURL(processed.thumbBlob)
        setDrafts((prev) =>
          prev.map((d) => {
            if (d.localId !== targetId) return d
            URL.revokeObjectURL(d.previewUrl)
            return {
              ...d,
              previewUrl: thumbPreviewUrl,
              progress: 100,
              status: 'ready',
              summaryLabel: processed.summaryLabel,
              processed,
            }
          }),
        )
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Could not process image.'
        setDrafts((prev) =>
          prev.map((d) =>
            d.localId === targetId
              ? { ...d, progress: 0, status: 'error', error: msg }
              : d,
          ),
        )
      }
    }
  }

  const handleUploadAll = async () => {
    if (!activeGuestId || isUploading) return
    const readyDrafts = drafts.filter(
      (d) => d.status === 'ready' && d.processed,
    )
    if (readyDrafts.length === 0) return

    setIsUploading(true)
    const uploaded: Photo[] = []

    for (const draft of readyDrafts) {
      if (!draft.processed) continue
      try {
        setDrafts((prev) =>
          prev.map((d) =>
            d.localId === draft.localId
              ? { ...d, status: 'uploading', progress: 5 }
              : d,
          ),
        )
        const placeholderFile = new File(
          [draft.processed.displayBlob],
          draft.fileName,
          { type: draft.processed.mimeType },
        )
        const photo = await tripRepo.uploadPhoto({
          guestId: activeGuestId,
          file: placeholderFile,
          caption: draft.caption,
          processed: draft.processed,
          onProgress: (progress) => {
            setDrafts((prev) =>
              prev.map((d) =>
                d.localId === draft.localId ? { ...d, progress } : d,
              ),
            )
          },
        })
        uploaded.push(photo)
        setDrafts((prev) =>
          prev.map((d) =>
            d.localId === draft.localId
              ? {
                  ...d,
                  status: 'developing',
                  progress: 100,
                  uploadedPhoto: photo,
                }
              : d,
          ),
        )
      } catch (err) {
        const mapped = mapRpcError(err, 'Upload failed.')
        if (mapped.code === 'not_logged_in') {
          showToast(mapped.message, 'info')
          openLoginSheet()
        } else {
          showToast(mapped.message, 'error')
        }
        setBatchNotice(mapped.message)
        setDrafts((prev) =>
          prev.map((d) =>
            d.localId === draft.localId
              ? { ...d, status: 'error', error: mapped.message }
              : d,
          ),
        )
      }
    }

    if (uploaded.length > 0) {
      if (isFirstUploadForGuest && !isConstrained) {
        setShowFirstConfetti(true)
      }
      // Allow polaroid "develop" blur/sepia -> sharp (~1.2s) before flying into wall
      window.setTimeout(
        () => {
          onUploaded(uploaded)
          clearPreviews(drafts)
          setDrafts([])
          setBatchNotice(null)
          setShowFirstConfetti(false)
          setIsUploading(false)
          onClose()
        },
        isConstrained ? 250 : 1250,
      )
    } else {
      setIsUploading(false)
    }
  }

  const handleDragEnd = (
    _e: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo,
  ) => {
    if (!isUploading && (info.offset.y > 85 || info.velocity.y > 320)) {
      handleClose()
    }
  }

  const readyCount = drafts.filter((d) => d.status === 'ready').length

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center"
          role="dialog"
          aria-modal="true"
          aria-label="Upload moments"
        >
          <motion.button
            type="button"
            aria-label="Close upload sheet"
            onClick={handleClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="fixed inset-0 bg-black/72"
          />

          <motion.div
            drag={isConstrained ? false : 'y'}
            dragConstraints={{ top: 0, bottom: 280 }}
            dragElastic={{ top: 0.04, bottom: 0.35 }}
            onDragEnd={handleDragEnd}
            initial={isConstrained ? { opacity: 0 } : { y: '100%' }}
            animate={isConstrained ? { opacity: 1 } : { y: 0 }}
            exit={
              isConstrained
                ? { opacity: 0 }
                : { y: '100%', transition: { duration: 0.25 } }
            }
            transition={SPRING_SHEET}
            className="glass-pill relative z-10 max-h-[88dvh] w-full max-w-[390px] overflow-y-auto rounded-t-[28px] border-b-0 !bg-[#0B1026]/95 px-5 pt-3 pb-[max(26px,env(safe-area-inset-bottom))]"
          >
            <div className="mb-3 flex justify-center">
              <span className="h-1 w-10 rounded-full bg-ivory/25" />
            </div>

            {showFirstConfetti && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-28 left-1/2 z-30"
              >
                {CONFETTI_BURST.map((p) => (
                  <motion.span
                    key={p.id}
                    initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }}
                    animate={{
                      x: p.x,
                      y: p.y,
                      opacity: [1, 1, 0],
                      rotate: p.rot,
                    }}
                    transition={{ duration: 0.9, ease: 'easeOut' }}
                    className="absolute block h-2.5 w-1.5 rounded-xs"
                    style={{ backgroundColor: p.color }}
                  />
                ))}
              </div>
            )}

            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="caps-label flex items-center gap-1.5 text-gold/90">
                  <Camera size={12} className="text-magenta" />
                  <span>Drop Moments</span>
                </p>
                <h2 className="mt-1 font-display text-2xl font-semibold text-ivory">
                  Add to the wall
                </h2>
                <p className="mt-1 text-xs text-muted">
                  Up to 10 photos at once · metadata stripped & compressed on
                  device.
                </p>
              </div>

              <button
                type="button"
                onClick={handleClose}
                aria-label="Close"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-gold/25 bg-white/5 text-muted hover:text-ivory"
              >
                <X size={18} />
              </button>
            </div>

            {/* Hidden file input (camera & library allowed) */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => void handleFilesSelected(e)}
              className="sr-only"
            />

            <button
              type="button"
              disabled={isUploading || drafts.length >= MAX_BATCH}
              onClick={() => fileInputRef.current?.click()}
              className="mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-cyan/55 bg-cyan/10 px-4 text-xs font-medium text-ivory transition-colors hover:bg-cyan/16 disabled:opacity-45"
            >
              <ImagePlus size={16} className="text-cyan" />
              <span>
                {drafts.length === 0
                  ? 'Choose photos or take a shot'
                  : `Add more (${drafts.length}/${MAX_BATCH})`}
              </span>
            </button>

            {batchNotice && (
              <p
                role="status"
                className="mt-3 rounded-xl border border-gold/35 bg-gold/10 px-3 py-2 text-xs text-ivory"
              >
                {batchNotice}
              </p>
            )}

            {/* Polaroid preview tiles */}
            {drafts.length > 0 && (
              <div className="mt-4 grid grid-cols-2 gap-3">
                {drafts.map((draft) => {
                  const isDeveloping = draft.status === 'developing'
                  return (
                    <motion.div
                      key={draft.localId}
                      layoutId={
                        !isConstrained && draft.uploadedPhoto
                          ? `moment-card-${draft.uploadedPhoto.id}`
                          : undefined
                      }
                      className="flex flex-col overflow-hidden rounded-2xl bg-ivory p-2 pb-2.5 text-bg shadow-[0_14px_30px_rgba(0,0,0,0.45)]"
                    >
                      <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-bg2">
                        <img
                          src={draft.previewUrl}
                          alt={draft.fileName}
                          className={`h-full w-full object-cover transition-[filter,opacity] duration-[1200ms] ease-out ${
                            draft.status === 'compressing'
                              ? 'opacity-45 blur-xs'
                              : draft.status === 'uploading'
                                ? 'opacity-65 blur-[1px]'
                                : isDeveloping
                                  ? 'blur-0 sepia-0'
                                  : 'opacity-100'
                          }`}
                          style={
                            isDeveloping && !isConstrained
                              ? {
                                  animation:
                                    'polaroid-develop 1.2s ease-out forwards',
                                }
                              : undefined
                          }
                        />

                        {(draft.status === 'compressing' ||
                          draft.status === 'uploading') && (
                          <div className="absolute inset-0 flex items-center justify-center">
                            <MiniProgressRing progress={draft.progress} />
                          </div>
                        )}

                        {draft.status === 'developing' && (
                          <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-full bg-teal px-2 py-0.5 text-[10px] font-semibold text-ivory">
                            <Check size={10} />
                            Saved
                          </span>
                        )}
                      </div>

                      {draft.summaryLabel && (
                        <p className="tabular-lining mt-1.5 text-[10px] font-medium text-bg2/80">
                          {draft.summaryLabel}
                        </p>
                      )}

                      {draft.error ? (
                        <p className="mt-1 text-[10px] font-medium text-red-700">
                          {draft.error}
                        </p>
                      ) : (
                        <input
                          type="text"
                          value={draft.caption}
                          disabled={isUploading}
                          placeholder="Add caption..."
                          maxLength={80}
                          onChange={(e) => {
                            const val = e.target.value
                            setDrafts((prev) =>
                              prev.map((d) =>
                                d.localId === draft.localId
                                  ? { ...d, caption: val }
                                  : d,
                              ),
                            )
                          }}
                          className="mt-1 w-full border-b border-bg/15 bg-transparent py-1 text-[16px] leading-tight text-bg placeholder:text-bg2/45 focus:border-magenta focus:outline-none"
                        />
                      )}
                    </motion.div>
                  )
                })}
              </div>
            )}

            {readyCount > 0 && (
              <button
                type="button"
                disabled={isUploading}
                onClick={() => void handleUploadAll()}
                className="mt-5 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl border border-magenta/60 bg-magenta/22 px-4 text-sm font-medium text-ivory shadow-[0_0_24px_rgba(255,46,147,0.28)] transition-opacity hover:bg-magenta/30 disabled:opacity-55"
              >
                <Sparkles size={15} className="text-magenta" />
                <span>
                  {isUploading
                    ? 'Developing & saving...'
                    : `Post ${readyCount} ${readyCount === 1 ? 'photo' : 'photos'}`}
                </span>
              </button>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
