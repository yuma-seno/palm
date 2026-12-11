import { motion } from 'motion/react'
import { categoryName } from '../../game/hand'
import type { CategoryOdds } from '../../game/odds'

/** How many of the strongest categories the panel shows, and its cutoff. */
const SHOWN = 4
const FLOOR = 0.02

/**
 * The odds panel of the peek: what the hand is likely to become, strongest
 * first. It sits beside the cards, never above them — above is where the fold
 * gesture travels. It takes no pointer events, so the peek and the fold stay
 * the cards' own gestures.
 */
export function OddsPanel({ odds, peeking }: { odds: CategoryOdds[]; peeking: boolean }) {
  const shown = odds.filter((odd) => odd.probability >= FLOOR).slice(0, SHOWN)
  return (
    <motion.div
      animate={{ opacity: peeking ? 1 : 0 }}
      transition={{ duration: 0.12 }}
      style={{
        position: 'absolute',
        right: '5%',
        top: '68%',
        textAlign: 'right',
        pointerEvents: 'none',
        color: 'var(--ivory-50)',
        fontSize: 13,
        lineHeight: 1.9,
        letterSpacing: '0.06em',
      }}
    >
      {shown.map((odd) => (
        <div key={odd.category} style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <span style={{ color: 'var(--ivory-64)' }}>{categoryName(odd.category)}</span>
          <span className="num">{Math.round(odd.probability * 100)}%</span>
        </div>
      ))}
    </motion.div>
  )
}
