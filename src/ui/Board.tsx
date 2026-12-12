import type { CSSProperties } from 'react'
import { CARD_RATIO, SLOTS, USED_LIFT } from '../dealerBoard'
import type { Card } from '../game'
import { CardFace } from './Card'

/**
 * How wide one card in the row is: the room between the margins, less the air
 * between the five, split five ways (designs/142 §1). The row is measured on the
 * screen that draws it rather than fixed at the design's 62, which is the width
 * a 390 phone happens to give it: at 360 the five would run off the right edge.
 */
export function cardWidth(room: number, gap: number): number {
  return (room - gap * (SLOTS - 1)) / SLOTS
}

/**
 * The board, drawn one way everywhere it appears: five slots from the first
 * street, so the row never moves as the cards come, and the cards a hand used
 * standing out of it. The dealer's landscape screen and a player's phone place
 * the same row on different boxes — a design px is a share of one and of the
 * other — so each hands in its own measure and nothing else differs.
 *
 * The row is placed by its first slot: the width and the gap belong to the
 * board, not to the screen, so a board on either box is spaced the same.
 */
export function Board({
  cards,
  used = [],
  width,
  gap,
  left,
  top,
  unit,
}: {
  /** The board as far as it has been opened; the slots after it are dashed. */
  cards: readonly Card[]
  /** The slots a hand used, as indices into `cards`; those stand out of the row. */
  used?: readonly number[]
  width: number
  /** The clear space between two cards. */
  gap: number
  /** The first slot's inset from the left edge, in the screen's own design px. */
  left: number
  top: string
  /** How this screen measures a horizontal design px: `x` on a phone, the dealer's `bx`. */
  unit: (px: number) => string
}) {
  return (
    <>
      {Array.from({ length: SLOTS }, (_, index) => {
        const card = cards[index]
        const place: CSSProperties = {
          position: 'absolute',
          left: unit(left + index * (width + gap)),
          top,
        }
        if (card === undefined) {
          // The slot a card will take: the card's own box, dashed, so the row is
          // the same height before the flop as after the river.
          return (
            <div
              key={index}
              style={{
                ...place,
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
              ...place,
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
