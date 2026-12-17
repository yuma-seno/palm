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

/** A size in design px: a font size, a height, a radius, a padding, a gap. It
 * scales with the frame, so a card and the type on it keep the same relation at
 * every size the frame is drawn at. It is what a box, a line and a position are
 * drawn in: those are the layout, and a layout that does not move with the frame
 * comes apart on a small one.
 *
 * A word is not laid out that way (see `t()`).
 */
export const u = (px: number) => `calc(var(--u) * ${px})`;

/**
 * A type size in design px, capped at its own px: the design's size on any frame
 * that is at least the design's width, and a share of the frame's unit on one
 * that is narrower — `min(px, u(px))`. This is the one place that decides it.
 *
 * The type on the screens a player reads is the size it was drawn at, not a
 * share of the glass: a browser window twice the phone is not a screen with
 * twice the words on it. What the type does follow is a frame too narrow to hold
 * it — a phone smaller than the design — where a word left at its design size
 * runs into the card beside it. Below the design's width the cap and the unit
 * agree, so the word keeps the same relation to every box on the screen; above
 * it the boxes widen round a word that stays put.
 *
 * The dealer and the table are drawn wholly in `u()` instead: a card taken
 * across the room is read at the size of the picture, not of the word.
 */
export const t = (px: number) => `min(${px}px, calc(var(--u) * ${px}))`;

/**
 * The beat a piece of a screen moves in when the state changed rather than the
 * person (designs/249 v4): the plate the room's code is on changes size, the
 * table slides, the line under it fades in. A press answers at once — nothing
 * here delays what a finger just asked for.
 */
export const MOVE_MS = 240;

/**
 * The size `t()` gives, as a number, for the places a CSS length cannot go: an
 * SVG's own width, a font size in a viewBox, a drawing measured before it is
 * placed. `unit` is `frameUnit` of the frame it is drawn in (`useUnit()`).
 */
export const capped = (px: number, unit: number) => Math.min(px, px * unit);

/**
 * A word's size capped by the room it is written in: the design's px, no larger
 * than the frame's unit gives, and no larger than `room` px holds at `line` — so
 * a word written between two places on the screen is as big as the room between
 * them, and the design's own size wherever that room is the design's.
 *
 * This is the second way a word gives way, after `t()`. A word is sized from the
 * frame's width and the places it is written between are shares of the frame's
 * height, so on a frame squarer than the design's the design's size can be more
 * than the room there is: the showdown's result over the line naming the stack it
 * left. Where the room is enough, the cap decides and nothing changes.
 */
export const fitText = (px: number, room: number, line = 1.05) =>
  `min(${px}px, calc(var(--u) * ${px}), ${Math.max(0, Math.round((room / line) * 100) / 100)}px)`;

/** The air a box keeps above the frame's bottom edge: the odds card's own 12 from the left edge. */
export const FOOT = 12;

/**
 * A top that gives way to the frame's bottom: `y(top)` on a frame tall enough for
 * the box and `FOOT` under it, and the frame's bottom less those on one that is not.
 *
 * `y()` is a place, a share of the frame's height, while the box is a size in
 * `u()`, a share of its width. On a frame squarer than the design's the height
 * shrinks and the size does not, so a box placed by `y()` alone runs off the
 * bottom edge (issue #271). Keeping the design's whole band under the box instead
 * (its own 50-odd of air) shrinks only the air above it and lifts the box too far
 * (issue #337), so the box keeps a fixed `FOOT` and nothing more.
 */
export const fitBottom = (top: number, height: number) =>
  `min(${y(top)}, calc(100% - ${u(height + FOOT)}))`;
