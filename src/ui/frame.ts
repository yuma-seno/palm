import { DESIGN_H, DESIGN_W } from './design'

/**
 * The box a screen is drawn in, and whether it has to be turned to lie in it: the
 * design's own shape — 390 x 844 — laid on the glass whichever way the glass is
 * held.
 *
 * Two things follow from it, and nothing else in the app decides either of them:
 *
 * - The longer side of the glass is the frame's height. A phone held sideways is
 *   the same screen as one held upright, turned: the browser cannot say which way
 *   the phone was turned, so one direction is chosen — the glass's own, which
 *   `Stage` reads and hands in as `turned`.
 * - The design's own ratio is a ceiling on how square the frame may be. A glass
 *   more square than 390:844 — a tablet, a small phone, a browser window — gets a
 *   frame of the design's ratio in the middle of it, with the felt either side,
 *   rather than a stretched screen whose type and cards cross each other. A glass
 *   taller than the design keeps the whole of the glass: the frame is its two
 *   sides, and the vertical positions stretch as they always have.
 *
 * The frame is in the glass's pixels: `width` x `height` is the box before
 * `turned` is applied, so a turned frame is a landscape glass's height by its
 * width. Every screen places itself by a share of that box (`x()`, `y()`) and
 * sizes itself in its design px (`u()`), which is what keeps the picture the same
 * picture at every size.
 */
export type Frame = { turned: boolean; width: number; height: number }

/** A frame of the design's own size: what a screen alone, with no glass round it, is drawn in. */
export const DESIGN_FRAME: Frame = { turned: false, width: DESIGN_W, height: DESIGN_H }

/** How tall the design is for its width: 844/390, the squarest a frame may be. */
export const DESIGN_RATIO = DESIGN_H / DESIGN_W

/**
 * The frame a box of `width` x `height` holds — the box the frame has to fit in,
 * which is the glass less the notch's inset — turned when the glass it is on is
 * `turned`. The glass's own shape is passed in rather than read from the box,
 * because the inset shaves the glass's top and leaves a square glass looking
 * wider than it is tall: decided from the box, a laptop window just off square
 * would draw the whole app sideways.
 */
export function appFrame(width: number, height: number, turned = width > height): Frame {
  if (width <= 0 || height <= 0) return { turned, width: 0, height: 0 }
  // The side the frame's height lies along, and the side it has to fit across.
  const along = turned ? width : height
  const across = turned ? height : width
  return {
    turned,
    // The ceiling on how square the frame may be: the narrowest frame of the
    // design's ratio is `along / DESIGN_RATIO` wide, and a glass with more room
    // across than that spreads its own width rather than leaving it empty.
    width: Math.min(across, along / DESIGN_RATIO),
    height: along,
  }
}

/** One design px on this frame, in its own pixels: what `u()` multiplies. */
export const frameUnit = (frame: Frame): number => frame.width / DESIGN_W
