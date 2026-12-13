/**
 * The dealer's two moves, and the words the screens offer them with.
 *
 * One vocabulary for the screens that offer them and the wire (`room.ts` sends
 * the same two names). They have to agree — it is the same hand being dealt from
 * a smaller screen — so the choice of move and its label are made here rather
 * than in each of them. The phones ask this of whatever moves the connection
 * holds: the dealer's own seat, which opens a street and may start the room's
 * first hand, a seat's first deal in a room with no dealer, and the deal of the
 * hand a showdown left standing, which belongs to the seat that won it. The board
 * asks for nothing (issue #252): its room deals and opens for itself.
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
 * make these moves: the room's dealer, and any seat of a room with no dealer until
 * its first hand is dealt).
 *
 * Opening a closed street comes before dealing the next hand: the hand in front
 * of the table is not over until it has been played out.
 */
export function dealerMove(
  may: { canDeal: boolean; canReveal: boolean } | null,
  phase: Phase,
): DealerMove | null {
  if (may === null) return null
  if (may.canReveal) return { move: 'reveal', label: 'ボードを開く' }
  if (may.canDeal) return { move: 'deal', label: phase === 'showdown' ? '次のハンドを配る' : '配る' }
  return null
}
