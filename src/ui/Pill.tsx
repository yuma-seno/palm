import type { CSSProperties, ReactNode } from 'react'

/**
 * The app's only button (design 01). `quiet` is the state it has before the
 * room is ready to start: the same shape, no brass.
 */
export function Pill({
  children,
  onPress,
  quiet = false,
  disabled = false,
  style,
}: {
  children: ReactNode
  onPress: () => void
  quiet?: boolean
  disabled?: boolean
  style?: CSSProperties
}) {
  return (
    <button
      type="button"
      onClick={onPress}
      disabled={disabled}
      style={{
        position: 'absolute',
        left: 24,
        right: 24,
        height: 58,
        borderRadius: 29,
        background: quiet ? 'rgba(242,237,223,0.05)' : 'var(--felt-700)',
        border: `1px solid ${
          quiet ? 'rgba(242,237,223,0.12)' : 'rgba(224,174,85,0.45)'
        }`,
        color: quiet ? 'var(--ivory-50)' : 'var(--ivory)',
        fontSize: 17,
        letterSpacing: '0.04em',
        ...style,
      }}
    >
      {children}
    </button>
  )
}
