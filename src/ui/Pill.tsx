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
  paper = false,
  disabled = false,
  style,
}: {
  children: ReactNode
  onPress: () => void
  quiet?: boolean
  /** The one action a screen is asking for: paper, with the ground's ink on it. */
  paper?: boolean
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
        background: paper ? 'var(--fg)' : quiet ? 'rgba(241,241,239,0.05)' : 'var(--bg-700)',
        border: paper
          ? 'none'
          : `1px solid ${quiet ? 'rgba(241,241,239,0.12)' : 'rgba(241,241,239,0.45)'}`,
        color: paper ? 'var(--bg-950)' : quiet ? 'var(--fg-50)' : 'var(--fg)',
        fontSize: 17,
        letterSpacing: '0.04em',
        ...style,
      }}
    >
      {children}
    </button>
  )
}
