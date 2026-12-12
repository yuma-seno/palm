import { describe, expect, it } from 'vitest'
import {
  LABEL_POSITION,
  TRACKS,
  raiseAmount,
  raisePosition,
  raiseReference,
  stepPosition,
  type RaiseTrack,
} from './raise'

/**
 * The two tracks, in chips: a bet read against a pot of 600 with the smallest bet
 * 100 and a stack of 2,000 to climb to, and a raise read against the 500 the
 * round costs to match, with a raise to 1,000 and a stack of 3,000.
 */
const bet: RaiseTrack = { kind: 'bet', basis: 600, min: 100, max: 2000 }
const raise: RaiseTrack = { kind: 'raise', basis: 500, min: 1000, max: 3000 }

describe('the raise track', () => {
  it('labels a bet in fractions of the pot and a raise in multiples of the size', () => {
    expect(TRACKS.bet.steps.map((step) => step.multiple)).toEqual([1 / 3, 1 / 2, 1, 1.5, 2])
    expect(TRACKS.bet.steps.map((step) => step.label)).toEqual(['1/3', '1/2', '1', '1.5', '2'])
    expect(TRACKS.raise.steps.map((step) => step.multiple)).toEqual([2, 3, 4, 5])
    expect(TRACKS.raise.steps.map((step) => step.label)).toEqual(['2', '3', '4', '5'])
  })

  it('puts those multiples where the design draws them', () => {
    // The largest label of each track sits at seven tenths, and the rest stand
    // along the first 70% by value.
    expect(stepPosition('bet', 2)).toBeCloseTo(LABEL_POSITION)
    expect(stepPosition('bet', 1)).toBeCloseTo(0.35)
    expect(stepPosition('bet', 1 / 2)).toBeCloseTo(0.175)
    expect(stepPosition('bet', 1 / 3)).toBeCloseTo(LABEL_POSITION / 6)
    expect(stepPosition('raise', 5)).toBeCloseTo(LABEL_POSITION)
    expect(stepPosition('raise', 4)).toBeCloseTo(LABEL_POSITION * (4 / 5))
    expect(stepPosition('raise', 3)).toBeCloseTo(LABEL_POSITION * (3 / 5))
    expect(stepPosition('raise', 2)).toBeCloseTo(LABEL_POSITION * (2 / 5))
  })

  it('asks for that fraction of the pot at each of a bet’s marks', () => {
    expect(raiseAmount(stepPosition('bet', 1 / 3), bet)).toBe(200)
    expect(raiseAmount(stepPosition('bet', 1 / 2), bet)).toBe(300)
    expect(raiseAmount(stepPosition('bet', 1), bet)).toBe(600)
    expect(raiseAmount(stepPosition('bet', 1.5), bet)).toBe(900)
    expect(raiseAmount(stepPosition('bet', 2), bet)).toBe(1200)
  })

  it('asks for that multiple of the size to match at each of a raise’s marks', () => {
    // 500 to match: 2× is 1,000, the reference 3× is 1,500, 5× is 2,500 — the
    // round's total either way, not the chips on top of the 500.
    expect(raiseAmount(stepPosition('raise', 2), raise)).toBe(1000)
    expect(raiseAmount(stepPosition('raise', 3), raise)).toBe(1500)
    expect(raiseAmount(stepPosition('raise', 4), raise)).toBe(2000)
    expect(raiseAmount(stepPosition('raise', 5), raise)).toBe(2500)
  })

  it('asks for the multiple it names, or for the end it cannot reach', () => {
    // A size the table cannot pay is never turned into some other size: it asks
    // for the smallest raise or for the stack. A short stack, a raised preflop
    // and a call bigger than the stack are the ways that happens.
    const tracks: RaiseTrack[] = [
      bet,
      { ...bet, max: 900 },
      { ...bet, basis: 875, min: 500, max: 1375 },
      { ...bet, basis: 25, min: 20, max: 2000 },
      raise,
      { ...raise, max: 1200 },
      { ...raise, basis: 2000, min: 2500, max: 6000 },
    ]
    for (const one of tracks) {
      for (const { multiple } of TRACKS[one.kind].steps) {
        const amount = raiseAmount(stepPosition(one.kind, multiple), one)
        // A mark asks for its own multiple of what the track counts — to the
        // chip, since a position is a float — or for the end it falls outside of.
        if (amount === one.min || amount === one.max) continue
        expect(Math.abs(amount - Math.round(multiple * one.basis))).toBeLessThanOrEqual(1)
      }
    }
  })

  it('opens on half the pot for a bet, and on three times the size for a raise', () => {
    expect(raiseReference(bet)).toBe(300)
    expect(raisePosition(raiseReference(bet), bet)).toBeCloseTo(stepPosition('bet', 1 / 2))
    expect(raiseReference(raise)).toBe(1500)
    expect(raisePosition(raiseReference(raise), raise)).toBeCloseTo(stepPosition('raise', 3))
  })

  it('climbs from the largest label to the stack, so a bigger size is still reachable', () => {
    // The far end is not the last label: it is the whole stack, and everything
    // between is a fraction of the way from one to the other.
    expect(raiseAmount(0.85, bet)).toBe(1600)
    expect(raiseAmount(stepPosition('bet', 2) + 0.1, bet)).toBeGreaterThan(2 * bet.basis)
    expect(raiseAmount(0.85, raise)).toBe(2750)
    expect(raiseAmount(stepPosition('raise', 5) + 0.1, raise)).toBeGreaterThan(5 * raise.basis)
    for (const one of [bet, raise]) {
      const amounts = Array.from({ length: 21 }, (_, index) => raiseAmount(index / 20, one))
      expect(amounts).toEqual([...amounts].sort((a, b) => a - b))
    }
  })

  it('draws the two ends where the smallest raise and the all-in are', () => {
    // The left end is the smallest legal total and the right end is the stack,
    // so the thumb is on the end when the amount is, whichever way it moved.
    for (const one of [bet, raise]) {
      expect(raiseAmount(0, one)).toBe(one.min)
      expect(raisePosition(one.min, one)).toBe(0)
      expect(raiseAmount(1, one)).toBe(one.max)
      expect(raisePosition(one.max, one)).toBe(1)
      expect(raisePosition(raiseAmount(0, one), one)).toBe(0)
      expect(raisePosition(raiseAmount(1, one), one)).toBe(1)
    }
  })

  it('draws the thumb where a stepper put the amount', () => {
    expect(raisePosition(200, bet)).toBeCloseTo(stepPosition('bet', 1 / 3))
    expect(raisePosition(1200, bet)).toBeCloseTo(stepPosition('bet', 2))
    expect(raisePosition(1500, raise)).toBeCloseTo(stepPosition('raise', 3))
    expect(raisePosition(2000, raise)).toBeCloseTo(stepPosition('raise', 4))
    for (const one of [bet, raise]) {
      expect(raisePosition(raiseAmount(0.42, one), one)).toBeCloseTo(0.42)
    }
  })

  it('never asks for less than the smallest legal total, or more than the stack', () => {
    for (const one of [bet, raise]) {
      for (const at of [-1, 0, 0.05, 0.1, 0.5, 0.7, 0.75, 1, 2]) {
        const amount = raiseAmount(at, one)
        expect(amount).toBeGreaterThanOrEqual(one.min)
        expect(amount).toBeLessThanOrEqual(one.max)
      }
    }
  })

  it('opens on the smallest raise where half the pot is under one', () => {
    // Preflop, half of what a caller sees is short of a full bet: the marks stay
    // where they are and ask for the smallest bet, and the thumb sits on the
    // left end with them.
    const preflop = { ...bet, basis: 100, min: 100 }
    expect(raiseAmount(stepPosition('bet', 1 / 3), preflop)).toBe(100)
    expect(raiseAmount(stepPosition('bet', 1 / 2), preflop)).toBe(100)
    expect(raiseAmount(stepPosition('bet', 1), preflop)).toBe(100)
    expect(raiseAmount(stepPosition('bet', 1.5), preflop)).toBe(150)
    expect(raiseReference(preflop)).toBe(100)
  })

  it('opens on the stack where three times the size is more than it', () => {
    // 500 to match and a stack that reaches 1,200: three times the size is
    // 1,500, which the table cannot pay, so the sheet opens on the all-in.
    const shallow = { ...raise, max: 1200 }
    expect(raiseReference(shallow)).toBe(1200)
    expect(raisePosition(raiseReference(shallow), shallow)).toBe(1)
  })

  it('keeps every size honest on a stack too short for the largest label', () => {
    // 900 is a pot and a half: the sizes under it still ask for their fraction,
    // and only the part the stack cannot reach lands on the all-in.
    const short = { ...bet, max: 900 }
    expect(raiseAmount(stepPosition('bet', 1 / 3), short)).toBe(200)
    expect(raiseAmount(stepPosition('bet', 1 / 2), short)).toBe(300)
    expect(raiseAmount(stepPosition('bet', 1), short)).toBe(600)
    expect(raiseAmount(stepPosition('bet', 1.5), short)).toBe(900)
    expect(raiseAmount(stepPosition('bet', 2), short)).toBe(900)
    expect(raisePosition(900, short)).toBe(1)
  })
})
