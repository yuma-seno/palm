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
import type { Phase } from './game'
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
 * The word is the table's phase rather than the seat's: a hand on the table is one
 * to play out, and a settled one is the next hand.
 */
export function dealerMove(
  may: { canDeal: boolean } | null,
  phase: Phase,
): DealerMove | null {
  if (may === null || !may.canDeal) return null
  return { move: 'deal', label: phase === 'showdown' ? '次のハンドを配る' : '配る' }
}
