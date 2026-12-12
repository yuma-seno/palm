import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, RefObject } from 'react'
import { CARD_RATIO, SLOTS, USED_LIFT } from '../dealerBoard'
import type { Card } from '../game'
import { boardPlaceStyle, boardTurnAt, flipStyle, timings, type Timings } from '../table/motion'
import { CardBack, CardFace } from './Card'
import { DESIGN_H } from './design'
import { useBeforePaint } from './useBeforePaint'
import { usePrefersReducedMotion } from './usePrefersReducedMotion'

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
 * The band is watched rather than read once, because a turned phone would
 * otherwise keep a width that no longer fits. Until the first paint the design's
 * own width and gap stand in for it.
 *
 * The five cards share the room between the margins rather than each keeping
 * the design's 62: that is what a 390 phone gives them, and a 360 one has 56.7
 * for each (designs/142 §1). A screen that placed them by a share of the screen
 * and sized them in px would close the air between two cards to 3px at 360 and
 * leave the right margin short of the left — which is why the caller places the
 * row in px from this measure rather than through `x()`.
 *
 * `box` is the screen that room was taken from: its height is what the cards on
 * it have to fit into, and it is read here rather than by a second watcher
 * because a row can only be as tall as the screen it lies on.
 */
export function useBoardRow(design: { width: number; gap: number }): {
  band: RefObject<HTMLDivElement | null>
  row: { card: number; step: number }
  box: { room: number; height: number } | null
} {
  const band = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState<{ room: number; height: number } | null>(null)
  useLayoutEffect(() => {
    const element = band.current
    if (element === null) return
    // The band hangs inside the screen, which is the box every position on it is
    // a share of: it carries the margins, and its parent carries the height.
    const screen = element.parentElement ?? element
    const read = () =>
      setBox({
        room: element.getBoundingClientRect().width,
        height: screen.getBoundingClientRect().height,
      })
    read()
    const watcher = new ResizeObserver(read)
    watcher.observe(element)
    watcher.observe(screen)
    return () => watcher.disconnect()
  }, [])
  return {
    band,
    row:
      box === null
        ? { card: design.width, step: design.width + design.gap }
        : rowOf(box.room, design.gap),
    box,
  }
}

/**
 * How far under the board's cards a row of cards under it starts. The drawing
 * puts the pair at the screen's 400 and the board's cards end at 306 + 62 × 1.44
 * — 4.7 of air — so 4 is that air kept as the least, and the drawing's own 400
 * still stands on the 390×844 frame it was drawn in.
 */
const ROW_AIR = 4

/**
 * Where a row of cards below the board starts: the design's `at`, or the board's
 * bottom plus a line of air when the board's cards reach past it.
 *
 * The board's top is a share of the screen while its cards are a px measure, so a
 * screen shorter than the design's 844 gives a row that ends below where the next
 * one was drawn: on a 375×667 phone the pair's 400 came to 316, and the board's
 * 59.4 cards ended at 327. Both ends here are shares of the same screen plus the
 * cards' own px, so the browser settles which of the two is lower without a
 * second measure of the screen.
 */
export function belowBoard(at: number, boardTop: number, card: number): string {
  // `y()` writes each share as a calc() of its own; two of them summed into one
  // calc need the share itself, and they share the height they are measured in.
  const share = (px: number) => `100% / ${DESIGN_H} * ${px}`
  return `max(calc(${share(at)}), calc(${share(boardTop)} + ${card * CARD_RATIO + ROW_AIR}px))`
}

/**
 * Two rows of cards stacked on one screen: the board's five slots `gap` apart at
 * `top` design px down it, and a second row `below` design px down whose cards
 * are drawn at most `wide` across. `box` is the screen as it was measured; null
 * before the first paint stands the design's own frame in for it, where the board
 * is `width` a card.
 *
 * A card is a px measure while the top it hangs on is a share of the screen, so
 * a screen shorter than the design's 844 lets the board's cards reach past the
 * row drawn under it — and on a shorter screen still, a card at its drawn size is
 * taller than the screen has left. The row under the board keeps the width it was
 * drawn at wherever the screen has room for it, and the board answers for the
 * rest: it comes down to the room above that row, and the row below gives up
 * width only where not even a board of nothing would leave it a screen to be
 * drawn on. So both rows are on the screen, whatever its shape.
 *
 * The board is centred in the room when it comes down; the row under it keeps
 * its top a share of the screen (`belowBoard`), so what the browser places is the
 * same rule as the `below` worked out here.
 */
export function stackedRows(
  box: { room: number; height: number } | null,
  grid: { top: number; below: number; wide: number; width: number; gap: number },
): { board: { card: number; step: number; offset: number }; pair: { card: number; top: string } } {
  const height = box?.height ?? DESIGN_H
  const room = box?.room ?? grid.width * SLOTS + grid.gap * (SLOTS - 1)
  const boardTop = (height * grid.top) / DESIGN_H
  // The board keeps the width the margins give unless the pair's own height,
  // with a line of air above it, is more than the screen has under the board.
  const card = Math.min(
    rowOf(room, grid.gap).card,
    Math.max(height - grid.wide * CARD_RATIO - ROW_AIR - boardTop, 0) / CARD_RATIO,
  )
  const below = Math.max(
    (height * grid.below) / DESIGN_H,
    boardTop + card * CARD_RATIO + ROW_AIR,
  )
  return {
    board: {
      card,
      step: card + grid.gap,
      offset: (room - (card * SLOTS + grid.gap * (SLOTS - 1))) / 2,
    },
    pair: {
      card: Math.min(grid.wide, Math.max(height - below, 0) / CARD_RATIO),
      top: belowBoard(grid.below, grid.top, card),
    },
  }
}

/** Where a card of a street that has just arrived is in its own beat. */
type Turn = {
  /** `down` while it is being laid; `turning` once its face is coming over. */
  at: 'down' | 'turning'
  /** Its place in the street, which is the beat it waits for. */
  order: number
}

/**
 * The cards that arrived since the last render, and whereabouts each is in the
 * deal (issue #226). A board already on the table when the screen opened is not
 * in here at all: a phone that joins mid-street draws its cards where they lie
 * rather than replaying a deal nobody saw.
 *
 * The beat itself is `boardTurnAt`'s — every card of the street is down before
 * the first turns — and the two delays it hands back are the only timers here.
 * With the phone asking for no movement there is nothing to schedule: the cards
 * are simply on the table, face up, from the first paint.
 *
 * The card that has just arrived has to be in its beat before the frame is drawn
 * (`useBeforePaint`): an effect would let the browser paint the new card as a
 * face for one frame — the card is a face unless `held` says otherwise — and it
 * would then disappear and be dealt again. It is the same one-frame window the
 * number in `countUp` is kept out of.
 */
function useDealt(count: number, m: Timings): Record<number, Turn> {
  const [held, setHeld] = useState<Record<number, Turn>>({})
  const seen = useRef(count)
  const timers = useRef<number[]>([])
  // Which hand is on the table. A hand that is over before the last one has
  // finished turning leaves its timers behind, and a timer from the last hand
  // may not turn a card of this one.
  const hand = useRef(0)
  useEffect(() => () => timers.current.forEach((timer) => window.clearTimeout(timer)), [])

  useBeforePaint(() => {
    const was = seen.current
    if (count === was) return
    seen.current = count
    // The board swept for a new hand: nothing of the last one is still turning.
    if (count < was) {
      hand.current++
      return setHeld({})
    }
    if (m.board.place === 0) return

    const street = Array.from({ length: count - was }, (_, i) => was + i)
    const down: Record<number, Turn> = {}
    street.forEach((index, order) => {
      down[index] = { at: 'down', order }
    })
    setHeld((cards) => ({ ...cards, ...down }))

    const mine = hand.current
    street.forEach((index, order) => {
      const { startsAt, endsAt } = boardTurnAt(order, m, street.length)
      timers.current.push(
        window.setTimeout(() => {
          if (hand.current !== mine) return
          setHeld((cards) => (cards[index] === undefined ? cards : { ...cards, [index]: { at: 'turning', order } }))
        }, startsAt),
        // Turned: from here the card is a face like any other on the row, and
        // nothing about it is still moving.
        window.setTimeout(() => {
          if (hand.current !== mine) return
          setHeld((cards) => {
            const next = { ...cards }
            delete next[index]
            return next
          })
        }, endsAt),
      )
    })
  }, [count, m])

  return held
}

/**
 * The board, drawn one way everywhere it appears: five slots from the first
 * street, so the row never moves as the cards come, and the cards a hand used
 * standing out of it.
 *
 * A card that has just been dealt is placed face down and then turned over, one
 * at a time (issue #226): the row is the same five slots, and what the deal adds
 * is the street's own order — the room's cards arrive as a state, and the screen
 * is what says they were laid one by one.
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
  const still = usePrefersReducedMotion()
  const m = useMemo(() => timings(still), [still])
  const dealt = useDealt(cards.length, m)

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
        const turn = dealt[index]
        if (turn === undefined) {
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
        }
        // The same two faces the hand turns over, about the card's top edge: a
        // board card is read from across the table, so the halves are the
        // board's own (240ms) rather than the hand's 160.
        const flip = flipStyle(turn.at === 'turning', m.board.turn / 2)
        return (
          <div
            key={index}
            style={{
              ...at,
              width,
              height: width * CARD_RATIO,
              // It stands up as the back goes rather than shrinking flat.
              perspective: 900,
              ...(turn.at === 'down' ? boardPlaceStyle(turn.order, m) : undefined),
            }}
          >
            <div style={flip.back}>
              <CardBack width={width} />
            </div>
            <div style={flip.face}>
              <CardFace rank={card.rank} suit={card.suit} width={width} />
            </div>
          </div>
        )
      })}
    </>
  )
}
