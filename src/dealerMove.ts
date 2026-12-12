/**
 * The dealer's two moves, and the words the screens offer them with.
 *
 * One vocabulary for every place a hand is started from: the board
 * (`screens/Dealer.tsx`), the phone that took the dealer's own seat
 * (`screens/SeatWait`, `Showdown` and `Table`), and the wire (`room.ts` sends the
 * same two names). They have to agree — it is the same hand being dealt from a
 * smaller screen — so the choice of move and its label are made here rather than
 * in each of them. The seat that won a showdown deals with `nextHand` too: after
 * a hand the two compared, the deal is that seat's and not the dealer's.
 */
import type { Phase } from './game'
import type { DealerAction } from './room'

export type { DealerAction }

export interface DealerMove {
  move: DealerAction
  label: string
}

/**
 * Dealing the next hand, in the words every screen offers it with: the dealer's,
 * and the one the seat that won the showdown presses.
 */
export const nextHand: DealerMove = { move: 'deal', label: '次のハンドを配る' }

/**
 * What the dealer may do next, or null when there is nothing to do. `may` is
 * either the player's own `dealer` field (`ClientState.dealer`, non-null for the
 * one seat holding the room's account) or the board's `canDeal`/`awaitingReveal`,
 * which say the same two things.
 *
 * Opening a closed street comes before dealing the next hand: the hand in front
 * of the table is not over until it has been played out.
 */
export function dealerMove(
  may: { canDeal: boolean; canReveal: boolean } | null,
  phase: Phase,
): DealerMove | null {
  if (may === null) return null
  if (may.canReveal) return { move: 'reveal', label: '場を開く' }
  if (may.canDeal) return phase === 'showdown' ? nextHand : { move: 'deal', label: '配る' }
  return null
}
