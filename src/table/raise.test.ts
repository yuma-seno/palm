import { describe, expect, it } from 'vitest'
import { POT_STEPS, raiseAmount, raisePosition, raiseReference, stepPosition } from './raise'

/**
 * The sheet's own numbers: a pot of 600 the fractions are read against, the
 * smallest legal raise 100, and a stack of 2,000 to climb to.
 */
const track = { pot: 600, min: 100, max: 2000 }

describe('the raise track', () => {
  it('reads a third of the pot, half of it, the pot, one and a half, two', () => {
    expect(POT_STEPS.map((step) => step.fraction)).toEqual([1 / 3, 1 / 2, 1, 1.5, 2])
    expect(POT_STEPS.map((step) => step.label)).toEqual(['1/3', '1/2', '1', '1.5', '2'])
  })

  it('puts those fractions where the design draws them', () => {
    // 2 pots at seven tenths, and the five stand along the first 70% by value.
    expect(stepPosition(2)).toBeCloseTo(0.7)
    expect(stepPosition(1)).toBeCloseTo(0.35)
    expect(stepPosition(1 / 2)).toBeCloseTo(0.175)
    expect(stepPosition(1 / 3)).toBeCloseTo(0.7 / 6)
  })

  it('asks for that fraction of the pot at each of those positions', () => {
    expect(raiseAmount(stepPosition(1 / 3), track)).toBe(200)
    expect(raiseAmount(stepPosition(1 / 2), track)).toBe(300)
    expect(raiseAmount(stepPosition(1), track)).toBe(600)
    expect(raiseAmount(stepPosition(1.5), track)).toBe(900)
    expect(raiseAmount(stepPosition(2), track)).toBe(1200)
  })

  it('asks for the fraction it names, or for the end it cannot reach', () => {
    // A size the table cannot pay is never turned into some other size: it asks
    // for the smallest raise or for the stack. A short stack, a raised preflop
    // and a pot over the stack are the three ways that happens.
    const tracks = [
      track,
      { pot: 600, min: 100, max: 900 },
      { pot: 875, min: 500, max: 1375 },
      { pot: 25, min: 20, max: 2000 },
    ]
    for (const one of tracks) {
      for (const { fraction } of POT_STEPS) {
        const amount = raiseAmount(stepPosition(fraction), one)
        // A mark asks for its own fraction of the pot — to the chip, since a
        // position is a float and half of an odd pot is not a whole one — or
        // for the end it falls outside of.
        if (amount === one.min || amount === one.max) continue
        expect(Math.abs(amount - Math.round(fraction * one.pot))).toBeLessThanOrEqual(1)
      }
    }
  })

  it('starts on half the pot', () => {
    expect(raiseReference(track)).toBe(300)
    expect(raisePosition(raiseReference(track), track)).toBeCloseTo(stepPosition(1 / 2))
  })

  it('climbs from twice the pot to the stack, so a bigger size is still reachable', () => {
    // The far end is not 2 pots: it is the whole stack, and everything between
    // is a fraction of the way from one to the other.
    expect(raiseAmount(0.85, track)).toBe(1600)
    expect(raiseAmount(stepPosition(2) + 0.1, track)).toBeGreaterThan(2 * track.pot)
    const amounts = Array.from({ length: 21 }, (_, index) => raiseAmount(index / 20, track))
    expect(amounts).toEqual([...amounts].sort((a, b) => a - b))
  })

  it('draws the two ends where the smallest raise and the all-in are', () => {
    // The left end is the smallest legal raise and the right end is the stack,
    // so the thumb is on the end when the amount is, whichever way it moved.
    expect(raiseAmount(0, track)).toBe(track.min)
    expect(raisePosition(track.min, track)).toBe(0)
    expect(raiseAmount(1, track)).toBe(track.max)
    expect(raisePosition(track.max, track)).toBe(1)
    expect(raisePosition(raiseAmount(0, track), track)).toBe(0)
    expect(raisePosition(raiseAmount(1, track), track)).toBe(1)
  })

  it('draws the thumb where a stepper put the amount', () => {
    expect(raisePosition(200, track)).toBeCloseTo(stepPosition(1 / 3))
    expect(raisePosition(900, track)).toBeCloseTo(stepPosition(1.5))
    expect(raisePosition(1200, track)).toBeCloseTo(stepPosition(2))
    expect(raisePosition(raiseAmount(0.42, track), track)).toBeCloseTo(0.42)
  })

  it('never asks for less than the smallest legal raise, or more than the stack', () => {
    for (const at of [-1, 0, 0.05, 0.1, 0.5, 0.7, 0.75, 1, 2]) {
      const amount = raiseAmount(at, track)
      expect(amount).toBeGreaterThanOrEqual(track.min)
      expect(amount).toBeLessThanOrEqual(track.max)
    }
  })

  it('opens on the smallest raise where half the pot is under one', () => {
    // Preflop, half of what a caller sees is short of a full raise: the marks
    // stay where they are and ask for the smallest raise, and the thumb sits on
    // the left end with them.
    const preflop = { pot: 100, min: 100, max: 2000 }
    expect(raiseAmount(stepPosition(1 / 3), preflop)).toBe(100)
    expect(raiseAmount(stepPosition(1 / 2), preflop)).toBe(100)
    expect(raiseAmount(stepPosition(1), preflop)).toBe(100)
    expect(raiseAmount(stepPosition(1.5), preflop)).toBe(150)
    expect(raiseReference(preflop)).toBe(100)
  })

  it('keeps every size honest on a stack too short for twice the pot', () => {
    // 900 is a pot and a half: the sizes under it still ask for their fraction,
    // and only the part the stack cannot reach lands on the all-in.
    const short = { pot: 600, min: 100, max: 900 }
    expect(raiseAmount(stepPosition(1 / 3), short)).toBe(200)
    expect(raiseAmount(stepPosition(1 / 2), short)).toBe(300)
    expect(raiseAmount(stepPosition(1), short)).toBe(600)
    expect(raiseAmount(stepPosition(1.5), short)).toBe(900)
    expect(raiseAmount(stepPosition(2), short)).toBe(900)
    expect(raisePosition(900, short)).toBe(1)
  })
})
