import type { Phase } from '../game'

/**
 * Whether a snapshot is a hand being dealt rather than a turn of the hand
 * already running. A fold belongs to the hand, not to the street: the seat is
 * out until the next deal, so a player who folded preflop is still out on the
 * river. Clearing the fold when the flop opened brought the cards back and took
 * the word away, and from the next seat that player looked still in it.
 *
 * `preflop` is the one phase a hand begins in — `startHand` sets it, and
 * `settle` always ends a hand at `showdown` — so any other phase is the same
 * hand, however many streets it has been through.
 */
export function startsHand(phase: Phase): boolean {
  return phase === 'preflop'
}
