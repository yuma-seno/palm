import { useMemo, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { CardBack, CardFace } from '../ui/Card'
import { OddsPanel } from './OddsPanel'
import { thumb, x, HAND_CY } from '../ui/design'
import { usePrefersReducedMotion } from '../ui/usePrefersReducedMotion'
import { handOdds } from '../../game/odds'
import type { Card } from '../game'

const W = 96
const H = W * 1.44

/** Held: the cards come up out of the field, larger and face up. */
const PEEK = [
  { x: -1, y: 15, rotate: -8, scale: 118 / W },
  { x: 9, y: 9, rotate: 6, scale: 118 / W },
]
const REST = [
  { x: 0, y: 0, rotate: -7, scale: 1 },
  { x: 0, y: 0, rotate: 7, scale: 1 },
]

/**
 * Your two cards: pressed to see them, carried up to fold (spec §4, 07 and §5).
 * Neither hands the screen a button — the gesture is the thing.
 */
export function Hand({
  cards,
  community,
  folded,
  dimmed,
  onPeek,
  onFold,
}: {
  cards: Card[]
  community: Card[]
  folded: boolean
  dimmed: boolean
  onPeek: (peeking: boolean) => void
  onFold: () => void
}) {
  const [peeking, setPeeking] = useState(false)
  // The odds are sampled on the first peek and recomputed on each new street
  // after that — never on the render that only dealt the street out, which the
  // player may not be looking at. The memo is keyed by the cards themselves.
  const [peekedOnce, setPeekedOnce] = useState(false)
  const key = [...cards, ...community].map((card) => `${card.rank}${card.suit}`).join('')
  const odds = useMemo(() => (peekedOnce ? handOdds(cards, community) : []), [key, peekedOnce])
  // Lifting a card is the one movement rule 6 replaces; the face still comes
  // in on a 120ms crossfade, so pressing is as legible as it was.
  const still = usePrefersReducedMotion()
  const origin = useRef<number | null>(null)
  const folded$ = useRef(false)
  folded$.current = folded

  const start = (event: React.PointerEvent) => {
    if (folded) return
    event.currentTarget.setPointerCapture(event.pointerId)
    origin.current = event.clientY
    setPeeking(true)
    setPeekedOnce(true)
    onPeek(true)
  }

  const move = (event: React.PointerEvent) => {
    if (origin.current === null || folded$.current) return
    // Upward travel is a fold; staying put is a peek. The threshold is far
    // enough that a thumb resting on the cards never folds them by accident.
    if (origin.current - event.clientY > 44) {
      origin.current = null
      setPeeking(false)
      onPeek(false)
      onFold()
    }
  }

  const end = () => {
    origin.current = null
    setPeeking(false)
    onPeek(false)
  }

  const target = (index: number) => {
    if (folded) {
      if (still) return { ...REST[index], opacity: 0 }
      return { y: -320, rotate: index === 0 ? -22 : 20, scale: 1, opacity: 0 }
    }
    if (peeking && !still) return { ...PEEK[index], opacity: 1 }
    return { ...REST[index], opacity: 1 }
  }

  return (
    <div
      className="gesture"
      style={{
        position: 'absolute',
        left: x(84),
        top: thumb(HAND_CY),
        width: W,
        height: H,
        marginTop: -H / 2,
      }}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <OddsPanel odds={odds} peeking={peeking} />
      {cards.map((card, index) => (
        <motion.div
          key={index}
          animate={target(index)}
          transition={{
            duration: still ? 0.12 : folded ? 0.22 : peeking ? 0.24 : 0.18,
            ease: folded ? [0.4, 0, 0.7, 0.2] : [0.2, 0, 0, 1],
          }}
          style={{ position: 'absolute', left: index * 84, top: 0, width: W, height: H }}
        >
          <motion.div
            animate={{ opacity: peeking ? 0 : 1 }}
            transition={{ duration: 0.12 }}
            style={{ position: 'absolute', inset: 0 }}
          >
            <CardBack width={W} dim={dimmed && !peeking ? 0.45 : 1} />
          </motion.div>
          <motion.div
            animate={{ opacity: peeking ? 1 : 0 }}
            transition={{ duration: 0.12 }}
            style={{ position: 'absolute', inset: 0 }}
          >
            <CardFace rank={card.rank} suit={card.suit} width={W} />
          </motion.div>
        </motion.div>
      ))}
    </div>
  )
}
