import { describe, expect, it } from 'vitest'
import { FOLD_THRESHOLD, foldArmed } from './foldThreshold'

describe('foldArmed', () => {
  it('arms only past the threshold, never at it', () => {
    expect(foldArmed(FOLD_THRESHOLD)).toBe(false)
    expect(foldArmed(FOLD_THRESHOLD + 1)).toBe(true)
  })

  it('a resting thumb or a downward travel never arms', () => {
    expect(foldArmed(0)).toBe(false)
    expect(foldArmed(-30)).toBe(false)
  })
})
