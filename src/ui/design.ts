/**
 * The mock-ups are drawn at 390x844 (spec §4). A screen is drawn in a frame of
 * that shape (`frame.ts`), and places itself with the numbers it was designed
 * with, through these three helpers:
 *
 *   x()   horizontal position, proportional to the frame's width
 *   y()   vertical position, proportional to the frame's height
 *   u()   a size — type, a card, a chip, a gap — in design px
 *
 * The difference between them is what they are a share of. A position is the
 * screen's own: `y(844)` is its bottom edge, so a box of the design's shape puts
 * everything exactly where the mock has it, and the same screen on a taller glass
 * spreads down it. A size is not a share of anything a browser can resolve on its
 * own — a font is not a percentage of a box — so `u()` multiplies `--u`, the one
 * design px the frame is worth, which `Stage` writes onto the frame.
 */
export const DESIGN_W = 390;
export const DESIGN_H = 844;

/** A horizontal position or width, in design px. */
export const x = (px: number) => `calc(100% / ${DESIGN_W} * ${px})`;

/** A vertical position, in design px from the top. */
export const y = (px: number) => `calc(100% / ${DESIGN_H} * ${px})`;

/**
 * A size in design px: a font size, a height, a radius, a padding, a gap. It
 * scales with the frame, so a card and the type on it keep the same relation at
 * every size the frame is drawn at.
 */
export const u = (px: number) => `calc(var(--u) * ${px})`;
