/**
 * The one move a seat's own screen offers, and the word it offers it with.
 *
 * One vocabulary for the screens that offer it and the wire (`room.ts` sends the
 * same name). The phones ask this of the deal their connection holds: the first
 * hand of a room with no dealer, which any seat may deal, and the hand a showdown
 * left standing, which belongs to the seat that won it. Opening a closed street is
 * nobody's move here (issue #252): the room opens every street on its own beat, so
 * no phone offers it. The board's own deal is the board's: one press, on the first
 * hand, with one word.
 */
import type { TFunction } from 'i18next'
import type { DealerAction } from './room'

export type { DealerAction }

export interface DealerMove {
  move: DealerAction
  label: string
}

/**
 * What a seat may do next, or null when there is nothing to do. `may` is that
 * seat's own `dealer` field (`ClientState.dealer`, non-null for the seats that may
 * make the move: any seat of a room with no dealer until its first hand is dealt,
 * and the seat a showdown left the next hand to).
 *
 * The word is the hand the press deals, so it is read from the room's hand count
 * and not from the screen's phase: the seat a settled hand left the next deal to
 * can be sitting on the wait screen, because a seat filled after that hand settled
 * reads no result of it (issue #260) — there the phase says `waiting` while the
 * press deals a hand the room has already played one before.
 *
 * The press is offered to that seat whatever follows it. With nobody to deal to
 * there is no hand behind it, and the press is how the room is told to give the
 * settled hand up and go back to the wait (issue #291): it is the same move and so
 * it keeps the same word.
 */
export function dealerMove(
  may: { canDeal: boolean } | null,
  hand: number,
  t: TFunction,
  place: 'wait' | 'result' = 'wait',
): DealerMove | null {
  if (may === null || !may.canDeal) return null
  if (hand === 0) return { move: 'deal', label: t('deal.first') }
  // The result screen is a screen you are done reading, not one you are waiting
  // on: the same press says "carry on" there, and keeps naming the hand on the wait.
  return { move: 'deal', label: t(place === 'result' ? 'deal.carryOn' : 'deal.nextHand') }
}
