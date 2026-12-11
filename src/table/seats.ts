/**
 * Where a seat sits around the table (designs/111, palm-seat). The ring is a
 * stadium: the seats go round one oval, and the numbering is the table's own.
 */
export interface Ring {
  cx: number
  cy: number
  /** Half the width and half the height of the seat ring, in design px. */
  rx: number
  ry: number
}

export const SEAT_RING: Ring = { cx: 195, cy: 412, rx: 148, ry: 105 }

/** The middle of a seat's circle, in design px. `index` is the seat, from 0. */
export function seatPoint(index: number, seats: number, ring: Ring = SEAT_RING) {
  // Seat 3 (index 2) sits at the bottom centre; each seat after it is one step
  // further round clockwise, which on a screen is a step toward the left.
  const turn = -((index - 2) / seats) * Math.PI * 2
  return { x: ring.cx + ring.rx * Math.sin(turn), y: ring.cy + ring.ry * Math.cos(turn) }
}
