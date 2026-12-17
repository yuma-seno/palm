import { RING } from '../table/seats'
import { CODE_GAP, PLATES, type InvitePlate } from '../ui/RoomInvite'

/** The line under the ring: 24 below it, 15 of type. */
export const STATUS_GAP = 24
export const STATUS_TYPE = 15
export const STATUS_HEIGHT = STATUS_GAP + STATUS_TYPE

/**
 * The design px (`--u`, in px) the picture is drawn in so that it fits `room` px
 * of column, worked out from where the picture is going and never from what it
 * measures now: a measurement taken while the plate or the line is still moving
 * is fed back into the size they move to, and the two chase each other.
 *
 * The picture is boxes in `u()` and words in `t()`, which stops growing at its own
 * px, so its height is `A*v + B*min(1, v)` for a unit `v`. Solved without the cap
 * first (v <= 1), and with it (v > 1) where that answer overshoots. The result is
 * never more than `unit`, the frame's own: the picture is only ever given way.
 */
export function fitUnit(room: number, unit: number, plate: InvitePlate, hasStatus: boolean): number {
  if (!(room > 0)) return unit
  const { card, type } = PLATES[plate]
  const boxes = RING.height + card + 2 * CODE_GAP + (hasStatus ? STATUS_GAP : 0)
  const words = type + (hasStatus ? STATUS_TYPE : 0)
  const small = room / (boxes + words)
  const fit = small <= 1 ? small : (room - words) / boxes
  return Math.min(unit, fit)
}
