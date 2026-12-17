import { describe, expect, it } from 'vitest'
import { RING } from '../table/seats'
import { CODE_GAP, PLATES, type InvitePlate } from '../ui/RoomInvite'
import { STATUS_GAP, STATUS_TYPE, fitUnit } from './seatWaitFit'

/** The picture's height at unit v, the way the boxes and the capped words add up. */
const height = (v: number, plate: InvitePlate, status: boolean) => {
  const { card, type } = PLATES[plate]
  const cap = Math.min(1, v)
  return (
    (RING.height + card + 2 * CODE_GAP) * v +
    type * cap +
    (status ? STATUS_GAP * v + STATUS_TYPE * cap : 0)
  )
}

const cases = [
  ['first', false],
  ['first', true],
  ['filling', false],
  ['filling', true],
] as const

describe('fitUnit', () => {
  it.each(cases)('leaves the frame unit alone when the room holds it (%s, status %s)', (plate, status) => {
    expect(fitUnit(height(1, plate, status) + 1, 1, plate, status)).toBe(1)
  })

  it.each(cases)('fits the room below one design px (%s, status %s)', (plate, status) => {
    const room = height(0.6, plate, status)
    const v = fitUnit(room, 1, plate, status)
    expect(Math.abs(height(v, plate, status) - room)).toBeLessThan(0.5)
  })

  it.each(cases)('fits the room above one design px, where the type stops growing (%s, status %s)', (plate, status) => {
    const room = height(1.8, plate, status)
    const v = fitUnit(room, 3, plate, status)
    expect(v).toBeGreaterThan(1)
    expect(Math.abs(height(v, plate, status) - room)).toBeLessThan(0.5)
  })

  it('gives the same value for the same input', () => {
    expect(fitUnit(500, 1.4, 'filling', true)).toBe(fitUnit(500, 1.4, 'filling', true))
  })

  it('keeps the frame unit while there is nothing measured yet', () => {
    expect(fitUnit(0, 1.2, 'first', false)).toBe(1.2)
  })
})
