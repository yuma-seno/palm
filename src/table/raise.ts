/**
 * Where a bet sits on its track (designs/111, palm-table-raise; issue 199).
 *
 * The track counts in fractions of the pot: a third of it, half of it, the pot
 * itself, one and a half, twice. Twice the pot sits seven tenths along, and what
 * is left of the track climbs from there to the whole stack, so a size above
 * twice the pot is still reachable without a label of its own.
 *
 * The fractions are the axis and the chips are not: a fraction is a different
 * amount on every street, and a track drawn in chips would put half the pot a
 * few pixels from an all-in once the pot grew.
 *
 * A fraction is read against the pot a caller is looking at — the middle of the
 * table plus the bet to match (`RaiseTrack.pot`) — and picks a total for the
 * round, which is what a `bet` carries on the wire. The two ends belong to the
 * engine: the smallest legal raise on the left, the whole stack on the right. A
 * fraction that lands outside them is clamped to them here and never judged
 * here, so the amount the sheet sends is one the engine accepts or refuses on
 * its own terms.
 */

/** The sizes the track labels, left to right, and the fraction of the pot each asks for. */
export const POT_STEPS = [
  { fraction: 1 / 3, label: '1/3' },
  { fraction: 1 / 2, label: '1/2' },
  { fraction: 1, label: '1' },
  { fraction: 1.5, label: '1.5' },
  { fraction: 2, label: '2' },
] as const

/**
 * Where twice the pot sits: seven tenths along, not six. A third of the pot and
 * half of it are a sixth apart, and those two labels need that much width to
 * stand beside each other rather than on each other.
 */
export const TWO_POTS_POSITION = 0.7

const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value))

/** What the track is drawn against: the pot it counts, and the chips at either end. */
export interface RaiseTrack {
  /** The pot the fractions are read against: the middle of the table plus the bet to match. */
  pot: number
  /** The smallest legal total for the round. */
  min: number
  /** The whole stack, once this round's chips are added to it. */
  max: number
}

/** Where a fraction of the pot sits along the track, 0 to 1. */
export function stepPosition(fraction: number): number {
  return clamp((fraction / 2) * TWO_POTS_POSITION, 0, TWO_POTS_POSITION)
}

/** The amount the track asks for at `position`, kept inside what the table pays. */
export function raiseAmount(position: number, track: RaiseTrack): number {
  const max = Math.max(track.max, 1)
  const min = clamp(track.min, Math.min(1, max), max)
  const low = Math.max(1, Math.min(min, max))
  const two = Math.max(track.pot, 0) * 2
  if (two >= max) {
    // A stack too short for twice the pot: the whole track is the range
    // between the smallest raise and the stack itself.
    return clamp(Math.round(low + position * (max - low)), low, max)
  }
  if (position <= TWO_POTS_POSITION) {
    return clamp(Math.round((position / TWO_POTS_POSITION) * two), low, max)
  }
  const climbed = two + ((position - TWO_POTS_POSITION) / (1 - TWO_POTS_POSITION)) * (max - two)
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
  const two = Math.max(track.pot, 0) * 2
  if (two >= max) return clamp((amount - min) / Math.max(max - min, 1), 0, 1)
  if (amount <= two) {
    return clamp((amount / Math.max(two, 1)) * TWO_POTS_POSITION, 0, TWO_POTS_POSITION)
  }
  return TWO_POTS_POSITION + ((amount - two) / Math.max(max - two, 1)) * (1 - TWO_POTS_POSITION)
}

/** The reference: half the pot, where the thumb starts, kept inside what the table pays. */
export function raiseReference(track: RaiseTrack): number {
  return clamp(Math.round(track.pot / 2), Math.min(track.min, track.max), track.max)
}
