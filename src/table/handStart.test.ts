import { describe, expect, it } from 'vitest'
import { startsHand } from './handStart'

describe('startsHand', () => {
  it('is the deal, not the streets it goes on to', () => {
    expect(startsHand('preflop')).toBe(true)
    for (const phase of ['flop', 'turn', 'river'] as const) expect(startsHand(phase)).toBe(false)
  })

  it('neither the wait before a deal nor the showdown after it is a new hand', () => {
    expect(startsHand('waiting')).toBe(false)
    expect(startsHand('showdown')).toBe(false)
  })
})
