/**
 * The dealer's board lies landscape, while the phone in the dealer's hand is
 * usually upright. Rather than ask for the phone to be turned, the board is
 * turned into the screen: it is drawn in a box with the viewport's two sides
 * swapped, and that box is centred and rotated a quarter turn, so the board lies
 * landscape on a phone that was never turned.
 *
 * Swapping the sides rather than rotating the screen is what keeps the board's
 * own layout untouched — every position on it is a share of its box, and the box
 * is told what it now is.
 */
export type BoardBox = { turned: boolean; width: number; height: number }

/** The box to draw the board in, and whether it has to be turned to lie in it. */
export function boardBox(width: number, height: number): BoardBox {
  return width < height ? { turned: true, width: height, height: width } : { turned: false, width, height }
}
