/**
 * The mock-ups are drawn at 390x844 (spec §4). Screens place themselves with
 * the same numbers they were designed with, through these two helpers:
 *
 *   x()   horizontal position, proportional to the screen width
 *   y()   vertical position, proportional to the screen height
 *
 * Sizes that should not grow with the screen (fonts, cards, chips) stay px.
 */
export const DESIGN_W = 390;
export const DESIGN_H = 844;

/** A horizontal position or width, in design px. */
export const x = (px: number) => `calc(100% / ${DESIGN_W} * ${px})`;

/** A vertical position, in design px from the top. */
export const y = (px: number) => `calc(100% / ${DESIGN_H} * ${px})`;

