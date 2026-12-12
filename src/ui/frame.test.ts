import { describe, expect, it } from 'vitest'
import { DESIGN_H, DESIGN_W } from './design'
import { DESIGN_RATIO, SQUAREST_RATIO, TALLEST_RATIO, appFrame, frameUnit } from './frame'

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

  it('does not turn a glass less tall than its inset leaves it', () => {
    // The notch shaves the glass's top: 600x600 less 59 is a box wider than it
    // is tall, and read from that box alone the app would lie on its side in a
    // square window. The glass says which way up it is, the box only says how
    // much room there is.
    expect(frameOf(600, 541, false)).toEqual({ turned: false, width: 360.67, height: 541 })
  })

  it('is nothing on a box with no sides yet', () => {
    // The frame is measured, and a box that has not been laid out reports zeroes.
    expect(appFrame(0, 0)).toEqual({ turned: false, width: 0, height: 0 })
  })
})

describe('the shape the glass gives the frame', () => {
  it('is the glass’s own on a phone squarer than the design', () => {
    // 320x568 is 1.78 tall for its width where the design is 2.16. It is a phone
    // — the range a phone's screen is drawn at reaches down to 3:2 — so the whole
    // glass is the screen: no felt either side, and the type scaled to it.
    expect(frameOf(320, 568)).toEqual({ turned: false, width: 320, height: 568 })
  })

  it('is the glass’s own on a phone taller than the design, up to 12:5', () => {
    // 412x915 (2.22) and 390x844 (2.16) are both phones; so is 400x960 exactly at
    // the tallest bound. Nothing is letterboxed for being the shape it is.
    expect(frameOf(412, 915)).toEqual({ turned: false, width: 412, height: 915 })
    expect(frameOf(400, 960)).toEqual({ turned: false, width: 400, height: 960 })
  })

  it('is the glass’s own anywhere inside the bounds, and the bound past them', () => {
    // 500x800 is 1.6 and 375x800 is 2.13: both inside, both the whole glass.
    expect(frameOf(500, 800)).toEqual({ turned: false, width: 500, height: 800 })
    expect(frameOf(375, 800)).toEqual({ turned: false, width: 375, height: 800 })
    // 375x1024 is 2.73 — a window, not a phone. The frame is the tallest a screen
    // is drawn at, 12:5, with the felt top and bottom.
    expect(frameOf(375, 1024)).toEqual({ turned: false, width: 375, height: 900 })
    expect(appFrame(375, 1024).height / appFrame(375, 1024).width).toBeCloseTo(TALLEST_RATIO)
  })

  it('is the squarest screen there is on a glass squarer than 3:2', () => {
    // A square window — a tablet, a laptop stood on its end — is drawn as a 3:2
    // phone in the middle of it: 600 of height holds 400 of width, and the felt
    // either side is the price of a screen whose type and cards stay apart.
    expect(frameOf(600, 600)).toEqual({ turned: false, width: 400, height: 600 })
    expect(appFrame(600, 600).height / appFrame(600, 600).width).toBeCloseTo(SQUAREST_RATIO)
    expect(frameOf(1000, 700, false)).toEqual({ turned: false, width: 466.67, height: 700 })
  })

  it('keeps the design’s ratio inside the range it is a phone at', () => {
    // The design is neither bound: 2.16 is a phone, so a glass of that shape is
    // the design's own two sides and the picture is the mock-up's.
    expect(DESIGN_RATIO).toBeGreaterThan(SQUAREST_RATIO)
    expect(DESIGN_RATIO).toBeLessThan(TALLEST_RATIO)
  })

  it('lays a turned frame in the box the notch left, not in the glass', () => {
    // 844x390 less 59 is 844x331 across the frame's width. Taller than a phone
    // for that width (2.55), so the frame is 12:5 of the 331: nothing of it goes
    // under the notch, and nothing of it runs down the whole glass either.
    expect(frameOf(844, 331, true)).toEqual({ turned: true, width: 331, height: 794.4 })
  })
})

describe('one design px of a frame', () => {
  it('is a share of the frame’s width, so a size and a position agree', () => {
    expect(frameUnit(appFrame(DESIGN_W, DESIGN_H))).toBe(1)
    // A phone narrower than the design is drawn narrower rather than
    // letterboxed, so one design px of it is a share of its own width.
    expect(frameUnit(appFrame(320, 568))).toBeCloseTo(320 / DESIGN_W)
  })
})
