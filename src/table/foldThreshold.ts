/**
 * The fold carry is decided when the finger lifts, not when the travel passes
 * the line (issue #67): past the threshold the fold only arms — the word shows
 * and the cards ride the finger — and a release past the line commits. A thumb
 * that slid too far can come back and release short to keep the seat.
 */
export const FOLD_THRESHOLD = 44

/** Whether an upward travel, in px, has gone far enough to arm the fold. */
export function foldArmed(travelUp: number): boolean {
  return travelUp > FOLD_THRESHOLD
}
