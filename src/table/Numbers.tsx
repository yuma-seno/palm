import { useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { CSSProperties } from 'react'
import { useUnit } from '../ui/Stage'
import { u, x, y } from '../ui/design'
import { useCountUp } from '../ui/countUp'
import { BAND, fitTier, formatCompact, TIERS } from './numbers'

/**
 * The bet and the stack, the biggest thing on the screen (designs/111,
 * palm-table). They share one band: the bet at the left in the accent — it is the number
 * the hand turns on — and the stack at the right, which the seats across the
 * table read from your phone.
 *
 * The two numbers share a top rather than a line (rule 17): a 132 over a 60 is
 * only aligned if what is aligned is the top of the digits, since nothing else
 * about two sizes of type lines up. Both are measured from their cap (`.cap`),
 * so the size a number comes down to cannot move it.
 *
 * A number that grows a digit comes down a tier rather than running into the
 * other, and the tier is chosen from the width the two would take rather than
 * from laying them out first: the band's top is fixed, so a bigger stack never
 * moves anything below it.
 */
export function Numbers({
  bet,
  stack,
  arrive,
}: {
  bet: number
  stack: number
  /**
   * How the bet arrives, when it is the blind this seat posted: it comes forward
   * with the chips and lands as they do (`blindStyle`). Undefined for a seat
   * that posted nothing, and when the phone has asked for no movement.
   */
  arrive?: CSSProperties
}) {
  const { t, i18n } = useTranslation()
  // The two numbers travel to what the room now holds rather than being
  // replaced by it: a call is chips out of the stack and into the bet, and the
  // figures are the only place that is said (issue #226).
  const shownBet = useCountUp(bet)
  const shownStack = useCountUp(stack)
  // The tier is chosen from the figures the room sent, not from the ones
  // counting towards them: a size that changed with every frame would make the
  // band breathe, and nothing below it is allowed to move.
  const betText = formatCompact(bet, i18n.language)
  const stackText = formatCompact(stack, i18n.language)
  const band = useRef<HTMLDivElement>(null)
  // The band's room in design px: the tiers are the design's sizes, so what the
  // two numbers are fitted into has to be measured in the same unit. It is the
  // element's own width rather than its bounding box, which a screen turned
  // inside a landscape glass would report the wrong way round.
  const unit = useUnit()
  const [room, setRoom] = useState(342)

  useLayoutEffect(() => {
    const measured = band.current?.offsetWidth
    if (measured !== undefined && measured > 0) setRoom(measured / unit)
  }, [unit])

  const tier = fitTier(betText, stackText, room)
  const size = TIERS[tier]
  // A bet of nothing is not a bet — there is nothing out there to fold to — so
  // it is drawn in paper at 45%. Whether it is this seat's turn does not touch
  // it: the chips in front of you are in front of you while you wait, and an
  // accent coming and going on the turn would be the number moving (rule 15).
  const nothing = bet === 0

  return (
    <div style={{ position: 'absolute', left: x(24), right: x(24), top: y(BAND.label) }}>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <span className="cap" style={label}>
          {t('table.betLabel')}
        </span>
        <span className="cap" style={label}>
          {t('table.stackLabel')}
        </span>
      </div>
      <div
        ref={band}
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          marginTop: u(BAND.gap),
        }}
      >
        <span
          className="num cap"
          style={{
            fontSize: u(size.bet),
            lineHeight: 1,
            // The accent is a bet: a bet of nothing is paper, and a dim one at that.
            color: nothing ? 'var(--fg)' : 'var(--acc)',
            opacity: nothing ? 0.45 : 1,
            ...arrive,
          }}
        >
          {formatCompact(shownBet, i18n.language)}
        </span>
        <span className="num cap" style={{ fontSize: u(size.stack), lineHeight: 1 }}>
          {formatCompact(shownStack, i18n.language)}
        </span>
      </div>
    </div>
  )
}

const label = {
  fontSize: u(15),
  fontWeight: 600,
  letterSpacing: '0.12em',
  color: 'var(--fg-50)',
} as const
