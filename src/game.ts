/**
 * What the screen knows about the table, and the arithmetic that turns a finger
 * position into a number.
 *
 * The types are the room's own (`game/`), not a second declaration of them: the
 * server filters every state to the player it is sending to, and there is no
 * field for another player's stack, for anyone else's cards, or for anything
 * that is not on the table for everyone to read — the screen's rule ("your
 * information only", spec §2) is enforced by the type, not by remembering not
 * to render something. The pot and the bet to beat are in it because both are
 * on the table: chips in the middle and the price to call are counted by every
 * seat, and a carried bet is sized against them. A dealer is the one screen that
 * is sent the table instead (`DealerState`): chips, the board that has been
 * opened, and no hand until the showdown names one.
 */
import { MAX_SEATS, type ActionType, type ClientState } from '../game/engine'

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

/**
 * What a carried bet is measured against. A bet is sized in pots and a raise in
 * the bet it has to beat; the commit line asks for half of one and three times
 * the other — the two sizes a table thinks in.
 */
export interface BetScale {
  /** What one multiple counts: the pot to bet into, or the bet that is out. */
  of: 'pot' | 'bet'
  /** What one multiple is worth. */
  unit: number
  /** The amount the commit line asks for: half the pot, or three times the bet. */
  reference: number
}

/**
 * Which unit the drag counts in. "Nothing to call" is a bet even when chips are
 * already out — the big blind checking its option bets into the pot — so the
 * price to call decides, not whether this player has put anything in this round.
 */
export function betScale(
  state: Pick<ClientState, 'pot' | 'currentBet' | 'callAmount'>,
): BetScale {
  if (state.callAmount > 0) {
    return { of: 'bet', unit: state.currentBet, reference: state.currentBet * 3 }
  }
  return { of: 'pot', unit: state.pot, reference: state.pot / 2 }
}

export interface DragRange {
  /** Where the finger starts: the stack's centre. */
  startY: number
  /** The confirm line: the reference here, and a release below it returns. */
  lineY: number
  /** Where the drag saturates: the whole stack, a band above the line. */
  topY: number
  /** The smallest legal bet. */
  min: number
  /** The whole stack. */
  max: number
  /** What one multiple is worth: see `BetScale`. */
  unit: number
  /** The amount the confirm line asks for: see `BetScale`. */
  reference: number
}

/** The part of a `DragRange` the snapping reads. */
export type SnapRange = Pick<DragRange, 'min' | 'max' | 'unit'>

/**
 * The nearest multiple of half a unit — half the pot, or half the bet — kept
 * inside what the table pays: never under the smallest legal bet (a stack too
 * short for one is all-in), and the whole stack once the drag has asked for it
 * or more. A unit of 0 is no pot to count in, which leaves every chip a step of
 * its own.
 */
export function snapAmount(raw: number, r: SnapRange): number {
  if (raw >= r.max) return r.max
  const notch = Math.max(r.unit / 2, 1)
  const stepped = Math.round(Math.round(raw / notch) * notch)
  return clamp(stepped, Math.min(r.min, r.max), r.max)
}

/**
 * The amount the chips in hand are worth, from how far up the screen they have
 * been carried: nothing at the start, the smallest bet as soon as they leave the
 * stack, a climb to the reference at the confirm line, and the whole stack in the
 * band above it, where it snaps to the multiples of half a unit.
 *
 * The confirm line is where the reference sits because that is the only place a
 * bet of that size can be committed at all — the line is where the release
 * counts. Everything past it is the whole stack, and it grows geometrically
 * there: each further half-unit costs less travel than the one before, so a
 * stack many pots deep still lands on its multiples instead of putting all of it
 * in the last few pixels.
 *
 * Below the line the amount climbs rather than snaps. The grid's first point is
 * the reference itself, so snapping there would show the smallest bet for most
 * of the swipe — and a release below the line sends nothing, so the number there
 * is a way up, not a choice. Every amount a release can send is on the grid.
 *
 * The amount is what the round will hold once the chips land — the wire's `bet`
 * is a total, not the chips being added — so the number under the finger is the
 * number the table shows afterwards.
 */
export function amountFromDrag(y: number, r: DragRange): number {
  if (y >= r.startY || r.max <= 0) return 0
  const reference = clamp(r.reference, 1, r.max)
  const above = r.lineY - y
  if (above <= 0) {
    const toLine = Math.max(r.startY - r.lineY, 1)
    const climbed = Math.round(clamp((r.startY - y) / toLine, 0, 1) * reference)
    return clamp(climbed, Math.min(r.min, r.max), r.max)
  }
  const band = Math.max(r.lineY - r.topY, 1)
  if (above >= band) return r.max
  return snapAmount(reference * (r.max / reference) ** (above / band), r)
}

/** `0.5` / `1` / `1.5` — the multiple a carried bet is of the pot or of the bet. */
export function formatMultiple(n: number): string {
  const rounded = Math.round(n * 10) / 10
  return Number.isInteger(rounded) ? `${rounded}` : rounded.toFixed(1)
}

/** Carrying the whole stack is an all-in, not a bet of the same size. */
export function betAction(amount: number, allIn: number): ActionType {
  return amount >= allIn ? 'allin' : 'bet'
}
