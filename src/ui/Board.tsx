import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, RefObject } from 'react'
import { CARD_RATIO, SLOTS, USED_LIFT } from '../dealerBoard'
import type { Card } from '../game'
import { boardPlaceStyle, boardTurnAt, flipStyle, timings, type Timings } from '../table/motion'
import { sound } from '../sound'
import { CardBack, CardFace } from './Card'
import { u } from './design'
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

/** Where a card of a street that has just arrived is in its own beat. */
type Turn = {
  /** `down` while it is being laid; `turning` once its face is coming over. */
  at: 'down' | 'turning'
  /** Its place in the street, which is the beat it waits for. */
  order: number
}

/**
 * A street on its way to the table: the cards of it that are still moving, and
 * whether any of them still is.
 */
export type BoardDeal = {
  /** The cards that are being laid or turned, by index, and where each is. */
  dealt: Record<number, Turn>
  /** Whether any of them still is: the street has arrived and is not read yet. */
  dealing: boolean
}

/**
 * The cards that arrived since the last render, and whereabouts each is in the
 * deal (issue #226). A board already on the table when the screen opened is not
 * in here at all: a phone that joins mid-street draws its cards where they lie
 * rather than replaying a deal nobody saw.
 *
 * `count` is `null` while the screen has no state yet. The first board that
 * arrives after that is one the screen opened onto — a board screen that connects
 * mid-hand, or reloads on a result — so it is taken as already out rather than
 * dealt: nothing is scheduled, and nothing is turned over.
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
function useDealt(count: number | null, m: Timings, draws: boolean): Record<number, Turn> {
  const [held, setHeld] = useState<Record<number, Turn>>({})
  const seen = useRef<number | null>(count)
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
    // The screen had no table to compare against until now, so what it is handed
    // first is the board it opened onto — and no state at all is not an empty
    // board, it is nothing to deal.
    if (was === null || count === null) return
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
          // The face comes over here rather than when the card landed: the sound
          // is the turn, one per card, on the same beat the card is drawn to
          // (issue #252). A phone that asked for no movement left above, before
          // anything was scheduled, so it hears nothing — and neither does a
          // screen that draws no row of its own, which is waiting for somebody
          // else's board (issue #290).
          if (draws) sound.flip()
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
  }, [count, m, draws])

  return held
}

/**
 * The deal of the board this screen is watching: the cards of the street on its
 * way, and whether the street is still arriving (`BoardDeal`).
 *
 * It is read once per screen, by the screen itself, because two things wait on
 * the same beat: the row that draws the cards, and the action for the street they
 * make up. The room opens a street and hands the turn to act in one snapshot, so a
 * row of buttons drawn with the cards would be pressed before the table has read
 * them — the last card of the street is what ends the beat, which is why an empty
 * record is a board that is open (issue #290). A screen whose board is somebody
 * else's — a phone in a room with a dealer, which draws no row of its own — reads
 * only `dealing`, so its buttons wait for the cards the whole table is watching.
 *
 * `draws` is which of the two this screen is: the one with the row on it turns the
 * cards and lets the sound follow each turn, and the one without them waits in
 * silence, because the cards are being turned on another screen.
 *
 * `count` is `null` until the screen has a state; the board it is sent first is
 * then the one it opened onto rather than a deal (see `useDealt`).
 */
export function useBoardDeal(count: number | null, draws = true): BoardDeal {
  const still = usePrefersReducedMotion()
  const m = useMemo(() => timings(still), [still])
  const dealt = useDealt(count, m, draws)
  return { dealt, dealing: Object.keys(dealt).length > 0 }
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
  dealt = {},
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
  /**
   * The cards of the street on its way, from the screen's own `useBoardDeal`: the
   * screen that waits for the board and the row that draws it are one beat, not
   * two (issue #290). Omitted: nothing is on its way, which is a board already on
   * the table when the screen opened.
   */
  dealt?: BoardDeal['dealt']
}) {
  const still = usePrefersReducedMotion()
  const m = useMemo(() => timings(still), [still])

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
                transform: used.includes(index) ? `translateY(${u(-USED_LIFT)})` : undefined,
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
              perspective: u(900),
              ...(turn.at === 'down' ? boardPlaceStyle(turn.order, m) : undefined),
              // A used card stands out of the row (dealerBoard's `USED_LIFT`), in
              // design px of the frame rather than glass px.
              transform: used.includes(index) ? `translateY(${u(-USED_LIFT)})` : undefined,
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
