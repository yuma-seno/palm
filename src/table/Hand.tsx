import { useState } from 'react'
import { CardBack, CardFace } from '../ui/Card'
import { y } from '../ui/design'
import { usePrefersReducedMotion } from '../ui/usePrefersReducedMotion'
import type { Card } from '../game'
import { CARD_STEP, CARD_W, CARDS_W } from './Cards'

/** The card, and the pair's own measurements, come from the shared row. */
const W = CARD_W
const STEP = CARD_STEP
const TOTAL = CARDS_W

/** How far the hand slides over while a thumb is on it, in px. */
export const LIFT = 55

/** How long the pair takes to slide over, and a face to turn, in ms. */
const SLIDE = 160
const TURN = 120

/** Where the middle of the hand sits, in design px from the top. */
const HAND_CY = 712

/**
 * Your two cards, side by side and named in the corner they are read from.
 *
 * Pressing one turns them over and slides the pair to the right — the odds take
 * the room that opens on the left — and lifting the thumb turns them back. That
 * is the whole of the hand's own behaviour: folding is a button now, on the row
 * above, so nothing here can fold a hand by accident (designs/111, rule 5:
 * everything is a press, and the only drag is the raise's amount).
 *
 * The turn and the slide are CSS transitions on plain style, not an animation
 * library's: a card that is face-down must be face-down on the first paint,
 * whatever the browser decides to do with a script-driven keyframe.
 */
export function Hand({
  cards,
  folded,
  dimmed,
  onPeek,
  fixed,
}: {
  cards: Card[]
  folded: boolean
  dimmed: boolean
  onPeek: (peeking: boolean) => void
  /** Dev gallery only: hold the lifted state open without a thumb. */
  fixed?: boolean
}) {
  const [holding, setHolding] = useState(false)
  const peeking = fixed === true || holding
  const still = usePrefersReducedMotion()

  if (folded) {
    return (
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(HAND_CY - 10),
          textAlign: 'center',
          fontSize: 13,
          letterSpacing: '0.18em',
          textIndent: '0.18em',
          color: 'var(--fg-50)',
        }}
      >
        フォールド
      </div>
    )
  }

  const down = (event: React.PointerEvent) => {
    event.currentTarget.setPointerCapture(event.pointerId)
    setHolding(true)
    onPeek(true)
  }

  const up = () => {
    setHolding(false)
    onPeek(false)
  }

  const turn = still ? undefined : `opacity ${TURN}ms linear`

  return (
    <div
      className="gesture"
      onPointerDown={down}
      onPointerUp={up}
      onPointerCancel={up}
      style={{
        position: 'absolute',
        left: '50%',
        // The pair slides over to make room for the odds; the transition is the
        // same one the faces turn on, so the screen moves as one thing.
        marginLeft: -TOTAL / 2 + (peeking ? LIFT : 0),
        transition: still ? undefined : `margin-left ${SLIDE}ms cubic-bezier(0.2, 0, 0, 1)`,
        top: y(HAND_CY - (W * 1.44) / 2),
        width: TOTAL,
        height: W * 1.44,
      }}
    >
      {cards.map((card, index) => (
        // The shadow makes one card sit on the other: two paper faces meeting
        // edge to edge are one white shape (designs/111, rule 3).
        <div
          key={index}
          style={{
            position: 'absolute',
            left: index * STEP,
            top: 0,
            width: W,
            height: W * 1.44,
            filter: 'drop-shadow(0 8px 18px rgba(0, 0, 0, 0.55))',
          }}
        >
          <div style={{ position: 'absolute', inset: 0, opacity: peeking ? 0 : 1, transition: turn }}>
            <CardBack width={W} dim={dimmed ? 0.45 : 1} />
          </div>
          <div style={{ position: 'absolute', inset: 0, opacity: peeking ? 1 : 0, transition: turn }}>
            <CardFace rank={card.rank} suit={card.suit} width={W} />
          </div>
        </div>
      ))}
    </div>
  )
}
