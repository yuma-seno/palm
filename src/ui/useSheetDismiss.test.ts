import { describe, expect, it } from 'vitest'
import { dismisses } from './useSheetDismiss'

/**
 * When a sheet is let go by its handle: the swipe down has to carry the sheet
 * 80 of the design's pixels, and anything shorter — or upward — puts it back
 * where it was. A thumb resting on the handle never travels that far, and one
 * movement of a swipe does.
 */
describe('a sheet let go by its handle', () => {
  it('closes when the swipe carried it 80 or further down', () => {
    expect(dismisses(80)).toBe(true)
    expect(dismisses(180)).toBe(true)
  })

  it('goes back when the swipe was shorter than that, or upward', () => {
    expect(dismisses(79)).toBe(false)
    expect(dismisses(0)).toBe(false)
    expect(dismisses(-180)).toBe(false)
  })
})
