import type { CSSProperties, ReactNode } from 'react'

/**
 * The app's only button (design 01). `quiet` is the state it has before the
 * room is ready to start: the same shape, no accent. The press is neumorphic
 * and lives here alone among buttons (issue #64): `.pill` in app.css carries
 * the top light that goes out under the finger.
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
        left: 24,
        right: 24,
        height: 58,
        borderRadius: 29,
        background: quiet ? 'rgba(246,244,238,0.05)' : primary ? 'var(--fg)' : 'var(--bg-700)',
        border: quiet
          ? '1px solid rgba(246,244,238,0.12)'
          : primary
            ? 'none'
            : '1px solid rgba(246,244,238,0.45)',
        color: quiet ? 'var(--fg-50)' : primary ? 'var(--ink-on-paper)' : 'var(--fg)',
        fontSize: 17,
        letterSpacing: '0.04em',
        ...style,
      }}
    >
      {children}
    </button>
  )
}
