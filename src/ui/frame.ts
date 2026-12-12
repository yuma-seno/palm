import { DESIGN_H, DESIGN_W } from './design'

/**
 * The box a screen is drawn in, and whether it has to be turned to lie in it: the
 * design's own shape — 390 x 844 — laid on the glass whichever way the glass is
 * held.
 *
 * Three things follow from it, and nothing else in the app decides any of them:
 *
 * - The longer side of the glass is the frame's height. A phone held sideways is
 *   the same screen as one held upright, turned: the browser cannot say which way
 *   the phone was turned, so one direction is chosen — the glass's own, which
 *   `Stage` reads and hands in as `turned`.
 * - The glass's own shape is kept, between the two bounds a phone's UI is drawn
 *   within (`SQUAREST_RATIO`, `TALLEST_RATIO`). A 320 x 568 phone is 1.78 tall
 *   for its width and the frame is the whole of it; so is the design's 2.16; and
 *   so is a 500 x 800 window. Forcing every glass to the design's ratio is what
 *   left the felt either side of a perfectly usable screen.
 * - Only a glass past a bound is cut to that bound: a square window — a tablet, a
 *   laptop held upright — is drawn as the squarest phone there is, with the felt
 *   either side, and a window taller than any phone as the tallest one, with the
 *   felt top and bottom. The bound is where a screen stops being a phone's
 *   screen: below it the type and the cards would cross each other, above it the
 *   whole page is a column with nothing to put in it.
 *
 * The frame is in the glass's pixels: `width` x `height` is the box before
 * `turned` is applied, so a turned frame is a landscape glass's height by its
 * width. Every screen places itself by a share of that box (`x()`, `y()`) and
 * sizes itself in its design px (`u()`, and `t()` for a word), which is what
 * keeps the picture the same picture at every size.
 */
export type Frame = { turned: boolean; width: number; height: number }

/** A frame of the design's own size: what a screen alone, with no glass round it, is drawn in. */
export const DESIGN_FRAME: Frame = { turned: false, width: DESIGN_W, height: DESIGN_H }

/** How tall the design is for its width: 844/390. */
export const DESIGN_RATIO = DESIGN_H / DESIGN_W

/**
 * The squarest glass a screen is drawn at its own shape on: 3:2, a phone's screen
 * at its shortest — the 320 x 480 of an old one, the squarer half of a foldable
 * opened. Squarer than this the frame is a 3:2 box in the middle of the glass:
 * the screens are drawn down a column, and 844 design px of column in a box
 * shorter than 585 leaves the type and the cards no room between them.
 */
export const SQUAREST_RATIO = 3 / 2

/**
 * The tallest glass a screen is drawn at its own shape on: 12:5, a little taller
 * than the tallest phone (390:844 is 2.16, a 21:9 phone 2.33). Taller than this
 * the frame is a 12:5 box, because past it the design has no more column to give:
 * a 375 x 1024 window is drawn as 375 x 900 with the felt top and bottom rather
 * than as a 1024-tall picture whose vertical positions have all run together.
 */
export const TALLEST_RATIO = 12 / 5

/**
 * The frame a box of `width` x `height` holds — the box the frame has to fit in,
 * which is the glass less the notch's inset — turned when the glass it is on is
 * `turned`. The glass's own shape is passed in rather than read from the box,
 * because the inset shaves the glass's top and leaves a square glass looking
 * wider than it is tall: decided from the box, a laptop window just off square
 * would draw the whole app sideways.
 *
 * This is the one place the shape of a screen is decided: the frame is the glass
 * inside the two bounds, and the bound past the glass's own shape otherwise.
 * Nothing on a screen clamps, stretches or letterboxes itself.
 */
export function appFrame(width: number, height: number, turned = width > height): Frame {
  if (width <= 0 || height <= 0) return { turned, width: 0, height: 0 }
  // The side the frame's height lies along, and the side it has to fit across.
  const along = turned ? width : height
  const across = turned ? height : width
  // How tall the frame is for its width: the glass's own, less the bounds. Each
  // side is the room there is, or what the bound leaves of it, whichever is less
  // — a glass inside the bounds is its own two sides.
  const shape = Math.min(Math.max(along / across, SQUAREST_RATIO), TALLEST_RATIO)
  return {
    turned,
    width: Math.min(across, along / shape),
    height: Math.min(along, across * shape),
  }
}

/** One design px on this frame, in its own pixels: what `u()` multiplies. */
export const frameUnit = (frame: Frame): number => frame.width / DESIGN_W
