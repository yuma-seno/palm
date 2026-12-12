/**
 * The dealer's board lies landscape, while the phone in the dealer's hand is
 * usually upright. Rather than ask for the phone to be turned, the board is
 * turned into the screen: it is drawn in a landscape box, and that box is
 * centred and rotated a quarter turn, so the board lies landscape on a phone that
 * was never turned.
 *
 * Swapping the sides rather than rotating the screen is what keeps the board's
 * own layout untouched — every position on it is a share of its box, and the box
 * is told what it now is.
 */
export type BoardBox = { turned: boolean; width: number; height: number }

/** The box the design draws the board in (designs/111). */
export const BOARD_W = 844
export const BOARD_H = 390

/**
 * The box to draw the board in, and whether it has to be turned to lie in it:
 * the largest box of the design's own 844 x 390 that fits in what it is given.
 *
 * A box that does not keep that shape puts the board's two axes on two scales.
 * Its positions are shares of the box, so x and y each stretch to fill their own
 * side — but a card's width comes from x and its height from its own 1.44, so on
 * a box squarer than the design the cards stand taller than the row's band and
 * into the pill under them, and on a wider one they leave the design's 12
 * between them for a gap of 33. Keeping the design's shape costs a band of felt
 * at two edges, the same price the frame pays on a glass that is not the
 * design's own (ui/frame.ts).
 */
export function boardBox(width: number, height: number): BoardBox {
  const turned = width < height
  // The side the board's 844 lies along, and the side its 390 has to fit across.
  const along = turned ? height : width
  const across = turned ? width : height
  const wide = Math.min(along, across * (BOARD_W / BOARD_H))
  return { turned, width: wide, height: wide * (BOARD_H / BOARD_W) }
}

/**
 * The board is five slots wherever it is drawn: empty ones are dashed from the
 * first street, so a card opening never moves the row. Both boards — the
 * player's phone and the dealer's landscape screen — take these from here, and
 * differ only in how many of their own pixels one design px is.
 */
export const SLOTS = 5

/** A card's height as a share of its width: the face's own ratio (`CardFace`). */
export const CARD_RATIO = 1.44

/**
 * How far out of the row a card the hand used sits. The board lies flat on the
 * felt, so the cards of a hand stand up out of it and nothing else on the board
 * does — the same rule that lifts the two cards in hand (designs/111, rule 3).
 */
export const USED_LIFT = 8
