/** A playing card's suit: clubs, diamonds, hearts, spades. */
export type Suit = 'c' | 'd' | 'h' | 's'

/** A playing card. `rank` is 2–14 with the ace high. */
export interface Card {
  readonly rank: number
  readonly suit: Suit
}

const RANKS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14] as const
const SUITS = ['c', 'd', 'h', 's'] as const

export function createDeck(): Card[] {
  const deck: Card[] = []
  for (const suit of SUITS) {
    for (const rank of RANKS) deck.push({ rank, suit })
  }
  return deck
}

const LABELS: Record<number, string> = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' }

/** How a rank is written on a card: `2`–`10`, then `J Q K A`. */
export function rankLabel(rank: number): string {
  return LABELS[rank] ?? String(rank)
}

/** A uniform integer in `[0, max)`. Tests supply their own so a hand is repeatable. */
export type Random = (max: number) => number

/**
 * Uniform in `[0, max)` from the platform CSPRNG. Rejection sampling keeps it
 * uniform where a plain modulo would favour the low end of the range.
 */
export const cryptoRandom: Random = (max) => {
  const limit = Math.floor(0x1_0000_0000 / max) * max
  const buffer = new Uint32Array(1)
  let value = 0
  do {
    crypto.getRandomValues(buffer)
    value = buffer[0]
  } while (value >= limit)
  return value % max
}

/**
 * Fisher–Yates, on a copy. `Math.random` would be the shorter way to write this
 * and a predictable deck: every card's position is a draw from this one, so the
 * sequence is the table's secret.
 */
export function shuffle(cards: readonly Card[], random: Random = cryptoRandom): Card[] {
  const shuffled = [...cards]
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = random(i + 1)
    const held = shuffled[i]
    shuffled[i] = shuffled[j]
    shuffled[j] = held
  }
  return shuffled
}
