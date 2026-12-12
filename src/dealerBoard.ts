import { bestFive } from '../game/hand'
import type { Card } from './game'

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

/**
 * Which of the board's cards the hand used, as indices into `community`. A hand
 * is five of the seven cards a player can see, so between two and five of them
 * are the board's: the ones named here are the ones to stand out of the row.
 *
 * Nothing is used while the hand cannot be read yet — a board of fewer than
 * three cards with two in hand is not five cards, and neither is an empty one.
 * A board the showdown filled is read like any other: when the five cards out
 * are the hand themselves, all five come back.
 */
export function usedOnBoard(hole: readonly Card[], community: readonly Card[]): number[] {
  if (hole.length !== 2 || community.length < 3) return []
  return bestFive([...hole, ...community])
    .filter((index) => index >= hole.length)
    .map((index) => index - hole.length)
}
