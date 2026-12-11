import { useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { x, y } from '../ui/design'
import { BAND, fitTier, formatCompact, TIERS } from './numbers'

/**
 * The bet and the stack, the biggest thing on the screen (designs/111,
 * palm-table). They share one band: the bet at the left in 朱 — it is the number
 * the hand turns on — and the stack at the right, which the seats across the
 * table read from your phone.
 *
 * A number that grows a digit comes down a tier rather than running into the
 * other, and the tier is chosen from the width the two would take rather than
 * from laying them out first: the band's height and baseline are fixed, so a
 * bigger stack never moves anything below it.
 */
export function Numbers({
  bet,
  stack,
  dim,
  arrive,
}: {
  bet: number
  stack: number
  /**
   * A number that is not yours to move yet: the bet goes dark 朱 and the stack
   * greys, which is the whole of what the wait state changes up here.
   */
  dim: boolean
  /**
   * How the bet arrives, when it is the blind this seat posted: it comes forward
   * with the chips and lands as they do (`blindStyle`). Undefined for a seat
   * that posted nothing, and when the phone has asked for no movement.
   */
  arrive?: CSSProperties
}) {
  const betText = formatCompact(bet)
  const stackText = formatCompact(stack)
  const band = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState(342)

  useLayoutEffect(() => {
    const measured = band.current?.getBoundingClientRect().width
    if (measured !== undefined && measured > 0) setRoom(measured)
  }, [])

  const tier = fitTier(betText, stackText, room)
  const size = TIERS[tier]

  return (
    <div style={{ position: 'absolute', left: x(24), right: x(24), top: y(BAND.label) }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', lineHeight: 1 }}>
        <span style={label}>ベット</span>
        <span style={label}>スタック</span>
      </div>
      {/* One row, two baselines: the numbers are different sizes and sit on the
          same line, which is the only alignment a bet and a stack have. */}
      <div
        ref={band}
        style={{
          display: 'flex',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          height: BAND.baseline - BAND.label - 11,
          marginTop: 8,
          opacity: dim ? 0.45 : 1,
        }}
      >
        <span
          className="num"
          style={{ fontSize: size.bet, lineHeight: 1, color: 'var(--acc)', ...arrive }}
        >
          {betText}
        </span>
        <span className="num" style={{ fontSize: size.stack, lineHeight: 1 }}>
          {stackText}
        </span>
      </div>
    </div>
  )
}

const label = {
  fontSize: 11,
  fontWeight: 500,
  letterSpacing: '0.12em',
  color: 'var(--muted)',
} as const
