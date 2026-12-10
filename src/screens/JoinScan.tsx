import { useEffect, useRef, useState } from 'react'
import { x, y } from '../ui/design'
import { roomCodeFrom } from '../routes'

interface Detection {
  rawValue: string
}
interface Detector {
  detect: (source: HTMLVideoElement) => Promise<Detection[]>
}
type DetectorCtor = new (options?: { formats?: string[] }) => Detector

/**
 * 03 — reading a friend's QR (spec §4). The camera fills the screen; where the
 * platform has no barcode reader (iOS Safari), the code can be typed instead —
 * which is why the escape hatch is always on the screen, not behind a failure.
 */
export function JoinScan({
  onJoin,
  onClose,
}: {
  onJoin: (code: string) => void
  onClose: () => void
}) {
  const video = useRef<HTMLVideoElement>(null)
  const [typing, setTyping] = useState(false)
  const [code, setCode] = useState('')
  const [camera, setCamera] = useState<'off' | 'on' | 'denied'>('off')

  useEffect(() => {
    let stream: MediaStream | null = null
    let timer: number | undefined
    let cancelled = false

    const Detector = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector

    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: 'environment' } })
      .then((media) => {
        if (cancelled) {
          media.getTracks().forEach((track) => track.stop())
          return
        }
        stream = media
        setCamera('on')
        if (video.current) video.current.srcObject = media
        if (!Detector) return
        const detector = new Detector({ formats: ['qr_code'] })
        timer = window.setInterval(() => {
          if (!video.current) return
          detector
            .detect(video.current)
            .then((found) => {
              const hit = found.map((d) => roomCodeFrom(d.rawValue)).find((c) => c !== null)
              if (hit) onJoin(hit)
            })
            .catch(() => undefined)
        }, 300)
      })
      .catch(() => setCamera('denied'))

    return () => {
      cancelled = true
      window.clearInterval(timer)
      stream?.getTracks().forEach((track) => track.stop())
    }
  }, [onJoin])

  return (
    <div className="screen" style={{ background: '#070c09' }}>
      <video
        ref={video}
        autoPlay
        playsInline
        muted
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          background: camera === 'on' ? '#000' : '#070c09',
        }}
      />
      <div className="layer felt-lamp" style={{ opacity: camera === 'on' ? 0.35 : 1 }} />
      <div className="layer felt-weave" />

      {/* The frame: everything outside it is dimmed, the corners are brass. */}
      <div
        style={{
          position: 'absolute',
          left: x(74),
          top: y(224),
          width: x(242),
          aspectRatio: '1',
          borderRadius: 20,
          boxShadow: '0 0 0 200vmax rgba(5,10,7,0.62)',
          border: '1px solid rgba(242,237,223,0.08)',
        }}
      >
        {(
          [
            { left: -2, top: -2, edges: { borderLeft: '3px solid var(--brass)', borderTop: '3px solid var(--brass)' }, radius: '10px 0 0 0' },
            { right: -2, top: -2, edges: { borderRight: '3px solid var(--brass)', borderTop: '3px solid var(--brass)' }, radius: '0 10px 0 0' },
            { left: -2, bottom: -2, edges: { borderLeft: '3px solid var(--brass)', borderBottom: '3px solid var(--brass)' }, radius: '0 0 0 10px' },
            { right: -2, bottom: -2, edges: { borderRight: '3px solid var(--brass)', borderBottom: '3px solid var(--brass)' }, radius: '0 0 10px 0' },
          ] as const
        ).map((corner, index) => (
          <div
            key={index}
            style={{
              position: 'absolute',
              width: 34,
              height: 34,
              borderRadius: corner.radius,
              ...corner.edges,
              ...('left' in corner ? { left: corner.left } : { right: corner.right }),
              ...('top' in corner ? { top: corner.top } : { bottom: corner.bottom }),
            }}
          />
        ))}
      </div>

      <div
        style={{
          position: 'absolute',
          left: x(86),
          top: y(343),
          width: x(218),
          height: 1.5,
          background: 'rgba(224,174,85,0.9)',
          boxShadow: '0 0 18px 4px rgba(224,174,85,0.25)',
        }}
      />

      <button
        type="button"
        onClick={onClose}
        aria-label="閉じる"
        style={{ position: 'absolute', right: x(32), top: 84, width: 32, height: 32 }}
      >
        <svg width={32} height={32} viewBox="0 0 32 32">
          <g stroke="rgba(242,237,223,0.65)" strokeWidth={2} strokeLinecap="round">
            <path d="M8 8 l16 16" />
            <path d="M24 8 l-16 16" />
          </g>
        </svg>
      </button>

      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(128),
          textAlign: 'center',
          fontSize: 13,
          letterSpacing: '0.03em',
          opacity: 0.8,
        }}
      >
        友達のルームの QR を枠に入れる
      </div>

      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(544),
          textAlign: 'center',
          fontSize: 11,
          color: 'var(--ivory-50)',
        }}
      >
        {camera === 'denied'
          ? 'カメラを使えません。コードを手入力してください'
          : '読み取ると、そのまま着席します'}
      </div>

      <button
        type="button"
        onClick={() => setTyping(true)}
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(692),
          textAlign: 'center',
          fontSize: 15,
          letterSpacing: '0.04em',
        }}
      >
        コードを手入力
      </button>

      {typing && (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            const parsed = roomCodeFrom(code)
            if (parsed) onJoin(parsed)
          }}
          style={{
            position: 'absolute',
            inset: 0,
            background: 'rgba(5,10,7,0.82)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 20,
          }}
        >
          <label style={{ fontSize: 13, color: 'var(--ivory-64)' }}>ルームのコード</label>
          <input
            autoFocus
            value={code}
            onChange={(event) => setCode(event.target.value.toUpperCase())}
            maxLength={8}
            style={{
              width: 180,
              padding: '12px 16px',
              fontSize: 24,
              letterSpacing: '0.3em',
              textAlign: 'center',
              color: 'var(--ivory)',
              background: 'var(--felt-700)',
              border: '1px solid rgba(224,174,85,0.45)',
              borderRadius: 14,
              outline: 'none',
            }}
          />
          <button type="submit" style={{ fontSize: 15, color: 'var(--brass)' }}>
            入る
          </button>
        </form>
      )}
    </div>
  )
}
