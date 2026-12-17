import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CardBack, CardFace, cardHeight } from '../ui/Card'
import { useUnit } from '../ui/Stage'
import { DESIGN_W, fitBottom, u, y } from '../ui/design'
import { usePrefersReducedMotion } from '../ui/usePrefersReducedMotion'
import type { Card } from '../game'
import { DECK_CY, dealStyle, flipStyle, timings } from './motion'
import { handAt, ODDS } from './peek'

/** How long the pair takes to slide over, in ms. */
const SLIDE = 160

const rest = handAt(false)

/** Where the middle of the hand sits, in design px from the top. */
const HAND_CY = rest.top + cardHeight(rest.card) / 2

/** How far a dealt card falls: from the deck on the felt to the hand. */
const FALL = HAND_CY - DECK_CY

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
  const { t } = useTranslation()
  const [holding, setHolding] = useState(false)
  const peeking = fixed === true || holding
  const still = usePrefersReducedMotion()
  const m = timings(still)
  // The hand is laid out in design px and drawn at the frame's scale: the pair is
  // always the same share of the screen, whichever glass the screen is on.
  const unit = useUnit()
  const hand = handAt(peeking)

  if (folded) {
    return (
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(HAND_CY - 10),
          textAlign: 'center',
          fontSize: u(13),
          letterSpacing: '0.18em',
          textIndent: '0.18em',
          color: 'var(--fg-50)',
        }}
      >
        {t('table.folded')}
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
        marginLeft: u(hand.left - DESIGN_W / 2),
        transition: still ? undefined : `margin-left ${SLIDE}ms cubic-bezier(0.2, 0, 0, 1)`,
        // Lifted, the pair is drawn by the same clamp as the odds card beside it
        // — the design's place, or as high as a frame squarer than the design's
        // has to hold it with the air under it (#271) — so the two keep the
        // design's line. At rest it keeps the design's own place: the pair is a
        // touch surface, and brought up to the frame's bottom it would be drawn
        // over the row of answers, 42.8 of their 58 on a 3:2 frame, in the state
        // those buttons are pressed in.
        top: peeking
          ? `calc(${fitBottom(ODDS.top, ODDS.height)} + ${u(hand.top - ODDS.top)})`
          : y(hand.top),
        width: hand.total * unit,
        height: cardHeight(hand.card) * unit,
      }}
    >
      {cards.map((card, index) => (
        // The shadow makes one card sit on the other: two paper faces meeting
        // edge to edge are one white shape (designs/111, rule 3).
        <div
          key={index}
          style={{
            position: 'absolute',
            left: index * hand.step * unit,
            top: 0,
            width: hand.card * unit,
            height: cardHeight(hand.card) * unit,
            // The first card is the left one, and the left one is on top.
            zIndex: cards.length - index,
            filter: 'drop-shadow(0 8px 18px rgba(0, 0, 0, 0.55))',
            // The turn is seen from this far, in px: the card stands up as the
            // back goes rather than shrinking flat.
            perspective: u(900),
            ...(dealStyle(index, m, FALL) ?? {}),
          }}
        >
          <div style={flip.back}>
            <CardBack width={hand.card * unit} dim={dimmed ? 0.45 : 1} />
          </div>
          <div style={flip.face}>
            <CardFace rank={card.rank} suit={card.suit} width={hand.card * unit} />
          </div>
        </div>
      ))}
    </div>
  )
}
