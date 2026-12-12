/**
 * What the screen knows about the table, and how its numbers are written.
 *
 * The types are the room's own (`game/`), not a second declaration of them: the
 * server filters every state to the player it is sending to, and there is no
 * field for another player's stack, for anyone else's cards, or for anything
 * that is not on the table for everyone to read — the screen's rule ("your
 * information only", spec §2) is enforced by the type, not by remembering not
 * to render something. What the seats do read from each other is in it because
 * it is on the table: the pot, the price to call, and who is sitting where. A
 * dealer is the one screen that is sent the table instead (`DealerState`):
 * chips, the board that has been opened, and no hand until the showdown names
 * one.
 */
import { MAX_SEATS, type ActionType } from '../game/engine'

export type {
  ActionResult,
  ActionType as Action,
  ClientState as TableState,
  DealerSeat,
  DealerState,
  NextDeal,
  Phase,
  RoomMode,
} from '../game/engine'
export type { Card, Suit } from '../game/cards'

/** How many players make a hand: below this the dealer is still waiting. */
export { MIN_PLAYERS } from '../game/engine'

/** How many seats a table has at most: the wire's seats are 0 to SEATS - 1. */
export const SEATS = MAX_SEATS

/**
 * A seat remembered for a room whose code can come back in use after its TTL
 * with a different table size: inside the table it is kept, outside it the
 * chooser opens on the first seat rather than on one that is not there.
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

/** `0.5` / `1` / `1.5` — the multiple of the bet a raise is being sized at. */
export function formatMultiple(n: number): string {
  const rounded = Math.round(n * 10) / 10
  return Number.isInteger(rounded) ? `${rounded}` : rounded.toFixed(1)
}

/** The whole stack is an all-in, not a bet of the same size. */
export function betAction(amount: number, allIn: number): ActionType {
  return amount >= allIn ? 'allin' : 'bet'
}
