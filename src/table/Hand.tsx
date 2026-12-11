import { useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { CardBack, CardFace } from '../ui/Card'
import { thumb, x, HAND_CY } from '../ui/design'
import { usePrefersReducedMotion } from '../ui/usePrefersReducedMotion'
import { vibrate } from '../haptics'
import { foldArmed } from './foldThreshold'
import type { Card } from '../game'

/**
 * The two cards are the other thing a seat shows the table: at 112 they read
 * from across it, and the lift takes them to 132. The fan starts at 64 rather
 * than the mock-up's 84, which was measured for 96: at 112 the second card
 * reaches the call chips' band on a 375-wide phone instead.
 */
const W = 112
const H = W * 1.44

/** Held: the cards come up out of the field, larger and face up. */
const PEEK = [
  { x: -1, y: 15, rotate: -8, scale: 132 / W },
  { x: 9, y: 9, rotate: 6, scale: 132 / W },
]
const REST = [
  { x: 0, y: 0, rotate: -7, scale: 1 },
  { x: 0, y: 0, rotate: 7, scale: 1 },
]

/** How far the cards ride the finger before the ride is capped, in px. */
const RIDE = 150
/** The gallery's fixed armed carry holds the cards this far up. */
const ARMED_LIFT = 120

/**
 * Your two cards: pressed to see them, carried up to fold (spec §4, 07 and §5).
 * Neither hands the screen a button — the gesture is the thing.
 *
 * Crossing the fold threshold does not commit (issue #67): it only arms the
 * fold — the word shows and the cards ride the finger — and the commit waits
 * for the finger to lift. Released short of the line, the carry comes back.
 */
export function Hand({
  cards,
  folded,
  dimmed,
  onPeek,
  onFold,
  peek: fixedPeek,
  arm: fixedArm,
}: {
  cards: Card[]
  folded: boolean
  dimmed: boolean
  onPeek: (peeking: boolean) => void
  onFold: () => void
  /** Dev gallery only: hold the lifted state open without a gesture. */
  peek?: boolean
  /** Dev gallery only: hold the armed fold carry open without a gesture. */
  arm?: boolean
}) {
  const [holding, setHolding] = useState(false)
  const [armed, setArmed] = useState(false)
  const [riding, setRiding] = useState(0)
  // A fixed state (the dev gallery) is a picture, not a movement: it shows the
  // lifted arrangement even when reduced motion would keep the cards in place.
  const peeking = fixedPeek ?? fixedArm ?? holding
  // Lifting a card is the one movement rule 6 replaces; the face still comes
  // in on a 120ms crossfade, so pressing is as legible as it was.
  const still = usePrefersReducedMotion()
  const armed$ = useRef(false)
  const armedNow = fixedArm ?? armed
  // The fixed armed carry holds the cards partway up the finger's line.
  const ride = fixedArm ? ARMED_LIFT : riding
  const origin = useRef<number | null>(null)
  const folded$ = useRef(false)
  folded$.current = folded

  // After a fold the ride is spent; a dealt hand starts from the felt again.
  useEffect(() => {
    if (!folded) setRiding(0)
  }, [folded])

  const start = (event: React.PointerEvent) => {
    if (folded) return
    event.currentTarget.setPointerCapture(event.pointerId)
    origin.current = event.clientY
    armed$.current = false
    setArmed(false)
    setRiding(0)
    setHolding(true)
    onPeek(true)
  }

  const move = (event: React.PointerEvent) => {
    if (origin.current === null || folded$.current) return
    // Upward travel is a fold carry; staying put is a peek. The threshold is
    // far enough that a thumb resting on the cards never folds them by
    // accident, and passing it only arms — release makes the decision.
    const travel = origin.current - event.clientY
    const past = foldArmed(travel)
    if (past && !armed$.current) {
      // A light tap says the line is crossed; the heavy beat and the flip stay
      // with the commit itself.
      vibrate('light')
    }
    armed$.current = past
    setArmed(past)
    if (travel > 0) setRiding(Math.min(travel, RIDE))
  }

  const settle = (commit: boolean) => {
    // A cancelled pointer never commits: only a lifted finger past the line does.
    const decided = commit && origin.current !== null && armed$.current && !folded$.current
    origin.current = null
    armed$.current = false
    setArmed(false)
    setHolding(false)
    onPeek(false)
    if (decided) {
      // The ride eases out with the fold itself; resetting it here would snap.
      onFold()
    } else {
      setRiding(0)
    }
  }

  const target = (index: number) => {
    if (folded) {
      if (still) return { ...REST[index], opacity: 0 }
      return { y: -320, rotate: index === 0 ? -22 : 20, scale: 1, opacity: 0 }
    }
    if (peeking && (!still || fixedPeek !== undefined || fixedArm !== undefined))
      return { ...PEEK[index], opacity: 1 }
    return { ...REST[index], opacity: 1 }
  }

  return (
    <div
      className="gesture"
      style={{
        position: 'absolute',
        left: x(64),
        top: thumb(HAND_CY),
        width: W,
        height: H,
        marginTop: -H / 2,
      }}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={() => settle(true)}
      onPointerCancel={() => settle(false)}
    >
      <motion.div
        animate={{ y: folded ? 0 : ride }}
        transition={{
          duration: folded ? 0.22 : still ? 0 : 0.16,
          ease: [0.2, 0, 0, 1],
        }}
        style={{ position: 'absolute', inset: 0 }}
      >
        {/* The word rides with the cards: it sits a fixed distance above the
            card tops, so crossing the line always shows it, never under them. */}
        {armedNow && (
          <div
            style={{
              position: 'absolute',
              left: 0,
              width: 180,
              top: -64,
              textAlign: 'center',
              fontSize: 34,
              color: 'var(--acc)',
              whiteSpace: 'nowrap',
            }}
          >
            フォールド
          </div>
        )}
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
      </motion.div>

      {/* Folded, the cards leave the field and the word takes their place. The
          cards alone said it only while they were flying; from the next seat
          the empty felt of a folded player has to say it for the rest of the
          hand, so the word stays where the cards were. */}
      {folded && (
        <div
          style={{
            position: 'absolute',
            left: W / 2,
            top: H / 2,
            transform: 'translate(-50%,-50%)',
            fontSize: 34,
            letterSpacing: '0.06em',
            whiteSpace: 'nowrap',
            color: 'var(--fg)',
          }}
        >
          フォールド
        </div>
      )}
    </div>
  )
}
