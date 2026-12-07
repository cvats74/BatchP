import { Check, Copy, ExternalLink, QrCode, Smartphone } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useToast } from '../data'
import { formatMoney, roundMoney } from '../lib/money'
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
  compact?: boolean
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
  compact = false,
  onLaunched,
}: UpiPayControlsProps) {
  const { showToast } = useToast()
  const [copiedId, setCopiedId] = useState(false)
  const [copiedAmt, setCopiedAmt] = useState(false)
  const [qrUrl, setQrUrl] = useState<string | null>(null)
  const [showQrOnMobile, setShowQrOnMobile] = useState(false)

  const platform = useMemo(() => detectUpiPlatform(), [])
  const cleanAmount = roundMoney(amount)
  const validUpi = isValidUpiId(upiId)
  const canLaunchPay = validUpi && cleanAmount > 0

  const note = useMemo(() => {
    const label = chargeTitle.trim() || 'Trip share'
    return `${groomName} trip ${label}`.slice(0, 40)
  }, [chargeTitle, groomName])

  const upiUri = useMemo(() => {
    if (!canLaunchPay) return ''
    return buildUpiLink({
      upiId,
      upiName,
      amount: cleanAmount,
      note,
    })
  }, [canLaunchPay, cleanAmount, note, upiId, upiName])

  const iosApps = useMemo(() => {
    if (!canLaunchPay || platform !== 'ios') return []
    return buildIosUpiAppLinks({
      upiId,
      upiName,
      amount: cleanAmount,
      note,
    })
  }, [canLaunchPay, cleanAmount, note, platform, upiId, upiName])

  const shouldRenderQr = canLaunchPay && (platform === 'desktop' || showQrOnMobile)

  useEffect(() => {
    if (!shouldRenderQr || !upiUri) {
      return
    }
    let active = true
    void generateUpiQrDataUrl(upiUri)
      .then((dataUrl) => {
        if (active) setQrUrl(dataUrl)
      })
      .catch(() => {
        if (active) setQrUrl(null)
      })
    return () => {
      active = false
    }
  }, [shouldRenderQr, upiUri])

  const handleCopyId = async () => {
    if (!upiId.trim()) return
    try {
      await copyTextSafe(upiId.trim())
      setCopiedId(true)
      window.setTimeout(() => setCopiedId(false), 1800)
    } catch {
      showToast('Unable to copy UPI ID.', 'error')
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
      showToast('Unable to copy amount.', 'error')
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

  return (
    <div className="space-y-2.5">
      {canLaunchPay && platform === 'android' && (
        <button
          type="button"
          onClick={() => handleLaunchUpi(upiUri)}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-cyan/55 bg-cyan/18 px-4 text-xs font-semibold text-ivory shadow-[0_0_18px_rgba(34,211,238,0.16)] transition-colors hover:bg-cyan/26"
        >
          <Smartphone size={15} className="text-cyan" />
          <span>Pay with UPI app · {formatMoney(cleanAmount)}</span>
        </button>
      )}

      {canLaunchPay && platform === 'ios' && (
        <div className="space-y-2">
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
          <p className="text-[11px] leading-relaxed text-muted">
            If nothing opens, copy the UPI ID and pay manually.
          </p>
        </div>
      )}

      {canLaunchPay && platform === 'desktop' && (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-gold/30 bg-bg/75 p-3 text-center">
          {qrUrl ? (
            <img
              src={qrUrl}
              alt={`UPI QR code for ${formatMoney(cleanAmount)}`}
              width={compact ? 156 : 188}
              height={compact ? 156 : 188}
              className="rounded-xl border border-gold/40 bg-[#F4F1EA] p-1"
            />
          ) : (
            <div className="flex h-[160px] w-[160px] items-center justify-center rounded-xl border border-white/10 bg-white/5 text-xs text-muted">
              Generating QR...
            </div>
          )}
          <p className="text-[11px] text-muted">
            Scan with any UPI app to pay{' '}
            <span className="tabular-lining font-semibold text-ivory">
              {formatMoney(cleanAmount)}
            </span>
          </p>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!upiId.trim()}
          onClick={() => void handleCopyId()}
          className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-gold/35 bg-bg/70 px-3 text-xs font-medium text-ivory transition-colors hover:bg-white/10 disabled:opacity-45"
        >
          {copiedId ? (
            <>
              <Check size={14} className="text-teal" />
              <span>UPI copied</span>
            </>
          ) : (
            <>
              <Copy size={14} className="text-gold" />
              <span>Copy UPI ID</span>
            </>
          )}
        </button>

        {cleanAmount > 0 && (
          <button
            type="button"
            onClick={() => void handleCopyAmount()}
            className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-gold/35 bg-bg/70 px-3 text-xs font-medium text-ivory transition-colors hover:bg-white/10"
          >
            {copiedAmt ? (
              <>
                <Check size={14} className="text-teal" />
                <span>Amount copied</span>
              </>
            ) : (
              <>
                <Copy size={14} className="text-gold" />
                <span>Copy amount</span>
              </>
            )}
          </button>
        )}

        {canLaunchPay && platform !== 'desktop' && !compact && (
          <button
            type="button"
            onClick={() => setShowQrOnMobile((prev) => !prev)}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-medium text-muted transition-colors hover:text-ivory"
          >
            <QrCode size={14} />
            <span>{showQrOnMobile ? 'Hide QR' : 'QR'}</span>
          </button>
        )}
      </div>

      {showQrOnMobile && platform !== 'desktop' && qrUrl && (
        <div className="flex flex-col items-center gap-1.5 rounded-2xl border border-gold/30 bg-bg/75 p-3 text-center">
          <img
            src={qrUrl}
            alt={`UPI QR code for ${formatMoney(cleanAmount)}`}
            width={168}
            height={168}
            className="rounded-xl border border-gold/40 bg-[#F4F1EA] p-1"
          />
          <p className="text-[11px] text-muted">Scan from another device</p>
        </div>
      )}
    </div>
  )
}
