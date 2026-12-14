import { useTranslation } from 'react-i18next'
import { RowButton } from './RowButton'
import { u, y } from '../ui/design'

/**
 * Where the sheet starts, in design px: under everything a hand leaves on the two
 * screens it is drawn on — the seat's own cards reach 645 at the showdown's 148,
 * and the table's row of actions ends at 528.
 */
const TOP = 646

/**
 * The cleaned-out seat — the one question a seat with no chips on it is asked: buy back in, or
 * give the seat up.
 *
 * It takes the bottom of the screen rather than all of it, because the hand that
 * cleaned the seat out is worth reading: the result, the board and the cards the
 * seat lost with stay above it, and what it covers is the band the seat would
 * wait in — which is not this seat's, since nothing is dealt to it.
 *
 * The two answers are one row, as a turn's actions are: they are two answers to
 * one question, not a list of things to do one after another. Both are one press
 * — the question has already been asked, and this screen is only its wording.
 */
export function BustedSheet({
  onRevive,
  onLeave,
}: {
  /** Take the room's stack again, and wait for the big blind to come round. */
  onRevive: () => void
  /** Give the seat up: it goes back to the table for somebody else. */
  onLeave: () => void
}) {
  const { t } = useTranslation()
  return (
    <>
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(TOP),
          bottom: 0,
          background: 'var(--bg-950)',
          borderTopLeftRadius: u(24),
          borderTopRightRadius: u(24),
          borderTop: '1px solid rgba(242, 240, 234, 0.08)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(TOP + 18),
          textAlign: 'center',
          fontSize: u(17),
          fontWeight: 600,
          letterSpacing: '0.06em',
        }}
      >
        {t('busted.title')}
      </div>
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(TOP + 52),
          textAlign: 'center',
          fontSize: u(13),
          color: 'var(--muted)',
        }}
      >
        {t('busted.kept')}
      </div>
      <div
        style={{
          position: 'absolute',
          left: u(24),
          right: u(24),
          top: y(TOP + 88),
          display: 'flex',
          gap: u(12),
        }}
      >
        <RowButton label={t('busted.revive')} fontSize={15} tone="fill" onPress={onRevive} />
        <RowButton label={t('busted.leave')} fontSize={15} onPress={onLeave} />
      </div>
    </>
  )
}
