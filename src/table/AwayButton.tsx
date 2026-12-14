import { useTranslation } from 'react-i18next'
import { u, x, y } from '../ui/design'
import { usePrefersReducedMotion } from '../ui/usePrefersReducedMotion'

/**
 * Away / back at the right end of the badge row (designs/134, palm-away-states).
 *
 * Only a button that can be pressed is drawn at full strength: a seat holding a
 * hand is refused by the room, so it sits at 40% and says so before it is
 * pressed. Coming back is always allowed, which is why the way back is never dimmed. The
 * control is not on the screen at all while the cards are lifted or the move
 * sheet is open, and it leaves by fading rather than vanishing, so what was under
 * the thumb is not a hole (120ms; immediately when the phone asks for less
 * motion).
 */
export function AwayButton({
  away,
  canAway,
  hidden = false,
  onPress,
}: {
  away: boolean
  /** Whether the room would take a step away now: false while this seat holds a hand. */
  canAway: boolean
  /** Off the screen: the cards are lifted, or the move sheet is open. */
  hidden?: boolean
  onPress: (away: boolean) => void
}) {
  const { t } = useTranslation()
  const still = usePrefersReducedMotion()
  const disabled = !away && !canAway
  return (
    <button
      type="button"
      disabled={disabled}
      aria-hidden={hidden}
      tabIndex={hidden ? -1 : undefined}
      onClick={() => onPress(!away)}
      style={{
        position: 'absolute',
        right: x(24),
        top: y(74),
        height: u(36),
        padding: `0 ${u(16)}`,
        borderRadius: u(18),
        background: 'var(--bg-800)',
        border: `1px solid rgba(246, 244, 238, ${away ? 0.45 : 0.18})`,
        fontSize: u(13),
        fontWeight: away ? 600 : 500,
        letterSpacing: '0.04em',
        color: disabled ? 'var(--muted)' : 'var(--fg)',
        opacity: hidden ? 0 : disabled ? 0.4 : 1,
        pointerEvents: hidden ? 'none' : undefined,
        cursor: disabled ? 'default' : 'pointer',
        transition: still ? 'none' : 'opacity 120ms var(--ease-out)',
      }}
    >
      {away ? t('away.back') : t('away.away')}
    </button>
  )
}
