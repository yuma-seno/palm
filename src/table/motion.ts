import type { CSSProperties } from 'react'
import { u } from '../ui/design'

/**
 * The three motions of the design refresh (designs/111, palm-motion), in the ms
 * the design gives them: the blinds going forward, the cards coming down, and
 * the face turning over. Nothing here rounds or tunes a speed — that is settled
 * in the hand on a real phone, and a second opinion invented here would only
 * disagree with the mock (issue #123).
 *
 * The strips are played one after another, so `timings` is where the order
 * lives: the deal waits for the blind's beat to finish, and nothing but the
 * blind moves until it has (palm-motion, the line under the strips — two things
 * moving at once and nobody knows which to watch).
 */
export const MOTION = {
  /** The ante and the blinds — one 240ms beat: the small blind lands at 80, the big blind at 160. */
  blind: { beat: 240, travel: 80, lands: { small: 80, big: 160 } },
  /** The deal — a card falls in 120ms; the next leaves 60ms later, so both have landed at 180. */
  deal: { card: 120, gap: 60 },
  /**
   * The turn — 160ms about the card's top edge: half to fold the back away, half
   * to lay the face down. The rank is in the bottom-right corner, so it is read
   * from the moment the face starts coming down rather than when it has arrived.
   */
  flip: { total: 160 },
  /**
   * The board — a street laid on the table and then turned over (issue #226).
   * is the dealer's screen, which is read from across the table rather than from
   * a hand, so every beat here is longer than the hand's own: a card is placed in
   * 260ms, the next leaves 90ms later, and the street is turned only once every
   * card of it is down — 140ms of nothing, then one card every 110. A card's turn
   * is 240 rather than the hand's 160: the back folds for 120 and the face lays
   * for 120, which is the same two halves, seen from further away.
   *
   * The order is the design's rule for the whole app: two things moving at once
   * and nobody knows which to watch (palm-motion). It is why the deal of a street
   * comes before its turn, and why the turn is one card at a time.
   */
  board: { place: 260, placeGap: 90, hold: 140, turn: 240, turnGap: 110 },
  /**
   * The petals — the winner's screen (issue #226). 26 petals of the accent and paper are let
   * go over 2.6s, the last of them starting 0.8s in, so the flurry has an end and
   * the screen is still again before the next hand is dealt. They are 14–24px,
   * which is a petal at arm's length on a 390 phone rather than a speck.
   */
  petal: { count: 26, fall: 2600, gap: 800 },
  /**
   * The numbers moving — chips moved, so the number that counts them travels to its new
   * value instead of being replaced by it (issue #226). One accented figure at a time
   * is what the eye follows, so the count is over before the next press: 640ms,
   * two thirds of it in the first third, and the last digits are the ones that
   * settle.
   */
  count: { ms: 640 },
} as const

/** Where the deck sits: the middle of the design, in design px from the top. */
export const DECK_CY = 422

export type Timings = {
  blind: { beat: number; travel: number; lands: { small: number; big: number } }
  deal: { card: number; gap: number; startsAt: number }
  flip: { total: number; half: number }
  board: { place: number; placeGap: number; hold: number; turn: number; turnGap: number }
}

/**
 * The motions as they are played, or — with `still` — all of them zero: nothing
 * travels, nothing waits, and every state is simply on the screen from the first
 * paint (`prefers-reduced-motion: reduce`, spec §5 rule 6).
 */
export function timings(still: boolean): Timings {
  if (still)
    return {
      blind: { beat: 0, travel: 0, lands: { small: 0, big: 0 } },
      deal: { card: 0, gap: 0, startsAt: 0 },
      flip: { total: 0, half: 0 },
      board: { place: 0, placeGap: 0, hold: 0, turn: 0, turnGap: 0 },
    }
  return {
    blind: MOTION.blind,
    deal: { ...MOTION.deal, startsAt: MOTION.blind.beat },
    flip: { total: MOTION.flip.total, half: MOTION.flip.total / 2 },
    board: MOTION.board,
  }
}

/**
 * When the card `order` of a `street`-card street starts turning and when its
 * turn is over. The whole street is down first — `hold` counts from the last
 * card's landing, not from this one's — so a flop is three cards laid and then
 * three turns, never a card turning over one still on its way down.
 *
 * The turns themselves overlap, one starting 110ms after the last: a card takes
 * 240 to turn, so two of them are edge-on at once for a moment. That is the same
 * overlap the deal's own cards have (a card leaves 60ms after the one before it
 * and each travels 120), and it is what makes a flop read as one cascade rather
 * than three separate turns with nothing between them.
 */
export function boardTurnAt(order: number, m: Timings, street = 1): { startsAt: number; endsAt: number } {
  const lands = m.board.placeGap * (street - 1) + m.board.place
  const startsAt = lands + m.board.hold + m.board.turnGap * order
  return { startsAt, endsAt: startsAt + m.board.turn }
}

/**
 * A card being laid on the board: it comes down from above the row — from the
 * deck, rather than appearing out of nothing — and fades up as it lands. The
 * distance is the card's own height plus a 24 gap (the `board-deal` keyframe in
 * app.css), so one style serves the dealer's 140px card and a phone's 62px one.
 */
export function boardPlaceStyle(order: number, m: Timings): CSSProperties | undefined {
  if (m.board.place === 0) return undefined
  return {
    animationName: 'board-deal',
    animationDuration: `${m.board.place}ms`,
    animationTimingFunction: 'var(--ease-out)',
    animationDelay: `${m.board.placeGap * order}ms`,
    animationFillMode: 'both',
  }
}

/**
 * A dealt card: it falls from the middle of the table to the hand, straight down,
 * and neither turns nor bounces on the way (palm-motion, strip B). `fall` is the
 * distance in design px, which the hand measures — this module knows only where
 * the deck sits — and it is drawn at the frame's scale, like everything else the
 * hand places.
 *
 * The delay is the card waiting in the deck, which is the state strip B draws at
 * 0ms: a card is on its way from the first frame rather than appearing at the
 * middle of the felt out of nothing.
 */
export function dealStyle(index: number, m: Timings, fall: number): CSSProperties | undefined {
  if (m.deal.card === 0) return undefined
  return {
    '--deal-from': u(-fall),
    animationName: 'deal',
    animationDuration: `${m.deal.card}ms`,
    animationTimingFunction: 'var(--ease-out)',
    animationDelay: `${m.deal.startsAt + index * m.deal.gap}ms`,
    animationFillMode: 'both',
  } as CSSProperties
}

/**
 * The turn, as the two faces of one card. The back folds away over the card's top
 * edge and the face is laid down in its place: 80ms each way for the hand, 120
 * each way for a board the table reads from across it, and the card is edge-on
 * halfway through, which is the moment the two swap. Closing runs the other way —
 * the face leaves first, so the back is what comes back.
 *
 * `half` is one half of the turn, so the whole turn is twice it.
 */
export function flipStyle(peeking: boolean, half: number): { back: CSSProperties; face: CSSProperties } {
  const moving = (wait: number) => (half === 0 ? undefined : `transform ${half}ms var(--ease-out) ${wait}ms`)
  return {
    back: {
      position: 'absolute',
      inset: 0,
      transformOrigin: 'top',
      backfaceVisibility: 'hidden',
      transform: peeking ? 'rotateX(90deg)' : 'none',
      transition: moving(peeking ? 0 : half),
    },
    face: {
      position: 'absolute',
      inset: 0,
      transformOrigin: 'top',
      backfaceVisibility: 'hidden',
      transform: peeking ? 'none' : 'rotateX(90deg)',
      transition: moving(peeking ? half : 0),
    },
  }
}

/**
 * A blind going forward: the chips are pushed out to the middle, so the marker
 * and the number it sits beside arrive with them — the small blind at 80ms and
 * the big blind at 160ms of the same beat (palm-motion, strip A). The ante is
 * the big blind's and goes to the pot, so it is not part of that number: the
 * number is the bet the room sent.
 */
export function blindStyle(post: 'small' | 'big', m: Timings): CSSProperties | undefined {
  if (m.blind.travel === 0) return undefined
  return {
    animationName: 'blind',
    animationDuration: `${m.blind.travel}ms`,
    animationTimingFunction: 'var(--ease-out)',
    animationDelay: `${m.blind.lands[post] - m.blind.travel}ms`,
    animationFillMode: 'both',
  }
}
