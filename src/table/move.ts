/**
 * What the move sheet says under its ring (designs/134, palm-seat-move): one pill
 * and one line.
 *
 * Both are decided here rather than in the markup, because the note has three
 * answers and their order is the rule: your turn is the fact the seat is living
 * in, a seat somebody already has cannot be asked for at all, and every other
 * request is simply answered "from the next hand" — a move is made at the deal.
 */
export interface MoveWords {
  /** The pill's word. */
  label: string
  /** Whether the pill can be pressed: asking for the seat you are in is not a move. */
  enabled: boolean
  /** The line under the ring. */
  note: string
  /** That line is 朱 when it is not the plain answer. */
  noteAccent: boolean
}

export function moveWords({
  chosen,
  seat,
  taken,
  isTurn,
  pending = null,
}: {
  /** The seat the sheet has under the finger. */
  chosen: number
  /** The seat this device holds. */
  seat: number
  /** Which seats hold a player, as the room last said. */
  taken: boolean[]
  /** This seat is the one to act. */
  isTurn: boolean
  /** The seat a move is already waiting for, if one is. */
  pending?: number | null
}): MoveWords {
  const staying = chosen === seat
  const occupied = !staying && taken[chosen] === true
  // The room has no way to take a waiting request back, so asking for the same
  // seat again would change nothing: the pill says what is waiting and stays
  // where it is until the request can be withdrawn.
  const asked = !staying && !occupied && chosen === pending
  return {
    label: staying ? '今の席です' : occupied ? 'その席は埋まっています' : `${chosen + 1}番へ移動`,
    enabled: !staying && !occupied && !asked,
    note: isTurn ? 'あなたの番です' : occupied ? 'その席は埋まっています' : '次のハンドから',
    noteAccent: isTurn || occupied,
  }
}
