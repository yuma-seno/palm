import type { CSSProperties } from 'react'
import { CARD_RATIO, SLOTS, USED_LIFT } from '../dealerBoard'
import type { Card } from '../game'
import { CardFace } from './Card'

/**
 * The row of five in the room it is given: the card's width, and the distance
 * from one slot's left edge to the next (designs/142 §1). The room is what the
 * two margins leave, so the card is what the four gaps leave of that, split five
 * ways — a 390 phone gives 62, a 360 one 56.7.
 */
export function rowOf(room: number, gap: number): { card: number; step: number } {
  const card = (room - gap * (SLOTS - 1)) / SLOTS
  return { card, step: card + gap }
}

/**
 * The board, drawn one way everywhere it appears: five slots from the first
 * street, so the row never moves as the cards come, and the cards a hand used
 * standing out of it.
 *
 * A design px is a share of the box it is drawn on — the dealer's landscape one,
 * a phone's screen — and those boxes have no common scale, so each screen places
 * the row itself. Position and width have to come from one measure: placed by a
 * share of the screen and sized in px, a row's air collapses as it narrows.
 */
export function Board({
  cards,
  used = [],
  width,
  top,
  place,
}: {
  /** The board as far as it has been opened; the slots after it are dashed. */
  cards: readonly Card[]
  /** The slots a hand used, as indices into `cards`; those stand out of the row. */
  used?: readonly number[]
  /** The width of one card, in the measure `place` places it in. */
  width: number
  top: string
  /** The left edge of the slot `index` from the left, as the screen measures it. */
  place: (index: number) => string
}) {
  return (
    <>
      {Array.from({ length: SLOTS }, (_, index) => {
        const card = cards[index]
        const at: CSSProperties = { position: 'absolute', left: place(index), top }
        if (card === undefined) {
          // The slot a card will take: the card's own box, dashed, so the row is
          // the same height before the flop as after the river.
          return (
            <div
              key={index}
              style={{
                ...at,
                width,
                height: width * CARD_RATIO,
                borderRadius: width * 0.11,
                border: '1px dashed rgba(246, 244, 238, 0.16)',
              }}
            />
          )
        }
        return (
          <div
            key={index}
            style={{
              ...at,
              transform: used.includes(index) ? `translateY(-${USED_LIFT}px)` : undefined,
            }}
          >
            <CardFace rank={card.rank} suit={card.suit} width={width} />
          </div>
        )
      })}
    </>
  )
}
