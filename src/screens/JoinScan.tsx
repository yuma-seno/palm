import { useEffect, useRef, useState } from 'react'
import { useUnit } from '../ui/Stage'
import { x, y, u, t } from '../ui/design'
import { roomCodeFrom, roomCodeInput } from '../routes'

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
  const unit = useUnit()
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
    <div className="screen" style={{ background: 'var(--bg-950)' }}>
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
          background: camera === 'on' ? '#000' : 'var(--bg-950)',
        }}
      />

      {/* The frame: everything outside it is dimmed, the corners are brass. */}
      <div
        style={{
          position: 'absolute',
          left: x(74),
          top: y(224),
          width: x(242),
          aspectRatio: '1',
          borderRadius: u(20),
          boxShadow: '0 0 0 200vmax rgba(7,7,8,0.62)',
          border: '1px solid rgba(241,241,239,0.08)',
        }}
      >
        {(
          [
            { left: u(-2), top: u(-2), edges: { borderLeft: '3px solid var(--acc)', borderTop: '3px solid var(--acc)' }, radius: `${u(10)} 0 0 0` },
            { right: u(-2), top: u(-2), edges: { borderRight: '3px solid var(--acc)', borderTop: '3px solid var(--acc)' }, radius: `0 ${u(10)} 0 0` },
            { left: u(-2), bottom: u(-2), edges: { borderLeft: '3px solid var(--acc)', borderBottom: '3px solid var(--acc)' }, radius: `0 0 0 ${u(10)}` },
            { right: u(-2), bottom: u(-2), edges: { borderRight: '3px solid var(--acc)', borderBottom: '3px solid var(--acc)' }, radius: `0 0 ${u(10)} 0` },
          ] as const
        ).map((corner, index) => (
          <div
            key={index}
            style={{
              position: 'absolute',
              width: u(34),
              height: u(34),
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
          height: u(1.5),
          background: 'rgba(241,241,239,0.8)',
          boxShadow: '0 0 18px 4px rgba(241,241,239,0.16)',
        }}
      />

      <button
        type="button"
        onClick={onClose}
        aria-label="閉じる"
        // The × and the box round it take the frame's share together — 32 in a
        // 44 box, a thumb's width with the glyph inside it — so a small frame
        // shrinks the target rather than the mark. The negative margins pull the
        // box back over the mark it was drawn around.
        style={{
          position: 'absolute',
          right: x(32),
          top: u(84),
          width: u(44),
          height: u(44),
          marginRight: u(-6),
          marginTop: u(-6),
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <svg width={32 * unit} height={32 * unit} viewBox="0 0 32 32">
          <g stroke="rgba(241,241,239,0.65)" strokeWidth={2} strokeLinecap="round">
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
          fontSize: t(13),
          letterSpacing: '0.03em',
          opacity: 0.8,
        }}
      >
        QR を枠に入れる
      </div>

      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(544),
          textAlign: 'center',
          fontSize: t(11),
          color: 'var(--fg-50)',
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
          fontSize: t(15),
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
            background: 'rgba(7,7,8,0.82)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: u(20),
          }}
        >
          <label style={{ fontSize: t(13), color: 'var(--fg-64)' }}>卓のコード</label>
          <input
            autoFocus
            value={code}
            onChange={(event) => setCode(roomCodeInput(event.target.value))}
            // `text` would bring up the IME's full-width layout; the email
            // keyboard is the half-width ASCII one on both iOS and Android.
            inputMode="email"
            autoCapitalize="none"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            className="mat"
            style={{
              width: u(180),
              padding: `${u(12)} ${u(16)}`,
              fontSize: t(24),
              letterSpacing: '0.3em',
              textAlign: 'center',
              color: 'var(--fg)',
              border: '1px solid rgba(241,241,239,0.45)',
              borderRadius: u(14),
              outline: 'none',
            }}
          />
          <button type="submit" style={{ fontSize: t(15), color: 'var(--acc)' }}>
            入る
          </button>
        </form>
      )}
    </div>
  )
}
