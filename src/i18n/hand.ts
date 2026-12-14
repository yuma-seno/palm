import type { TFunction } from 'i18next'

/**
 * What the table calls a hand, in the language being spoken.
 *
 * `en.ts` keys the hand names by the category number `game/hand` gives them, so
 * a screen cannot hold the name and must ask for it. The type a typed `t`
 * accepts spells paths through named keys only, and these nine are numbered, so
 * this is the one place a key is built rather than written out — and the
 * dictionary, not this function, decides which of the nine is the word.
 */
export function handName(category: number, t: TFunction): string {
  return t(`hand.${category}` as never)
}
