import type { CSSProperties, ReactNode } from 'react'
import { u, t } from './design'

/** The button's own height, in design px: the room a screen has to leave it. */
export const PILL_HEIGHT = 58

/**
 * The app's only button (design 01). `quiet` is the state it has before the
 * room is ready to start: the same shape, no accent. The press is neumorphic
 * and lives here alone among buttons (issue #64): `.pill` in app.css carries
 * the top light that goes out under the finger.
 *
 * The button is the frame's, its word the reader's: 17 is the design's size and
 * is the largest the label is drawn at (`t()` in design.ts). A screen drawn
 * wholly in the frame's unit — the table's — passes the label's size in `style`
 * instead, because there the word is part of the picture.
 */
export function Pill({
  children,
  onPress,
  quiet = false,
  primary = false,
  disabled = false,
  style,
}: {
  children: ReactNode
  onPress: () => void
  quiet?: boolean
  /** The commit action on a screen that has one: paper, with the ink on it. */
  primary?: boolean
  disabled?: boolean
  style?: CSSProperties
}) {
  return (
    <button
      type="button"
      onClick={onPress}
      disabled={disabled}
      className="pill"
      style={{
        position: 'absolute',
        left: u(24),
        right: u(24),
        height: u(PILL_HEIGHT),
        borderRadius: u(29),
        background: quiet ? 'rgba(246,244,238,0.05)' : primary ? 'var(--fg)' : 'var(--bg-700)',
        border: quiet
          ? '1px solid rgba(246,244,238,0.12)'
          : primary
            ? 'none'
            : '1px solid rgba(246,244,238,0.45)',
        color: quiet ? 'var(--fg-50)' : primary ? 'var(--ink-on-paper)' : 'var(--fg)',
        fontSize: t(17),
        letterSpacing: '0.04em',
        ...style,
      }}
    >
      {children}
    </button>
  )
}
