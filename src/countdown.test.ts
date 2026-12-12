import { describe, expect, it } from 'vitest'
import { countdownFraction } from './countdown'

describe('the room’s countdown to the next hand', () => {
  it('is empty at the change it is measured from and full when the room deals', () => {
    expect(countdownFraction(1_000, 6_000, 1_000)).toBe(0)
    expect(countdownFraction(1_000, 6_000, 3_500)).toBe(0.5)
    expect(countdownFraction(1_000, 6_000, 6_000)).toBe(1)
  })

  it('stays at its ends when the phone hears about the wait late', () => {
    // A snapshot that arrived after the room had already dealt is a bar that is
    // full, not one that runs backwards.
    expect(countdownFraction(1_000, 6_000, 0)).toBe(0)
    expect(countdownFraction(1_000, 6_000, 99_000)).toBe(1)
    // A wait with no length behind it is one the room has run out.
    expect(countdownFraction(6_000, 6_000, 6_000)).toBe(1)
  })
})
