import {
  Check,
  Copy,
  Download,
  ExternalLink,
  QrCode,
  Smartphone,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useToast } from '../data'
import { formatMoney, roundMoney } from '../lib/money'
import {
  buildQrImageBlob,
  buildSafeQrFilename,
  saveQrImageBlob,
} from '../lib/qrImage'
import {
  buildIosUpiAppLinks,
  buildUpiLink,
  detectUpiPlatform,
  generateUpiQrDataUrl,
  isValidUpiId,
  savePendingUpiIntent,
} from '../lib/upi'

interface UpiPayControlsProps {
  upiId: string
  upiName?: string
  amount: number
  chargeId: string | null
  chargeTitle: string
  groomName?: string
  onLaunched?: () => void
}

async function copyTextSafe(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text)
    return
  } catch {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'absolute'
    ta.style.left = '-9999px'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    if (!ok) {
      throw new Error('Clipboard copy failed')
    }
  }
}

export function UpiPayControls({
  upiId,
  upiName,
  amount,
  chargeId,
  chargeTitle,
  groomName = 'Monty',
  onLaunched,
}: UpiPayControlsProps) {
  const { showToast } = useToast()
  const platform = useMemo(() => detectUpiPlatform(), [])

  const [copiedId, setCopiedId] = useState(false)
  const [copiedAmt, setCopiedAmt] = useState(false)
  const [showQr, setShowQr] = useState(() => platform === 'desktop')
  const [includeAmountInQr, setIncludeAmountInQr] = useState(true)
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null)
  const [savingQr, setSavingQr] = useState(false)

  const cleanAmount = roundMoney(amount)
  const validUpi = isValidUpiId(upiId)
  const canLaunchPay = validUpi && cleanAmount > 0

  const note = useMemo(() => {
    const label = chargeTitle.trim() || 'Trip'
    return `${groomName} trip ${label}`.slice(0, 40)
  }, [chargeTitle, groomName])

  const upiUriWithAmount = useMemo(() => {
    if (!canLaunchPay) return ''
    return buildUpiLink({
      upiId,
      upiName,
      amount: cleanAmount,
      note,
      includeAmount: true,
    })
  }, [canLaunchPay, cleanAmount, note, upiId, upiName])

  const qrUpiUri = useMemo(() => {
    if (!validUpi) return ''
    return buildUpiLink({
      upiId,
      upiName,
      amount: cleanAmount,
      note,
      includeAmount: includeAmountInQr && cleanAmount > 0,
    })
  }, [cleanAmount, includeAmountInQr, note, upiId, upiName, validUpi])

  const iosApps = useMemo(() => {
    if (!canLaunchPay || platform !== 'ios') return []
    return buildIosUpiAppLinks({
      upiId,
      upiName,
      amount: cleanAmount,
      note,
      includeAmount: true,
    })
  }, [canLaunchPay, cleanAmount, note, platform, upiId, upiName])

  useEffect(() => {
    if (!showQr || !qrUpiUri) return
    let active = true
    void generateUpiQrDataUrl(qrUpiUri)
      .then((url) => {
        if (active) setQrDataUrl(url)
      })
      .catch(() => {
        if (active) setQrDataUrl(null)
      })
    return () => {
      active = false
    }
  }, [qrUpiUri, showQr])

  const handleCopyId = async () => {
    if (!upiId.trim()) return
    try {
      await copyTextSafe(upiId.trim())
      setCopiedId(true)
      window.setTimeout(() => setCopiedId(false), 1800)
    } catch {
      showToast('Could not copy UPI ID.', 'error')
    }
  }

  const handleCopyAmount = async () => {
    if (cleanAmount <= 0) return
    try {
      const value =
        Math.round(cleanAmount * 100) % 100 === 0
          ? String(Math.round(cleanAmount))
          : cleanAmount.toFixed(2)
      await copyTextSafe(value)
      setCopiedAmt(true)
      window.setTimeout(() => setCopiedAmt(false), 1800)
    } catch {
      showToast('Could not copy amount.', 'error')
    }
  }

  const handleLaunchUpi = (href: string) => {
    savePendingUpiIntent({
      chargeId,
      title: chargeTitle,
      amount: cleanAmount,
    })
    onLaunched?.()
    window.location.href = href
  }

  const handleSaveQrImage = async () => {
    if (!qrUpiUri || savingQr) return
    setSavingQr(true)
    try {
      const blob = await buildQrImageBlob({
        upiLink: qrUpiUri,
        payeeName: upiName || `${groomName} Trip`,
        upiId: upiId.trim(),
        amount: cleanAmount,
        includeAmount: includeAmountInQr && cleanAmount > 0,
      })
      const filename = buildSafeQrFilename(
        cleanAmount,
        includeAmountInQr && cleanAmount > 0,
      )
      const outcome = await saveQrImageBlob(blob, filename)
      if (outcome === 'shared') {
        showToast('QR image ready to save.', 'success')
      } else if (outcome === 'downloaded') {
        showToast('QR image downloaded.', 'success')
      }
    } catch {
      showToast('Could not create QR image. Try again.', 'error')
    } finally {
      setSavingQr(false)
    }
  }

  if (!validUpi) {
    return (
      <div className="rounded-2xl border border-gold/25 bg-[#0B1026]/80 p-3.5 text-center text-xs text-muted">
        Ask the organiser for the UPI ID
      </div>
    )
  }

  return (
    <div className="space-y-2.5">
      {canLaunchPay && platform === 'android' && (
        <button
          type="button"
          onClick={() => handleLaunchUpi(upiUriWithAmount)}
          className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl border border-cyan/55 bg-cyan/18 px-4 text-sm font-semibold text-ivory shadow-[0_0_18px_rgba(34,211,238,0.16)] transition-colors hover:bg-cyan/26"
        >
          <Smartphone size={16} className="text-cyan" />
          <span>Open UPI app</span>
        </button>
      )}

      {canLaunchPay && platform === 'ios' && (
        <div className="space-y-1.5">
          <div className="grid grid-cols-2 gap-2">
            {iosApps.map((app) => (
              <button
                key={app.id}
                type="button"
                onClick={() => handleLaunchUpi(app.url)}
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-cyan/45 bg-cyan/14 px-3 text-xs font-semibold text-ivory transition-colors hover:bg-cyan/24"
              >
                <ExternalLink size={13} className="text-cyan" />
                <span>{app.label}</span>
              </button>
            ))}
          </div>
          <p className="text-[11px] text-muted">
            If nothing opens, copy the UPI ID and pay manually.
          </p>
        </div>
      )}

      {/* Always visible quick utilities */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void handleCopyId()}
          className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-gold/35 bg-[#0B1026] px-3 text-xs font-medium text-ivory transition-colors hover:bg-white/10"
        >
          {copiedId ? (
            <>
              <Check size={14} className="text-teal" />
              <span>Copied ID</span>
            </>
          ) : (
            <>
              <Copy size={14} className="text-gold" />
              <span>Copy UPI ID</span>
            </>
          )}
        </button>

        <button
          type="button"
          disabled={cleanAmount <= 0}
          onClick={() => void handleCopyAmount()}
          className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-gold/35 bg-[#0B1026] px-3 text-xs font-medium text-ivory transition-colors hover:bg-white/10 disabled:opacity-45"
        >
          {copiedAmt ? (
            <>
              <Check size={14} className="text-teal" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy size={14} className="text-gold" />
              <span>Copy amount</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => setShowQr((prev) => !prev)}
          aria-expanded={showQr}
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors ${
            showQr
              ? 'border-cyan/50 bg-cyan/15 text-ivory'
              : 'border-white/15 bg-[#0B1026] text-muted hover:text-ivory'
          }`}
        >
          <QrCode size={14} className="text-cyan" />
          <span>{showQr ? 'Hide QR' : 'Show QR'}</span>
        </button>
      </div>

      {/* Inline QR & Save QR Image */}
      {showQr && (
        <div className="space-y-3 rounded-2xl border border-gold/30 bg-[#0B1026]/85 p-3.5 text-center">
          <div className="flex flex-col items-center gap-2">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`UPI QR code (${upiId})`}
                width={176}
                height={176}
                className="rounded-xl border border-gold/40 bg-[#F4F1EA] p-1"
              />
            ) : (
              <div className="flex h-[176px] w-[176px] items-center justify-center rounded-xl border border-white/10 bg-white/5 text-xs text-muted">
                Preparing QR...
              </div>
            )}

            <p className="text-xs text-ivory">
              {upiName ? `${upiName} · ` : ''}
              <span className="text-cyan">{upiId}</span>
              {includeAmountInQr && cleanAmount > 0 ? (
                <span className="tabular-lining font-semibold">
                  {' '}
                  · {formatMoney(cleanAmount)}
                </span>
              ) : null}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5">
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-xs text-ivory">
              <input
                type="checkbox"
                checked={includeAmountInQr}
                onChange={(e) => setIncludeAmountInQr(e.target.checked)}
                className="h-4 w-4 accent-[#22D3EE]"
              />
              <span>Include amount</span>
            </label>

            <button
              type="button"
              disabled={savingQr}
              onClick={() => void handleSaveQrImage()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-cyan/45 bg-cyan/15 px-3.5 text-xs font-semibold text-ivory transition-colors hover:bg-cyan/24 disabled:opacity-50"
            >
              <Download size={14} className="text-cyan" />
              <span>{savingQr ? 'Saving...' : 'Save QR image'}</span>
            </button>
          </div>

          <p className="text-[11px] leading-relaxed text-muted">
            Open your UPI app, choose Scan QR, then pick this image from your
            gallery.
          </p>
        </div>
      )}
    </div>
  )
}
