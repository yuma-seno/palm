import type { Card } from './cards'

/**
 * Test-only helpers. Nothing the Worker runs imports this file: production
 * cards come from the deck, and a test writes `'As Kd 7h'` so the hand is
 * readable at a glance.
 */

const RANK_NAMES: Record<string, number> = {
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 9,
  T: 10,
  J: 11,
  Q: 12,
  K: 13,
  A: 14,
}

/** `'As Kd 7h'` → three cards. Ace is `A`, ten is `T`. */
export function parseCards(text: string): Card[] {
  return text
    .trim()
    .split(/\s+/)
    .map((token) => {
      const rank = RANK_NAMES[token[0].toUpperCase()]
      const suit = token[1].toLowerCase()
      if (rank === undefined || (suit !== 'c' && suit !== 'd' && suit !== 'h' && suit !== 's')) {
        throw new Error(`not a card: ${token}`)
      }
      return { rank, suit }
    })
}

/** How a card reads in the JSON a client is sent, so a leak can be searched for. */
export function cardSignatures(cards: readonly Card[]): string[] {
  return cards.map((card) => `"rank":${card.rank},"suit":"${card.suit}"`)
}

/** A `Random` that always draws the first index, so a deal is the same every run. */
export const lowRandom = (): number => 0
