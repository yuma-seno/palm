import { describe, expect, it } from 'vitest'
import { raiseAmount, raisePosition, raiseReference, stepPosition, tickAt } from './raise'

/**
 * The sheet's own numbers: a bet of 5 to raise, a stack of 1,250 already out 5,
 * so the smallest legal raise is 10 and the whole stack is 1,255.
 */
const track = { unit: 5, min: 10, max: 1255 }

describe('the raise track', () => {
  it('puts the multiples where the design draws them', () => {
    // 2× at the left end, 3× a fifth along, 5× at six tenths, the stack at the end.
    expect(stepPosition(2)).toBe(0)
    expect(stepPosition(3)).toBeCloseTo(0.2)
    expect(stepPosition(4)).toBeCloseTo(0.4)
    expect(stepPosition(5)).toBeCloseTo(0.6)
  })

  it('asks for that multiple at each of those positions', () => {
    expect(raiseAmount(0, track)).toBe(10)
    expect(raiseAmount(stepPosition(3), track)).toBe(15)
    expect(raiseAmount(stepPosition(4), track)).toBe(20)
    expect(raiseAmount(stepPosition(5), track)).toBe(25)
  })

  it('is the whole stack at the right end', () => {
    expect(raiseAmount(1, track)).toBe(track.max)
  })

  it('starts on three times the bet', () => {
    expect(raiseReference(track)).toBe(15)
    expect(raisePosition(raiseReference(track), track)).toBeCloseTo(0.2)
  })

  it('draws the thumb where a stepper put the amount', () => {
    expect(raisePosition(10, track)).toBeCloseTo(0)
    expect(raisePosition(15, track)).toBeCloseTo(0.2)
    expect(raisePosition(25, track)).toBeCloseTo(0.6)
    expect(raisePosition(track.max, track)).toBeCloseTo(1)
  })

  it('never asks for less than the smallest legal raise, or more than the stack', () => {
    for (const at of [-1, 0, 0.1, 0.5, 0.75, 1, 2]) {
      const amount = raiseAmount(at, track)
      expect(amount).toBeGreaterThanOrEqual(track.min)
      expect(amount).toBeLessThanOrEqual(track.max)
    }
  })

  it('spreads a short stack over the whole track instead of ending at 2×', () => {
    // Six chips is under five times the bet: every position is still reachable.
    const short = { unit: 5, min: 10, max: 16 }
    expect(raiseAmount(0, short)).toBe(10)
    expect(raiseAmount(1, short)).toBe(16)
    expect(raisePosition(16, short)).toBeCloseTo(1)
  })
})

describe('the ruler the track draws', () => {
  it('puts 3× and 4× on the ticks under them, not a hair short', () => {
    // 3× is (1/3) of the way to 5×, and a third of 0.6 is 0.2 only by luck:
    // compared exactly, both would draw on the short tick they miss by an ulp.
    expect(stepPosition(3)).not.toBe(0.2)
    expect(tickAt(stepPosition(3))).toBe(0.2)
    expect(tickAt(stepPosition(4))).toBe(0.4)
    expect(tickAt(stepPosition(5))).toBe(0.6)
  })
})
