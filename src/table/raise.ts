/**
 * Where a raise sits on its track (designs/111, palm-table-raise).
 *
 * The track is read in multiples of the price to call: twice is the smallest
 * legal raise, three times is the reference — where the thumb starts — and five
 * times is six tenths of the way along. Everything past that is the shape of a
 * stack that has fewer chips than that, up to the whole of it at the right end.
 * A ladder in one unit would put all-in a few pixels from five times, and a
 * ladder in chips would put the three useful sizes in the first half-inch.
 */

/** The multiples the track labels, left to right. */
export const RAISE_STEPS = [2, 3, 4, 5] as const

/** Where 5× sits: six tenths along, so the four multiples divide the first 60%. */
export const FIVE_POSITION = 0.6

const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value))

/** What the track is drawn against: the unit it counts, and the chips at each end. */
export interface RaiseTrack {
  /** What one multiple is worth: the bet to raise, or the big blind in an unbet pot. */
  unit: number
  /** The smallest legal total for the round. */
  min: number
  /** The whole stack, once this round's chips are added to it. */
  max: number
}

/** Where a multiple of the unit sits along the track, 0 to 1. */
export function stepPosition(step: number): number {
  return clamp(((step - 2) / 3) * FIVE_POSITION, 0, FIVE_POSITION)
}

/**
 * Where on the track's ruler a position is drawn: the ticks are at every tenth,
 * and 3× and 4× land a floating-point hair under theirs ((1/3)×0.6 is not 0.2),
 * so a position is put on its tick before anything is compared to it.
 */
export function tickAt(position: number): number {
  return Math.round(position * 10) / 10
}

/** The amount the track asks for at `position`, kept inside what the table pays. */
export function raiseAmount(position: number, track: RaiseTrack): number {
  const max = Math.max(track.max, 1)
  const min = clamp(track.min, Math.min(1, max), max)
  const low = Math.max(1, Math.min(min, max))
  const five = track.unit * 5
  if (track.unit <= 0 || five >= max) {
    // A stack too short for five times the bet: the whole track is the range
    // between the smallest raise and the stack itself.
    return clamp(Math.round(low + position * (max - low)), low, max)
  }
  if (position <= FIVE_POSITION) {
    const amount = low + (position / FIVE_POSITION) * (five - low)
    return clamp(Math.round(amount), low, max)
  }
  const climbed = five + ((position - FIVE_POSITION) / (1 - FIVE_POSITION)) * (max - five)
  return clamp(Math.round(climbed), low, max)
}

/**
 * The reverse: where an amount sits along the track. The thumb is drawn from
 * this, so an amount set by a stepper and one set by a finger land in the same
 * place.
 */
export function raisePosition(amount: number, track: RaiseTrack): number {
  const max = Math.max(track.max, 1)
  const min = clamp(track.min, Math.min(1, max), max)
  const five = track.unit * 5
  if (track.unit <= 0 || five >= max) {
    return clamp((amount - min) / Math.max(max - min, 1), 0, 1)
  }
  if (amount <= five) {
    return clamp(((amount - min) / Math.max(five - min, 1)) * FIVE_POSITION, 0, FIVE_POSITION)
  }
  return FIVE_POSITION + ((amount - five) / Math.max(max - five, 1)) * (1 - FIVE_POSITION)
}

/** The reference: three times the bet, where the thumb starts. */
export function raiseReference(track: RaiseTrack): number {
  return clamp(Math.round(track.unit * 3), Math.min(track.min, track.max), track.max)
}
