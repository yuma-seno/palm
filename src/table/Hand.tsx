import { useState, useSyncExternalStore } from 'react'
import { CardBack, CardFace } from '../ui/Card'
import { DESIGN_W, y } from '../ui/design'
import { usePrefersReducedMotion } from '../ui/usePrefersReducedMotion'
import type { Card } from '../game'
import { DECK_CY, dealStyle, flipStyle, timings } from './motion'
import { handAt } from './peek'

/** How long the pair takes to slide over, in ms. */
const SLIDE = 160

const rest = handAt(false)

/** Where the middle of the hand sits, in design px from the top. */
const HAND_CY = rest.top + (rest.card * 1.44) / 2

/** How far a dealt card falls: from the deck on the felt to the hand. */
const FALL = HAND_CY - DECK_CY

/**
 * The glass, as it is now. The lifted pair is the room the odds card leaves, and
 * the odds card is a fixed 152 from a fixed 12 — so what is left is the screen's
 * own width, not the design's. A phone turned or a bar sliding away changes it,
 * and the pair has to sit in the room that is there rather than the room the
 * mock was drawn in.
 */
const subscribeWidth = (onChange: () => void) => {
  window.addEventListener('resize', onChange)
  window.addEventListener('orientationchange', onChange)
  return () => {
    window.removeEventListener('resize', onChange)
    window.removeEventListener('orientationchange', onChange)
  }
}

/**
 * The third answer is for a render with no window — a screen written out as
 * markup, as `Table.test.ts` does — where the design's own width is the only one
 * there is.
 */
const useViewportWidth = (): number =>
  useSyncExternalStore(subscribeWidth, () => window.innerWidth, () => DESIGN_W)

/**
 * Your two cards, side by side and named in the corner they are read from.
 *
 * The pair arrives the way the design deals it: each card comes straight down
 * from the middle of the table, in its own 120ms, one after the other
 * (palm-motion, strip B). Pressing one turns them over — the back folds away
 * over the card's top edge and the face is laid down in its place — and slides
 * the pair over to the odds card's right edge, which takes the room that opens
 * on the left; lifting the thumb turns them back. That is the whole of the hand's
 * own behaviour: folding is a button now, on the row above, so nothing here can
 * fold a hand by accident (designs/111, rule 5: everything is a press, and the
 * only drag is the raise's amount).
 *
 * The left card is the one on top (rule 18): the rank and the pip are read in the
 * bottom-right corner, and the card to the right would cover them.
 *
 * The timings are in `motion.ts` beside the rest of the spec, and `timings`
 * hands back zeroes instead when the phone asks for less movement — the cards
 * are then simply in the hand, face down, from the first paint. They are CSS
 * transitions and keyframes on plain style, not an animation library's: a card
 * that is face-down must be face-down on the first paint, whatever the browser
 * decides to do with a script-driven keyframe.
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
  const m = timings(still)
  const width = useViewportWidth()
  const hand = handAt(peeking, width)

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

  const flip = flipStyle(peeking, m.flip.half)

  return (
    <div
      className="gesture"
      onPointerDown={down}
      onPointerUp={up}
      onPointerCancel={up}
      style={{
        position: 'absolute',
        // The cards' own z-order (left over right) stays inside the hand: without
        // a stacking context of its own it escapes and paints the pair over the
        // raise sheet, which is laid down after the hand (issue #175).
        isolation: 'isolate',
        left: '50%',
        // The pair slides over to make room for the odds while the face turns,
        // in the same 160ms, so the screen moves as one thing.
        marginLeft: hand.left - width / 2,
        transition: still ? undefined : `margin-left ${SLIDE}ms cubic-bezier(0.2, 0, 0, 1)`,
        top: y(hand.top),
        width: hand.total,
        height: hand.card * 1.44,
      }}
    >
      {cards.map((card, index) => (
        // The shadow makes one card sit on the other: two paper faces meeting
        // edge to edge are one white shape (designs/111, rule 3).
        <div
          key={index}
          style={{
            position: 'absolute',
            left: index * hand.step,
            top: 0,
            width: hand.card,
            height: hand.card * 1.44,
            // The first card is the left one, and the left one is on top.
            zIndex: cards.length - index,
            filter: 'drop-shadow(0 8px 18px rgba(0, 0, 0, 0.55))',
            // The turn is seen from this far, in px: the card stands up as the
            // back goes rather than shrinking flat.
            perspective: 900,
            ...(dealStyle(index, m, FALL) ?? {}),
          }}
        >
          <div style={flip.back}>
            <CardBack width={hand.card} dim={dimmed ? 0.45 : 1} />
          </div>
          <div style={flip.face}>
            <CardFace rank={card.rank} suit={card.suit} width={hand.card} />
          </div>
        </div>
      ))}
    </div>
  )
}
