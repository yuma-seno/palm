/**
 * What the screen knows about the table, and the arithmetic that turns a finger
 * position into a number.
 *
 * The types are the room's own (`game/`), not a second declaration of them: the
 * server filters every state to the player it is sending to, and there is no
 * field for another player's stack, the pot, or anyone else's cards — the
 * screen's rule ("your information only", spec §2) is enforced by the type, not
 * by remembering not to render something. A dealer is the one screen that is
 * sent the table instead (`DealerState`): chips, the board that has been opened,
 * and no hand until the showdown names one.
 */
import { MAX_SEATS, type ActionType } from '../game/engine'

export type {
  ActionResult,
  ActionType as Action,
  ClientState as TableState,
  DealerSeat,
  DealerState,
  Phase,
} from '../game/engine'
export type { Card, Suit } from '../game/cards'

/** How many players make a hand: below this the dealer is still waiting. */
export { MIN_PLAYERS } from '../game/engine'

/** How many seats a table has at most: the wire's seats are 0 to SEATS - 1. */
export const SEATS = MAX_SEATS

/**
 * The seat to ask for on the `attempt`-th try in a room with `seats` seats: 0 is
 * the seat the player hoped for, and each refusal moves one seat round the table
 * from there. Null once every seat has said no, which is a full room.
 */
export function seatAt(start: number, attempt: number, seats: number): number | null {
  return attempt < seats ? (start + attempt) % seats : null
}

/**
 * A seat remembered for a room whose code can come back in use after its TTL
 * with a different table size: inside the table it is kept, outside it the walk
 * starts at 0 rather than skipping seats.
 */
export function clampRemembered(seat: number, seats: number): number {
  return Number.isInteger(seat) && seat >= 0 && seat < seats ? seat : 0
}

/** `1,250` — grouped, tabular at the call site, no currency sign: chips are count. */
export function formatAmount(n: number): string {
  return Math.round(n).toLocaleString('en-US')
}

/** `+375` / `-375` — a sign rather than a colour, so it survives colour blindness. */
export function formatSigned(n: number): string {
  return `${n >= 0 ? '+' : '-'}${formatAmount(Math.abs(n))}`
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export interface DragRange {
  /** Where the finger starts: the stack's centre. */
  startY: number
  /** Where the drag reaches all-in. */
  topY: number
  /** The smallest legal bet. */
  min: number
  /** The whole stack. */
  max: number
  /** Bets are counted in chips of this size. */
  step: number
}

/**
 * The amount the chips in hand are worth, from how far up the screen they have
 * been carried. Nothing at the start, the smallest raise as soon as they leave
 * the stack, all-in at the top, and always on a chip boundary so no bet is a
 * number the table cannot pay.
 *
 * The amount is what the round will hold once the chips land — the wire's `bet`
 * is a total, not the chips being added — so the number under the finger is the
 * number the table shows afterwards.
 */
export function amountFromDrag(y: number, r: DragRange): number {
  const progress = clamp((r.startY - y) / (r.startY - r.topY), 0, 1)
  if (progress === 0) return 0
  const raw = r.min + progress * (r.max - r.min)
  const stepped = Math.round(raw / r.step) * r.step
  return clamp(stepped, Math.min(r.min, r.max), r.max)
}

/** Carrying the whole stack is an all-in, not a bet of the same size. */
export function betAction(amount: number, allIn: number): ActionType {
  return amount >= allIn ? 'allin' : 'bet'
}
