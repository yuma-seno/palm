import { motion } from 'motion/react'
import { usePrefersReducedMotion } from './usePrefersReducedMotion'

/** How far the sheet travels as it rises, which is its own height at the design's 844. */
const SHEET = 333

/**
 * What opening a table asks for, on the one screen that cannot yet do it
 * (designs/111, palm-home-passkey).
 *
 * A sheet from the bottom, on the same ground and with the same rise as the
 * raise and the definition sheets: a press on 卓を開く used to be answered by a
 * line of small print under the cards, which named the requirement without
 * saying what it would do. The two lines here say what a passkey buys — this
 * device opens tables, and a friend only reads the QR — before the tap that
 * makes one.
 *
 * `パスキーで続ける` is the sign-in the header offers, so it takes the same way on
 * (the whole sheet closes first: the passkey prompt is the platform's own, and
 * the sheet has said what it was for). `あとで` is the same close as the bars
 * and sheets elsewhere.
 */
export function PasskeySheet({
  onContinue,
  onClose,
}: {
  onContinue: () => void
  onClose: () => void
}) {
  const still = usePrefersReducedMotion()

  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 2 }}>
      <button
        type="button"
        onClick={onClose}
        aria-label="閉じる"
        style={{ position: 'absolute', inset: 0, background: 'var(--bg-950)', opacity: 0.62 }}
      />
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label="卓を開くには"
        initial={{ y: still ? 0 : SHEET }}
        animate={{ y: 0 }}
        transition={{ duration: still ? 0 : 0.24, ease: [0.2, 0, 0, 1] }}
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          padding: '16px 28px calc(var(--safe-bottom) + 8px)',
          background: 'var(--bg-800)',
          borderRadius: '28px 28px 0 0',
          boxShadow: '0 -1px 0 rgba(246, 244, 238, 0.06)',
        }}
      >
        <div
          style={{
            width: 40,
            height: 4,
            margin: '0 auto',
            borderRadius: 2,
            background: 'var(--fg)',
            opacity: 0.16,
          }}
        />
        <div style={{ marginTop: 38, fontSize: 22, fontWeight: 600, lineHeight: 1.32 }}>
          卓を開くには
        </div>
        <div
          style={{
            marginTop: 16,
            fontSize: 14,
            lineHeight: '28px',
            color: 'rgba(246, 244, 238, 0.8)',
          }}
        >
          この端末にパスキーを作ります。
          <br />
          友達は QR を読み取るだけで入れます。
        </div>
        <button
          type="button"
          onClick={onContinue}
          style={{
            marginTop: 24,
            width: '100%',
            height: 56,
            borderRadius: 28,
            background: 'var(--fg)',
            color: 'var(--ink-on-paper)',
            fontSize: 17,
            fontWeight: 600,
          }}
        >
          パスキーで続ける
        </button>
        <button
          type="button"
          onClick={onClose}
          style={{ marginTop: 8, width: '100%', height: 44, fontSize: 14, color: 'var(--muted)' }}
        >
          あとで
        </button>
      </motion.div>
    </div>
  )
}
