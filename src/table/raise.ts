/**
 * Where a size sits on its track (designs/111, palm-table-raise; issues 199, 235).
 *
 * Two scenes on two tracks of one shape. The labels share the first seven tenths
 * of the bar and what is left of it climbs to the whole stack, so the biggest
 * labelled size is never the all-in. What changes is what a label counts:
 *
 * - A bet, with nothing to call, is sized against the pot: a third of it, half —
 *   the reference — the pot itself, one and a half, twice.
 * - A raise, with something to call, is sized against the size it raises — the
 *   total the round costs to match (`currentBet`): twice it, three times — the
 *   reference — four, five.
 *
 * Multiples are the axis and the chips are not: a multiple is a different amount
 * on every street, and a track drawn in chips would put half the pot a few
 * pixels from an all-in once the pot grew.
 *
 * A multiple is read against what the track counts (`RaiseTrack.basis`) and
 * picks a total for the round, which is what a `bet` carries on the wire: three
 * times a bet of 500 asks for 1500, not for 1000 on top of it. The two ends
 * belong to the engine and are the two answers a multiple cannot give: the
 * smallest legal raise at the left, the whole stack at the right. A multiple the
 * table cannot pay asks for the end it falls outside of rather than for an
 * amount the engine would refuse, and the thumb parks on that end with it.
 * Nothing here judges legality; that stays the engine's alone.
 */

/** What a track counts: the pot with nothing to call, the size to raise with something to call. */
export type RaiseKind = 'bet' | 'raise'

/** The bet track's labels, left to right, and the fraction of the pot each asks for. */
export const BET_STEPS = [
  { multiple: 1 / 3, label: '1/3' },
  { multiple: 1 / 2, label: '1/2' },
  { multiple: 1, label: '1' },
  { multiple: 1.5, label: '1.5' },
  { multiple: 2, label: '2' },
] as const

/** The raise track's: multiples of the size being raised, from twice it up. */
export const RAISE_STEPS = [
  { multiple: 2, label: '2' },
  { multiple: 3, label: '3' },
  { multiple: 4, label: '4' },
  { multiple: 5, label: '5' },
] as const

/** One scene's track: the multiples it labels, and the one the thumb starts on. */
export interface RaiseScale {
  steps: readonly { multiple: number; label: string }[]
  /** The reference: half the pot, or three times the size being raised. */
  reference: number
}

/** The two tracks. The last label of each is its largest, and it divides the rest. */
export const TRACKS: Record<RaiseKind, RaiseScale> = {
  bet: { steps: BET_STEPS, reference: 1 / 2 },
  raise: { steps: RAISE_STEPS, reference: 3 },
}

/**
 * Where a track's largest label sits: seven tenths along, not six. On the bet
 * track a third of the pot and half of it are a sixth apart, and those two
 * labels need that much width to stand beside each other rather than on each
 * other.
 */
export const LABEL_POSITION = 0.7

const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value))

/** The largest multiple a track labels, which is what the others are read against. */
function largest(kind: RaiseKind): number {
  const { steps } = TRACKS[kind]
  return steps[steps.length - 1].multiple
}

/** What the track is drawn against: what its multiples count, and the chips at either end. */
export interface RaiseTrack {
  /** Which scene: a bet sized against the pot, or a raise against the size it raises. */
  kind: RaiseKind
  /** What the multiples count: the pot for a bet, the size to raise for a raise. */
  basis: number
  /** The smallest legal total for the round. */
  min: number
  /** The whole stack, once this round's chips are added to it. */
  max: number
}

/** Where a multiple sits along the track, 0 to 1. */
export function stepPosition(kind: RaiseKind, multiple: number): number {
  return clamp((multiple / largest(kind)) * LABEL_POSITION, 0, LABEL_POSITION)
}

/** The chips at either end of the track, and the amount its largest label asks for. */
function ends(track: RaiseTrack) {
  const max = Math.max(track.max, 1)
  const min = clamp(track.min, Math.min(1, max), max)
  const largestAmount = Math.max(track.basis, 0) * largest(track.kind)
  return { low: Math.max(1, Math.min(min, max)), max, largest: largestAmount }
}

/** The amount the track asks for at `position`, kept inside what the table pays. */
export function raiseAmount(position: number, track: RaiseTrack): number {
  const { low, max, largest } = ends(track)
  if (position <= LABEL_POSITION) {
    return clamp(Math.round((position / LABEL_POSITION) * largest), low, max)
  }
  const climbed = largest + ((position - LABEL_POSITION) / (1 - LABEL_POSITION)) * (max - largest)
  return clamp(Math.round(climbed), low, max)
}

/**
 * The reverse: where an amount sits along the track. The thumb is drawn from
 * this, so an amount set by a stepper and one set by a finger land in the same
 * place, and an amount at an end of what the table pays lands on that end, where
 * the smallest raise and the all-in are drawn.
 */
export function raisePosition(amount: number, track: RaiseTrack): number {
  const { low, max, largest } = ends(track)
  if (amount <= low) return 0
  if (amount >= max) return 1
  if (amount <= largest) return (amount / largest) * LABEL_POSITION
  return LABEL_POSITION + ((amount - largest) / (max - largest)) * (1 - LABEL_POSITION)
}

/** The reference, where the thumb starts, kept inside what the table pays. */
export function raiseReference(track: RaiseTrack): number {
  const { low, max } = ends(track)
  return clamp(Math.round(track.basis * TRACKS[track.kind].reference), low, max)
}
