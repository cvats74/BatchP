import { zip, type Zippable } from 'fflate'
import { Download, Loader2, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useToast } from '../../data'
import type { AdminPhoto } from '../../data/adminRepo'
import { formatIstDateTime } from './adminUtils'

interface AdminPhotosTabProps {
  photos: AdminPhoto[]
  onRequestDeletePhoto: (photo: AdminPhoto) => void
}

const ZIP_CONCURRENCY = 4

function slugifyUploader(name: string): string {
  const slug = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return slug || 'crew'
}

function resolveExtension(path: string, contentType: string | null): string {
  const match = /\.([a-z0-9]+)$/i.exec(path)
  if (match) {
    const ext = match[1].toLowerCase()
    if (ext === 'jpeg') return 'jpg'
    return ext
  }
  if (contentType?.includes('webp')) return 'webp'
  return 'jpg'
}

function createZipAsync(files: Zippable): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    zip(files, { level: 0 }, (err, data) => {
      if (err) {
        reject(err)
        return
      }
      resolve(data)
    })
  })
}

export function AdminPhotosTab({
  photos,
  onRequestDeletePhoto,
}: AdminPhotosTabProps) {
  const { showToast } = useToast()
  const [zipState, setZipState] = useState<{
    active: boolean
    completed: number
    total: number
    phase: 'idle' | 'fetching' | 'zipping'
  }>({ active: false, completed: 0, total: 0, phase: 'idle' })

  const handleDownloadAllZip = async () => {
    if (photos.length === 0 || zipState.active) return

    const total = photos.length
    setZipState({ active: true, completed: 0, total, phase: 'fetching' })

    try {
      // Assign deterministic <uploader>-<n> prefixes before concurrent fetching
      const uploaderCounters = new Map<string, number>()
      const tasks = photos.map((photo) => {
        const slug = slugifyUploader(photo.uploaderName)
        const nextNum = (uploaderCounters.get(slug) ?? 0) + 1
        uploaderCounters.set(slug, nextNum)
        return {
          photo,
          baseName: `${slug}-${nextNum}`,
        }
      })

      const zipEntries: Zippable = {}
      let cursor = 0
      let completed = 0
      let failedCount = 0

      const worker = async () => {
        while (cursor < tasks.length) {
          const idx = cursor++
          const { photo, baseName } = tasks[idx]
          try {
            const res = await fetch(photo.url, { mode: 'cors' })
            if (!res.ok) {
              throw new Error(`HTTP ${res.status}`)
            }
            const buf = new Uint8Array(await res.arrayBuffer())
            const ext = resolveExtension(
              photo.path,
              res.headers.get('content-type'),
            )
            zipEntries[`${baseName}.${ext}`] = [buf, { level: 0 }]
          } catch {
            failedCount += 1
          } finally {
            completed += 1
            setZipState({
              active: true,
              completed,
              total,
              phase: 'fetching',
            })
          }
        }
      }

      const workers = Array.from(
        { length: Math.min(ZIP_CONCURRENCY, tasks.length) },
        () => worker(),
      )
      await Promise.all(workers)

      const entryNames = Object.keys(zipEntries)
      if (entryNames.length === 0) {
        showToast('Could not fetch any photos for ZIP.', 'error')
        return
      }

      setZipState({ active: true, completed: total, total, phase: 'zipping' })
      const zippedBytes = await createZipAsync(zipEntries)
      const zipBuffer = new Uint8Array(zippedBytes).buffer
      const zipBlob = new Blob([zipBuffer], { type: 'application/zip' })
      const objectUrl = URL.createObjectURL(zipBlob)

      try {
        const link = document.createElement('a')
        link.href = objectUrl
        link.download = 'monty-weekend-moments.zip'
        link.rel = 'noopener'
        link.style.display = 'none'
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
      } finally {
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 2000)
      }

      if (failedCount > 0) {
        showToast(
          `Downloaded ${entryNames.length} photos (${failedCount} failed).`,
          'info',
        )
      } else {
        showToast(`Downloaded ${entryNames.length} photos as ZIP.`, 'success')
      }
    } catch {
      showToast('Failed to build photo ZIP archive.', 'error')
    } finally {
      setZipState({ active: false, completed: 0, total: 0, phase: 'idle' })
    }
  }

  const pct =
    zipState.total > 0
      ? Math.round((zipState.completed / zipState.total) * 100)
      : 0

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h2 className="font-display text-xl font-semibold text-ivory">
            Moments Moderation & Archive
          </h2>
          <p className="text-xs text-muted">
            {photos.length} {photos.length === 1 ? 'photo' : 'photos'} uploaded
            by the crew.
          </p>
        </div>

        <button
          type="button"
          disabled={photos.length === 0 || zipState.active}
          onClick={() => void handleDownloadAllZip()}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-cyan/50 bg-cyan/15 px-3.5 text-xs font-semibold text-ivory hover:bg-cyan/22 disabled:opacity-45"
        >
          {zipState.active ? (
            <Loader2 size={14} className="animate-spin text-cyan" />
          ) : (
            <Download size={14} className="text-cyan" />
          )}
          <span>
            {zipState.active
              ? zipState.phase === 'zipping'
                ? 'Creating ZIP...'
                : `Fetching ${zipState.completed}/${zipState.total}...`
              : 'Download all (ZIP)'}
          </span>
        </button>
      </div>

      {zipState.active && (
        <div className="glass-card space-y-2 p-3.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-ivory">
              {zipState.phase === 'zipping'
                ? 'Packaging ZIP archive...'
                : `Downloading display images (${zipState.completed} of ${zipState.total})`}
            </span>
            <span className="tabular-lining font-semibold text-cyan">
              {pct}%
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
            <div
              style={{ width: `${pct}%` }}
              className="h-full rounded-full bg-cyan transition-[width] duration-200"
            />
          </div>
        </div>
      )}

      {photos.length === 0 ? (
        <div className="glass-card p-6 text-center text-sm text-muted">
          No photos have been uploaded to Moments yet.
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {photos.map((photo) => (
            <article
              key={photo.id}
              className="glass-card flex flex-col overflow-hidden !rounded-2xl"
            >
              <a
                href={photo.url}
                target="_blank"
                rel="noopener noreferrer"
                className="relative aspect-[4/5] w-full overflow-hidden bg-bg2"
              >
                <img
                  src={photo.thumbUrl}
                  alt={photo.caption || `Photo by ${photo.uploaderName}`}
                  width={photo.width}
                  height={photo.height}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover"
                />
              </a>

              <div className="flex flex-1 flex-col justify-between gap-2 p-3">
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-ivory">
                    {photo.uploaderName}
                  </p>
                  <p className="tabular-lining truncate text-[11px] text-muted">
                    {formatIstDateTime(photo.createdAt)}
                  </p>
                  {photo.caption && (
                    <p className="mt-1 line-clamp-2 text-xs text-ivory/85">
                      {photo.caption}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onRequestDeletePhoto(photo)}
                  className="inline-flex min-h-[38px] w-full items-center justify-center gap-1 rounded-xl border border-coral/40 bg-coral/12 px-2.5 text-xs font-medium text-coral hover:bg-coral/22"
                >
                  <Trash2 size={13} />
                  <span>Delete</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
