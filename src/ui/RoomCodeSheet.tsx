import { useTranslation } from 'react-i18next'
import { u, t } from './design'
import { useState } from 'react'
import { motion } from 'motion/react'
import { path } from '../routes'
import { Qr } from './Qr'
import { useSheetDismiss } from './useSheetDismiss'

/**
 * Calling a friend in — what a room's code opens (designs/144).
 *
 * The waiting screen draws the code and the QR itself (`RoomInvite`), and the
 * chooser still shows the code as type. This is what either of them opens: the
 * QR at the size a camera across a room reads, the address under it, and the two
 * ways to pass it on — all of it under the thumb.
 *
 * The order is the order a friend needs it in: the QR largest, because a camera
 * 20cm away in a dark room is the one thing that has to work; the code under it,
 * for someone typing; the address for someone reading; and the ways to send it
 * last, where the thumb already is.
 *
 * Share is the paper button and copy the one under it: what a seated player does
 * with a link is send it in a message, and the platform's own sheet gets there in
 * one press. A browser without `share` would be left with no way to pass the link
 * on at all, so there copy takes the paper and share is not drawn.
 */
export function RoomCodeSheet({
  code,
  onClose,
  shareable,
}: {
  /** The room's own characters, as the room gave them. */
  code: string
  onClose: () => void
  /** Dev gallery only: draw the OS-share button this browser does not offer. */
  shareable?: boolean
}) {
  const { t: tr } = useTranslation()
  const { still, sheet, handle } = useSheetDismiss(onClose)
  const [copied, setCopied] = useState<'idle' | 'done' | 'failed'>('idle')
  const url = `${window.location.origin}${path.room(code)}`
  const data = { title: 'Palm Poker', text: tr('invite.shareText', { code }), url }
  const shares = shareable ?? platformShares(data)

  const share = () => {
    // The platform's sheet is the whole answer, and what happens in it is the
    // platform's: a cancel and a failure both come back as a rejected promise,
    // and neither is something this side of the sheet can act on or draw.
    void navigator.share(data).catch(() => undefined)
  }

  const copy = () => {
    // Nothing to write with (an insecure origin, a browser without the API) is a
    // failure like any other: a press that said nothing would look like a press
    // that worked.
    const written = navigator.clipboard?.writeText(url)
    if (written === undefined) {
      setCopied('failed')
      return
    }
    written.then(
      () => setCopied('done'),
      () => setCopied('failed'),
    )
  }

  return (
    // Fixed rather than absolute: `.screen` starts below the notch when the
    // safe-area top is spent there (designs/144 §7), and what dims the screen has
    // to cover the whole of it, not the part under the notch.
    <div style={{ position: 'fixed', inset: 0, zIndex: 2 }}>
      <button
        type="button"
        onClick={onClose}
        aria-label={tr('common.close')}
        style={{ position: 'absolute', inset: 0, background: 'var(--bg-950)', opacity: 0.62 }}
      />
      <motion.div
        {...sheet}
        role="dialog"
        aria-modal="true"
        aria-label={tr('invite.title')}
        initial={{ y: still ? '0%' : '100%' }}
        animate={{ y: '0%' }}
        transition={{ duration: still ? 0 : 0.24, ease: [0.2, 0, 0, 1] }}
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          padding: `${u(16)} ${u(24)} calc(var(--safe-bottom) + ${u(8)})`,
          background: 'var(--bg-800)',
          borderRadius: `${u(28)} ${u(28)} 0 0`,
          boxShadow: '0 -1px 0 rgba(246, 244, 238, 0.06)',
        }}
      >
        {/* The handle, and over it the strip the thumb catches it by: the bar is
            4px, and a 4px target is not one. The bar answers nothing itself, so
            the whole strip is the same target. */}
        <div {...handle} />
        <div
          style={{
            width: u(40),
            height: u(4),
            margin: '0 auto',
            borderRadius: u(2),
            background: 'var(--fg)',
            opacity: 0.16,
            pointerEvents: 'none',
          }}
        />
        <div style={{ marginTop: u(38), fontSize: t(22), fontWeight: 600, lineHeight: 1.32 }}>{tr('invite.title')}</div>
        {/* The paper the code is read off, and the quiet band it needs: `Qr` draws
            its own ink and no margin, so the 24 left round the 168 is the margin
            the camera needs — 4.1 modules at 29. The two sizes it is drawn at are
            `.room-code-qr` in app.css. */}
        <div
          className="room-code-qr"
          style={{
            width: 'var(--plate)',
            height: 'var(--plate)',
            marginTop: u(22),
            marginLeft: 'auto',
            marginRight: 'auto',
            borderRadius: u(20),
            background: 'var(--fg)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Qr text={url} size={168} />
        </div>
        <div
          className="num selectable"
          style={{
            marginTop: u(18),
            fontSize: t(34),
            lineHeight: 1.2,
            letterSpacing: '0.18em',
            // The letter-space is paid after the last character too, so centred
            // type leans left by half of it. The padding pays it back on the
            // left, which is what the dealer's own 64px code does not do.
            paddingLeft: '0.18em',
            textAlign: 'center',
          }}
        >
          {code}
        </div>
        {/* One line, and the scheme left off: what a reader needs is which room,
            and the address bar drops it for the same reason. The copy carries
            the whole address. */}
        <div
          style={{
            marginTop: u(10),
            fontSize: t(12),
            lineHeight: 1.5,
            color: 'var(--muted)',
            textAlign: 'center',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {url.replace(/^https?:\/\//, '')}
        </div>
        {shares && (
          <button type="button" onClick={share} style={{ ...BUTTON, marginTop: u(24), ...PAPER }}>
            {tr('invite.share')}
          </button>
        )}
        <button
          type="button"
          onClick={copy}
          style={{
            ...BUTTON,
            marginTop: shares ? 8 : 24,
            ...(shares ? QUIET : PAPER),
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {/* The same ink as the label: on the paper button it is the ink, and on
              the quiet one it is the paper — a mark that kept one colour would go
              out on one of them. */}
          {copied === 'done' && (
            <svg
              width="13"
              height="10"
              viewBox="0 0 13 10"
              aria-hidden="true"
              style={{ marginRight: u(9), overflow: 'visible' }}
            >
              <path
                d="M1 5 L5 9 L12 1"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
          {copied === 'failed'
            ? tr('invite.copyFailed')
            : copied === 'done'
              ? tr('invite.copied')
              : tr('invite.copy')}
        </button>
        <button
          type="button"
          onClick={onClose}
          style={{ width: '100%', height: u(44), marginTop: u(8), fontSize: t(14), color: 'var(--muted)' }}
        >
          {tr('common.close')}
        </button>
      </motion.div>
    </div>
  )
}

const BUTTON = { width: '100%', height: u(56), borderRadius: u(28), fontSize: t(17), fontWeight: 600 } as const
const PAPER = { background: 'var(--fg)', color: 'var(--ink-on-paper)' } as const
const QUIET = {
  background: 'var(--bg-700)',
  color: 'var(--fg)',
  border: '1px solid rgba(246,244,238,0.45)',
} as const

/**
 * Whether the platform can take this link into its own share sheet. A browser
 * with `share` but no `canShare` is old enough that `share` alone is the answer.
 */
function platformShares(data: ShareData): boolean {
  return typeof navigator.share === 'function' && (navigator.canShare?.(data) ?? true)
}
