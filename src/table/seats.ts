/**
 * The table as the seats see it (designs/249 v4): a stadium — a straight top and
 * bottom with half-circle ends, the shape a poker table is drawn in — and the
 * seats stand outside its edge rather than on it.
 *
 * The places are the ring's, not the table's: the stadium a seat's centre sits on
 * is the table grown by `SEAT_OUT`. That ring is cut into one place more than the
 * room has seats, and the extra place — the top centre — is the dealer's, left
 * empty so the seats say where the dealer stands. Seat 1 is the first place
 * clockwise from it.
 */

/** The table seen from above, in design px: the box it is drawn in. */
export const TABLE = { width: 260, height: 184 }

/** The radius of its ends: half its height, so its top and bottom are 76 long. */
export const END = TABLE.height / 2

/** How far outside the table's edge a seat's centre stands. */
export const SEAT_OUT = 28

/** A seat's own radius: 44 across, which is also the target a thumb gets. */
export const SEAT = 22

/** The box the whole picture takes: the table, and a seat's radius round it. */
export const RING = {
  width: TABLE.width + (SEAT_OUT + SEAT) * 2,
  height: TABLE.height + (SEAT_OUT + SEAT) * 2,
}

export interface Point {
  x: number
  y: number
}

/** A drawing's coordinate: two places of a design px is finer than any screen. */
const round = (px: number) => Math.round(px * 100) / 100

/**
 * The middle of a seat's circle, in design px from the ring's centre — which is
 * the table's own middle. `index` is the seat from 0, `seats` the room's.
 */
export function seatPoint(index: number, seats: number): Point {
  const reach = END + SEAT_OUT
  const straight = TABLE.width - 2 * END
  const perimeter = 2 * straight + 2 * Math.PI * reach
  // Round the ring clockwise from the dealer's empty place at the top centre.
  let along = (perimeter / (seats + 1)) * (index + 1)
  const point = (x: number, y: number): Point => ({ x: round(x), y: round(y) })

  // The right half of the top, up to where the end's arc begins.
  if (along <= straight / 2) return point(along, -reach)
  along -= straight / 2
  // The right end, a half circle round (straight / 2, 0).
  if (along <= Math.PI * reach) {
    const turn = along / reach
    return point(straight / 2 + reach * Math.sin(turn), -reach * Math.cos(turn))
  }
  along -= Math.PI * reach
  // The bottom, right to left.
  if (along <= straight) return point(straight / 2 - along, reach)
  along -= straight
  // The left end.
  if (along <= Math.PI * reach) {
    const turn = along / reach
    return point(-straight / 2 - reach * Math.sin(turn), reach * Math.cos(turn))
  }
  along -= Math.PI * reach
  // The last of the top, reaching the dealer's place again.
  return point(-along, -reach)
}
