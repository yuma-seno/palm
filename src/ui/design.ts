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

/** A vertical position on the bottom half, measured up from the home indicator. */
export const thumb = (designY: number) =>
  `calc(100% - var(--safe-bottom) - ${DESIGN_H - SAFE_BOTTOM - designY}px)`;

/** The vertical grammar from the mock-ups (gen.py). */
export const Y_STATE = 92;
export const Y_BET = 210;
export const Y_COMMIT = 330;
export const HAND_CY = 670;
export const CALL_Y = 700;
export const FEET = 792;
