import { describe, expect, it } from 'vitest'
import { END, SEAT_OUT, TABLE, seatPoint } from './seats'

/**
 * The ring the seats stand on (designs/249 v4): a stadium round the table, cut
 * into one place more than the room has seats, with the dealer's place left empty
 * at the top centre. The numbers below are the design's own chairs, taken from its
 * frame (195, 417) and written here as offsets from it.
 */
const CHAIRS = [
  [81.36, -111.89],
  [142.45, -59.08],
  [156.24, 20.49],
  [116.48, 90.78],
  [41.18, 119.96],
  [-41.18, 119.96],
  [-116.48, 90.78],
  [-156.24, 20.49],
  [-142.45, -59.08],
  [-81.36, -111.89],
]

/** How far outside the table's edge a point stands, in design px. */
function outside({ x, y }: { x: number; y: number }) {
  const straight = TABLE.width - 2 * END
  const fromEnd =
    Math.abs(x) <= straight / 2 ? Math.abs(y) : Math.hypot(Math.abs(x) - straight / 2, y)
  return fromEnd - END
}

describe('the ring of seats', () => {
  it('puts ten seats where the design draws them', () => {
    CHAIRS.forEach(([x, y], seat) => {
      const point = seatPoint(seat, 10)
      expect(point.x).toBeCloseTo(x, 1)
      expect(point.y).toBeCloseTo(y, 1)
    })
  })

  it('stands every chair outside the table rather than on it', () => {
    for (let seat = 0; seat < 10; seat += 1) {
      expect(outside(seatPoint(seat, 10))).toBeCloseTo(SEAT_OUT, 1)
    }
  })

  it('leaves the dealer’s place at the top centre empty', () => {
    // The ring is cut in one more place than the room has seats, and the first
    // seat is one place clockwise of the gap — so the two seats either side of it
    // are the farthest apart any two on the ring are.
    const first = seatPoint(0, 10)
    const last = seatPoint(9, 10)
    expect(first.x).toBeGreaterThan(0)
    expect(last.x).toBeLessThan(0)
    expect(first.y).toBeCloseTo(last.y, 5)
    // …and nothing is drawn where the dealer stands.
    for (let seat = 0; seat < 10; seat += 1) {
      expect(Math.abs(seatPoint(seat, 10).x)).toBeGreaterThan(30)
    }
  })

  it('counts clockwise: the second seat is above and right of the third', () => {
    // Seat 3 is the last of the right-hand end and seat 2 the top of it, so a
    // smaller number is a step back toward the dealer's place.
    expect(seatPoint(1, 10).y).toBeLessThan(seatPoint(2, 10).y)
    expect(seatPoint(1, 10).x).toBeLessThan(seatPoint(2, 10).x)
  })

  it('mirrors itself about the table’s own axis', () => {
    for (let seat = 0; seat < 10; seat += 1) {
      const one = seatPoint(seat, 10)
      const other = seatPoint(9 - seat, 10)
      expect(other.x).toBeCloseTo(-one.x, 5)
      expect(other.y).toBeCloseTo(one.y, 5)
    }
  })

  it('gives every seat of any table a place of its own', () => {
    for (let seats = 2; seats <= 10; seats += 1) {
      const places = Array.from({ length: seats }, (_, seat) => seatPoint(seat, seats))
      const keys = new Set(places.map((point) => `${point.x},${point.y}`))
      expect(keys.size, `${seats} seats`).toBe(seats)
      for (const point of places) expect(outside(point)).toBeCloseTo(SEAT_OUT, 1)
    }
  })
})
