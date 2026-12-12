import { useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, RefObject } from 'react'
import { CARD_RATIO, SLOTS, USED_LIFT } from '../dealerBoard'
import type { Card } from '../game'
import { CardFace } from './Card'
import { u } from './design'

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
 * The row of five in the room its band leaves, and the empty box to hang that
 * band on: the screen between its two margins, at the top, with no height of its
 * own.
 *
 * The band is watched rather than read once, because a phone turned or a window
 * dragged would otherwise keep a width that no longer fits. It is read as its own
 * width rather than as its bounding box: a screen is turned inside the frame when
 * the glass is landscape (ui/frame.ts), and the box a turned element is drawn in
 * is the box the wrong way round. Until the first paint the width and gap the
 * caller gives stand in for it.
 *
 * The five cards share the room between the margins rather than each keeping
 * the design's 62: that is what a 390 phone gives them, and a 360 one has 56.7
 * for each (designs/142 §1). A screen that placed them by a share of the screen
 * and sized them in px would close the air between two cards to 3px at 360 and
 * leave the right margin short of the left — which is why the caller places the
 * row in px from this measure rather than through `x()`.
 */
export function useBoardRow(design: { width: number; gap: number }): {
  band: RefObject<HTMLDivElement | null>
  row: { card: number; step: number }
} {
  const band = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState<number | null>(null)
  useLayoutEffect(() => {
    const element = band.current
    if (element === null) return
    const read = () => setRoom(element.offsetWidth)
    read()
    const watcher = new ResizeObserver(read)
    watcher.observe(element)
    return () => watcher.disconnect()
  }, [])
  return {
    band,
    row: room === null ? { card: design.width, step: design.width + design.gap } : rowOf(room, design.gap),
  }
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
              transform: used.includes(index) ? `translateY(${u(-USED_LIFT)})` : undefined,
            }}
          >
            <CardFace rank={card.rank} suit={card.suit} width={width} />
          </div>
        )
      })}
    </>
  )
}
