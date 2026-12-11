import { CardFace } from '../ui/Card'
import type { Card } from '../game'

/** One card's width, how much of it the next covers, and how far along it sits. */
export const CARD_W = 140
export const CARD_OVERLAP = 33
export const CARD_STEP = CARD_W - CARD_OVERLAP
/** The whole pair, edge to edge. */
export const CARDS_W = CARD_W + CARD_STEP

/**
 * The two cards side by side, face up: the showdown's only picture, and the
 * shape the table's hand has once it is turned (designs/111).
 */
export function CardRow({
  cards,
  width = CARD_W,
}: {
  cards: Card[]
  width?: number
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
            filter: 'drop-shadow(0 8px 18px rgba(0, 0, 0, 0.55))',
          }}
        >
          <CardFace rank={card.rank} suit={card.suit} width={width} />
        </div>
      ))}
    </div>
  )
}
