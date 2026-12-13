import { CardBack, CardFace } from '../ui/Card'
import type { Card } from '../game'

/** One card's width, and how much of it the next covers. */
export const CARD_W = 140
export const CARD_OVERLAP = 33

/**
 * The two cards side by side, face up: the showdown's only picture, and the
 * shape the table's hand has once it is turned (designs/111).
 *
 * The left card is the one on top, as in the hand: the rank and the pip are read
 * in the bottom-right corner, and the card to the right would cover them (rule
 * 18).
 */
export function CardRow({
  cards,
  width = CARD_W,
  faceDown = false,
}: {
  cards: Card[]
  width?: number
  /** The backs, as the table sees a hand that has not opened yet. */
  faceDown?: boolean
}) {
  const step = width - CARD_OVERLAP
  return (
    <div style={{ position: 'relative', width: width + step, height: width * 1.44 }}>
      {cards.map((card, index) => (
        // The shadow is what makes one card sit on the other: two paper faces
        // meeting edge to edge are one white shape (rule 3 — only what is in
        // hand is lifted off the felt).
        <div
          key={index}
          style={{
            position: 'absolute',
            left: index * step,
            top: 0,
            // The first card is the left one, and the left one is on top: the
            // rank and the pip are read in the bottom-right corner, which is the
            // edge the next card covers (rule 18).
            zIndex: cards.length - index,
            filter: 'drop-shadow(0 8px 18px rgba(0, 0, 0, 0.55))',
          }}
        >
          {faceDown ? (
            <CardBack width={width} />
          ) : (
            <CardFace rank={card.rank} suit={card.suit} width={width} />
          )}
        </div>
      ))}
    </div>
  )
}
