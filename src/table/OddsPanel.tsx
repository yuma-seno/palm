import { motion } from 'motion/react'
import { categoryName } from '../../game/hand'
import { thumb, HAND_CY } from '../ui/design'
import type { CategoryOdds } from '../../game/odds'

/** How many of the strongest categories the panel shows, and its cutoff. */
const SHOWN = 4
const FLOOR = 0.02

/**
 * What the hand is likely to become, read while the cards are held. It sits in
 * the felt to the right of the hand: the cards under the thumb are the peek,
 * and the felt above them is where the fold gesture travels. It takes no
 * pointer events, so neither gesture is the panel's.
 *
 * The position is the screen's, not the hand's — the hand's own box is one card
 * wide, and the panel beside it is wider than that.
 */
export function OddsPanel({ odds, peeking }: { odds: CategoryOdds[]; peeking: boolean }) {
  const shown = odds.filter((odd) => odd.probability >= FLOOR).slice(0, SHOWN)
  return (
    <motion.div
      animate={{ opacity: peeking ? 1 : 0 }}
      transition={{ duration: 0.12 }}
      style={{
        position: 'absolute',
        right: 6,
        top: thumb(HAND_CY - 52),
        textAlign: 'right',
        pointerEvents: 'none',
        whiteSpace: 'nowrap',
        color: 'var(--ivory-50)',
        fontSize: 11,
        lineHeight: 1.8,
        letterSpacing: '0.04em',
      }}
    >
      {shown.map((odd) => (
        <div key={odd.category} style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
          <span style={{ color: 'var(--ivory-64)' }}>{categoryName(odd.category)}</span>
          <span className="num">{Math.round(odd.probability * 100)}%</span>
        </div>
      ))}
    </motion.div>
  )
}
