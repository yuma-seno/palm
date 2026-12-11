import { describe, expect, it } from 'vitest'
import { fitTier, formatCompact, textWidth, TIERS } from './numbers'

/** The room between the band's two margins at the design's 390. */
const ROOM = 390 - 48

describe('the two numbers at the top of the table', () => {
  it('keeps the design size while the pair fits', () => {
    expect(fitTier('5', '1,250', ROOM)).toBe(0)
    expect(TIERS[0]).toEqual({ bet: 132, stack: 60 })
  })

  it('comes down a tier rather than letting the two meet', () => {
    // A bet of 125 beside a stack of 1,250 is the pair that does not fit.
    expect(fitTier('125', '1,250', ROOM)).toBe(2)
    expect(fitTier('1,250', '12,500', ROOM)).toBeGreaterThan(1)
    expect(fitTier('12,500', '125,000', ROOM)).toBe(TIERS.length - 1)
  })

  it('never goes past the smallest tier, even when nothing fits', () => {
    expect(fitTier('999,999', '999,999', ROOM)).toBe(TIERS.length - 1)
  })

  it('counts the pair, not each number on its own', () => {
    // Either number alone fits the band at the biggest size; together they do not.
    expect(textWidth('999', TIERS[0].bet)).toBeLessThan(ROOM)
    expect(textWidth('999', TIERS[0].bet) * 2).toBeGreaterThan(ROOM)
    expect(fitTier('999', '999', ROOM)).toBeGreaterThan(0)
  })
})

describe('a number in the band', () => {
  it('is chips under six digits', () => {
    expect(formatCompact(0)).toBe('0')
    expect(formatCompact(5)).toBe('5')
    expect(formatCompact(1250)).toBe('1,250')
    expect(formatCompact(99999)).toBe('99,999')
  })

  it('is ten-thousands from six digits up', () => {
    expect(formatCompact(100000)).toBe('10万')
    expect(formatCompact(120000)).toBe('12万')
    expect(formatCompact(125000)).toBe('12.5万')
    expect(formatCompact(1250000)).toBe('125万')
  })
})
