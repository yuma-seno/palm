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

  it('starts on half the pot', () => {
    expect(raiseReference(track)).toBe(300)
    expect(raisePosition(raiseReference(track), track)).toBeCloseTo(stepPosition(1 / 2))
  })

  it('climbs from twice the pot to the stack, so a bigger size is still reachable', () => {
    // The far end is not 2 pots: it is the whole stack, and everything between
    // is a fraction of the way from one to the other.
    expect(raiseAmount(0.85, track)).toBe(1600)
    expect(raiseAmount(stepPosition(2) + 0.1, track)).toBeGreaterThan(2 * track.pot)
    expect(raiseAmount(1, track)).toBe(track.max)
    const amounts = Array.from({ length: 21 }, (_, index) => raiseAmount(index / 20, track))
    expect(amounts).toEqual([...amounts].sort((a, b) => a - b))
  })

  it('draws the thumb where a stepper put the amount', () => {
    expect(raisePosition(200, track)).toBeCloseTo(stepPosition(1 / 3))
    expect(raisePosition(900, track)).toBeCloseTo(stepPosition(1.5))
    expect(raisePosition(1200, track)).toBeCloseTo(stepPosition(2))
    expect(raisePosition(track.max, track)).toBeCloseTo(1)
    expect(raisePosition(raiseAmount(0.42, track), track)).toBeCloseTo(0.42)
  })

  it('never asks for less than the smallest legal raise, or more than the stack', () => {
    for (const at of [-1, 0, 0.05, 0.1, 0.5, 0.7, 0.75, 1, 2]) {
      const amount = raiseAmount(at, track)
      expect(amount).toBeGreaterThanOrEqual(track.min)
      expect(amount).toBeLessThanOrEqual(track.max)
    }
  })

  it('keeps the fraction and clamps the amount where half the pot is under a raise', () => {
    // Preflop, half of what a caller sees is short of a full raise: the labels
    // stay where they are and the amount is the smallest one the engine takes.
    const preflop = { pot: 100, min: 100, max: 2000 }
    expect(raiseAmount(stepPosition(1 / 3), preflop)).toBe(100)
    expect(raiseAmount(stepPosition(1 / 2), preflop)).toBe(100)
    expect(raiseAmount(stepPosition(1), preflop)).toBe(100)
    expect(raiseAmount(stepPosition(1.5), preflop)).toBe(150)
    expect(raiseReference(preflop)).toBe(100)
  })

  it('spreads a short stack over the whole track instead of ending at twice the pot', () => {
    // 900 is a pot and a half: every position is still reachable.
    const short = { pot: 600, min: 100, max: 900 }
    expect(raiseAmount(0, short)).toBe(100)
    expect(raiseAmount(1, short)).toBe(900)
    expect(raisePosition(900, short)).toBeCloseTo(1)
  })
})
