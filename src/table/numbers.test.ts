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
    expect(formatCompact(0, 'ja')).toBe('0')
    expect(formatCompact(5, 'ja')).toBe('5')
    expect(formatCompact(1250, 'ja')).toBe('1,250')
    expect(formatCompact(99999, 'ja')).toBe('99,999')
  })

  it('is ten-thousands from six digits up, where the language counts in them', () => {
    expect(formatCompact(100000, 'ja')).toBe('10万')
    expect(formatCompact(120000, 'ja')).toBe('12万')
    expect(formatCompact(125000, 'ja')).toBe('12.5万')
    expect(formatCompact(1250000, 'ja')).toBe('125万')
    expect(formatCompact(125000, 'zh-Hans')).toBe('12.5万')
    expect(formatCompact(125000, 'ko')).toBe('12.5만')
  })

  it('is the language’s own unit where it counts in thousands or millions', () => {
    expect(formatCompact(125000, 'en')).toBe('125K')
    expect(formatCompact(1250000, 'en')).toBe('1.3M')
    // The space before a compact unit is a non-breaking one in Portuguese.
    expect(formatCompact(1250000, 'pt-BR').replace(/\s/g, ' ')).toBe('1,3 mi')
  })

  it('groups the digits the way the language groups them', () => {
    expect(formatCompact(1250, 'en')).toBe('1,250')
    expect(formatCompact(1250, 'pt-BR')).toBe('1.250')
  })
})
