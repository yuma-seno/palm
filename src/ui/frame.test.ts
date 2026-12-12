import { describe, expect, it } from 'vitest'
import { DESIGN_H, DESIGN_W } from './design'
import { DESIGN_RATIO, appFrame, frameUnit } from './frame'

/** The frame a glass of this size is given, in the words the screen uses. */
const frameOf = (width: number, height: number, turned?: boolean) => {
  const frame = appFrame(width, height, turned ?? width > height)
  return { turned: frame.turned, width: Math.round(frame.width * 100) / 100, height: frame.height }
}

describe('the frame a screen is drawn in', () => {
  it('is the design itself on a glass the design was drawn for', () => {
    expect(frameOf(390, 844)).toEqual({ turned: false, width: 390, height: 844 })
  })

  it('turns a landscape glass so its longer side is the frame’s height', () => {
    // A phone turned is the same screen, not a squashed one: the box is the
    // design's own, lying the other way on the glass.
    expect(frameOf(844, 390)).toEqual({ turned: true, width: 390, height: 844 })
  })

  it('keeps a square glass in a frame of the design’s ratio rather than stretching', () => {
    // 600 of height holds 600 / 2.1641 of width: the felt either side is the
    // price of a screen whose type and cards stay where the design put them.
    expect(frameOf(600, 600)).toEqual({ turned: false, width: 277.25, height: 600 })
    expect(appFrame(600, 600).height / appFrame(600, 600).width).toBeCloseTo(DESIGN_RATIO)
  })

  it('does the same for a narrow phone that is squarer than the design', () => {
    // 320x568 is 1.78 tall for its width where the design is 2.16, so the frame
    // gives up width rather than height: the whole screen is drawn on it.
    expect(frameOf(320, 568)).toEqual({ turned: false, width: 262.46, height: 568 })
  })

  it('fills a glass taller than the design, so a tall phone loses no glass', () => {
    // Nothing is capped on the long side: 412x915 has the design's shape and more,
    // and the frame is both of its sides — the vertical positions spread down it.
    expect(frameOf(412, 915)).toEqual({ turned: false, width: 412, height: 915 })
  })

  it('does not turn a glass less tall than its inset leaves it', () => {
    // The notch shaves the glass's top: 600x600 less 59 is a box wider than it
    // is tall, and read from that box alone the app would lie on its side in a
    // square window. The glass says which way up it is, the box only says how
    // much room there is.
    expect(frameOf(600, 541, false)).toEqual({ turned: false, width: 249.99, height: 541 })
  })

  it('lays a turned frame in the box the notch left, not in the glass', () => {
    // 844x390 less 59 is 844x331 across the frame's width: the frame is the
    // glass's height and the box's width, so nothing of it goes under the notch.
    expect(frameOf(844, 331, true)).toEqual({ turned: true, width: 331, height: 844 })
  })

  it('is nothing on a box with no sides yet', () => {
    // The frame is measured, and a box that has not been laid out reports zeroes.
    expect(appFrame(0, 0)).toEqual({ turned: false, width: 0, height: 0 })
  })
})

describe('one design px of a frame', () => {
  it('is a share of the frame’s width, so a size and a position agree', () => {
    expect(frameUnit(appFrame(DESIGN_W, DESIGN_H))).toBe(1)
    expect(frameUnit(appFrame(320, 568))).toBeCloseTo(262.475 / DESIGN_W)
  })
})
