import { describe, expect, it } from 'vitest'
import { countUp } from './countUp'

describe('a number counting to what the chips did', () => {
  it('starts from the figure that was on the screen', () => {
    expect(countUp(750, 1500, 0, 640)).toBe(750)
  })

  it('lands exactly on the new figure, and stays there', () => {
    expect(countUp(0, 375, 640, 640)).toBe(375)
    expect(countUp(1250, 875, 900, 640)).toBe(875)
  })

  it('runs out of the old figure and settles onto the new one', () => {
    // Out-quad: half the time is three quarters of the distance, and every step
    // after that is shorter than the one before it — the digits that matter are
    // the last ones, and they are the ones given the time (issue #226).
    expect(countUp(0, 1000, 320, 640)).toBe(750)
    expect(countUp(0, 1000, 160, 640)).toBe(438)
    expect(countUp(0, 1000, 480, 640)).toBe(938)
  })

  it('counts back down as readily as it counts up', () => {
    expect(countUp(1500, 750, 320, 640)).toBe(938)
    expect(countUp(375, 0, 160, 640)).toBe(211)
  })

  it('is the figure itself when there is no time to count in', () => {
    // A phone that asked for no movement is handed the number, not a count.
    expect(countUp(0, 375, 0, 0)).toBe(375)
  })
})
