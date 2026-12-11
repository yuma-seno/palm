import { describe, expect, it } from 'vitest'
import { SEAT_RING, seatPoint } from './seats'

describe('the seat ring', () => {
  it('puts the third seat at the front, under your thumb', () => {
    const third = seatPoint(2, 10)
    expect(third.x).toBeCloseTo(SEAT_RING.cx)
    expect(third.y).toBeCloseTo(SEAT_RING.cy + SEAT_RING.ry)
  })

  it('counts round clockwise: the fourth seat is to its left, the second to its right', () => {
    expect(seatPoint(3, 10).x).toBeLessThan(SEAT_RING.cx)
    expect(seatPoint(1, 10).x).toBeGreaterThan(SEAT_RING.cx)
    // Both are on the near side, either side of the seat in front.
    expect(seatPoint(3, 10).y).toBeGreaterThan(SEAT_RING.cy)
    expect(seatPoint(1, 10).y).toBeGreaterThan(SEAT_RING.cy)
  })

  it('puts eight and nine opposite', () => {
    expect(seatPoint(7, 10).y).toBeCloseTo(SEAT_RING.cy - SEAT_RING.ry)
  })

  it('gives every seat of a full table a place of its own', () => {
    const places = Array.from({ length: 10 }, (_, seat) => seatPoint(seat, 10))
    const keys = new Set(places.map((point) => `${Math.round(point.x)},${Math.round(point.y)}`))
    expect(keys.size).toBe(10)
  })

  it('keeps a smaller table on the same ring', () => {
    // The ring is the room's size, not the biggest table's: seat 3 is still in
    // front, and six seats still get six places around the oval.
    expect(seatPoint(2, 6).y).toBeCloseTo(SEAT_RING.cy + SEAT_RING.ry)
    const places = Array.from({ length: 6 }, (_, seat) => seatPoint(seat, 6))
    expect(new Set(places.map((point) => `${Math.round(point.x)},${Math.round(point.y)}`)).size).toBe(6)
  })
})
