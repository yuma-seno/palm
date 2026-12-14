/**
 * English is the source: this file decides the keys the other five follow, so a
 * string goes here first and every other locale is filled in from it.
 */
export const en = {
  /**
   * What the table calls each hand. The key is the category number `game/hand`
   * gives it — a bigger number is a stronger hand — so that the one thing every
   * language has to agree on, the order the hands get stronger in, is written
   * where the hands are compared and nowhere else. `hand.test.ts` holds this
   * file and the five others to the same nine categories.
   */
  hand: {
    0: 'High Card',
    1: 'One Pair',
    2: 'Two Pair',
    3: 'Three of a Kind',
    4: 'Straight',
    5: 'Flush',
    6: 'Full House',
    7: 'Four of a Kind',
    8: 'Straight Flush',
  },
}

/** The keys every locale carries: whatever English has. */
export type Translation = typeof en
