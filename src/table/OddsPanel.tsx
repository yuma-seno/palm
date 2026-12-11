import { motion } from 'motion/react'
import { categoryName } from '../../game/hand'
import { thumb, x, HAND_CY } from '../ui/design'
import type { CategoryOdds } from '../../game/odds'

/** How many of the strongest categories the panel shows, and its cutoff. */
const SHOWN = 4
const FLOOR = 0.02

/**
 * Where a lifted hand ends, measured from the hand's own left edge: the second
 * card sits 84px along, and the lift widens it from 112 to 132 and carries it
 * 9px right — 84 + 112 + 10 + 9 = 215px past `x(64)`. Everything to the right
 * of that is the felt the panel may use: about 105px on the design's 390, and
 * less on a narrower screen. That is narrower than a category name, so a name
 * wraps rather than running onto the cards.
 */
const CARDS_RIGHT = `calc(${x(64)} + 215px)`

/**
 * What the hand is likely to become, read while the cards are held. It sits in
 * the felt to the right of the hand: the cards under the thumb are the peek,
 * and the felt above them is where the fold gesture travels. It takes no
 * pointer events, so neither gesture is the panel's.
 *
 * Its edges are the screen's, not the hand's — the hand's own box is one card
 * wide, and the panel beside it starts where the lifted cards end.
 */
export function OddsPanel({ odds, peeking }: { odds: CategoryOdds[]; peeking: boolean }) {
  const shown = odds.filter((odd) => odd.probability >= FLOOR).slice(0, SHOWN)
  return (
    <motion.div
      animate={{ opacity: peeking ? 1 : 0 }}
      transition={{ duration: 0.12 }}
      style={{
        position: 'absolute',
        left: CARDS_RIGHT,
        right: 6,
        top: thumb(HAND_CY - 52),
        textAlign: 'right',
        pointerEvents: 'none',
        color: 'var(--fg-64)',
        fontSize: 11,
        lineHeight: 1.8,
        letterSpacing: '0.04em',
      }}
    >
      {shown.map((odd) => (
        <div key={odd.category} style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
          {/* `min-width: 0` is what lets this shrink below its text, so a long
              name breaks into the column and keeps the row right-aligned; the
              percentage beside it never narrows. */}
          <span style={{ color: 'var(--fg-50)', minWidth: 0 }}>
            {categoryName(odd.category)}
          </span>
          {/* A category the hand already holds is not a chance: a percentage
              beside it reads as though the hand were still to come, so it is
              named as held instead. */}
          {odd.made ? (
            <span style={{ flexShrink: 0 }}>成立中</span>
          ) : (
            <span className="num" style={{ flexShrink: 0 }}>
              {Math.round(odd.probability * 100)}%
            </span>
          )}
        </div>
      ))}
    </motion.div>
  )
}
