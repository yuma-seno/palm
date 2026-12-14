import { DESIGN_W } from '../ui/design'

/**
 * The bottom of the play screen: the odds card, and the hand beside it while a
 * thumb is on the cards (designs/111, palm-table-peek, rule 18 — the odds card is
 * at most 152 wide, the hand takes the rest).
 *
 * The hand is not one size. While the cards are lifted they are whatever the
 * odds card leaves, so a wider phone gives the pair more room instead of leaving
 * a gap after it; at rest they are the design's own 150, centred.
 */

/** The odds card: where it sits and what it takes, in design px. */
export const ODDS = { left: 12, top: 606, width: 152, height: 188 }

/** The gap the lifted hand keeps from the odds card, and from the screen's edge. */
const GAP = 8
const MARGIN = 24

/** The pair at rest: the design's size, and how much of a card the other covers. */
const REST = { card: 150, overlap: 44, top: 600 }

/** The pair lifted: the smaller overlap, and the line it drops onto. */
const LIFTED = { overlap: 22, top: 622 }

export type HandLayout = {
  /** One card's width. */
  card: number
  /** How far along the second card starts. */
  step: number
  /** The pair, edge to edge. */
  total: number
  /** The pair's left edge, from the screen's left. */
  left: number
  /** The pair's top, from the screen's top. */
  top: number
}

/** Where the pair sits, at a screen width: centred at rest, beside the odds lifted. */
export function handAt(peeking: boolean, screen = DESIGN_W): HandLayout {
  if (!peeking) {
    const step = REST.card - REST.overlap
    return {
      card: REST.card,
      step,
      total: REST.card + step,
      left: (screen - REST.card - step) / 2,
      top: REST.top,
    }
  }
  const total = screen - (ODDS.left + ODDS.width + GAP) - MARGIN
  const card = (total + LIFTED.overlap) / 2
  return {
    card,
    step: card - LIFTED.overlap,
    total,
    left: ODDS.left + ODDS.width + GAP,
    top: LIFTED.top,
  }
}
