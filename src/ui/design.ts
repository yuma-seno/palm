/**
 * The mock-ups are drawn at 390x844 (spec §4). Screens place themselves with
 * the same numbers they were designed with, through these three helpers:
 *
 *   x()       horizontal position, proportional to the screen width
 *   y()       vertical position on the top half, proportional to the height
 *   thumb()   vertical position on the bottom half, measured from the home
 *             indicator up, so the hand and the stack stay under the thumb
 *             whatever the viewport height is
 *
 * Sizes that should not grow with the screen (fonts, cards, chips) stay px.
 */
export const DESIGN_W = 390;
export const DESIGN_H = 844;
export const SAFE_BOTTOM = 34;

/** A horizontal position or width, in design px. */
export const x = (px: number) => `calc(100% / ${DESIGN_W} * ${px})`;

/** A vertical position on the top half, in design px from the top. */
export const y = (px: number) => `calc(100% / ${DESIGN_H} * ${px})`;

