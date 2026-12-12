/**
 * How far the room's own wait to the next hand has run.
 *
 * The room sends the two ends of the wait — the change it is measured from, and
 * the moment its alarm deals — and the result screen draws the bar from them.
 * Reaching the end at `at` is the whole point of it: a bar with a length of its
 * own is still half full when the room deals.
 */
export function countdownFraction(since: number, at: number, now: number): number {
  // A wait with no length behind it is one the room has already run out.
  if (at <= since) return 1
  return Math.min(Math.max((now - since) / (at - since), 0), 1)
}
