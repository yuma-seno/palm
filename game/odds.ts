import { createDeck, cryptoRandom, type Card, type Random } from './cards'
import { evaluate } from './hand'

/**
 * How likely each hand category is to be what this player holds when the hand
 * ends, given their two hole cards and whatever of the board has been dealt.
 *
 * Only the runout of the remaining deck is sampled — the opponents' cards are
 * deliberately not: what category the player's own best five cards fall in is
 * decided by their seven cards alone, so a simulated opponent can change no
 * number this module returns. Removing them collapses what has to be sampled
 * from a seat-counted enumeration to the deck alone.
 *
 * Preflop (0–2 known board cards) cannot be enumerated exactly — C(50,5) ≈
 * 2.1M runouts, and `evaluate` walks the 21 five-card hands of each — so those
 * streets are Monte Carlo. From the flop on the enumeration is exact and cheap:
 * C(47,2) = 1081 completions on the flop, 46 on the turn, 1 on the river.
 *
 * `trials` bounds the preflop sampling. Measured at the default on the
 * test runner's node: 4000 runouts of 21 `evaluateFive` calls each take ~82ms,
 * which a phone press can afford, and it leaves the flush estimate's error at
 * a fraction of the shown percent.
 */
export const PREFLOP_TRIALS = 4000

export interface CategoryOdds {
  category: number
  probability: number
}

/**
 * The distribution of the player's final hand category, strongest-first. The
 * probabilities sum to 1: every runout ends in exactly one category.
 */
export function handOdds(
  hole: readonly Card[],
  community: readonly Card[],
  random: Random = cryptoRandom,
  trials: number = PREFLOP_TRIALS,
): CategoryOdds[] {
  if (hole.length !== 2 || community.length > 5) return []
  if (community.length === 5) {
    // The hand is already read: this is what the player holds.
    const final = evaluate([...hole, ...community]).category
    return count([[final, 1]], 1)
  }

  const counts = new Map<number, number>()
  const seen = new Set([...hole, ...community].map(key))
  const remaining = createDeck().filter((card) => !seen.has(key(card)))
  const missing = 5 - community.length

  if (community.length >= 3) {
    // Exact: walk every completion of the board.
    walkCombinations(remaining, missing, (completion) => {
      const board = [...community, ...completion]
      const category = evaluate([...hole, ...board]).category
      counts.set(category, (counts.get(category) ?? 0) + 1)
    })
    return count([...counts], sumOf(counts))
  }

  // Preflop: sample the runout.
  for (let i = 0; i < trials; i += 1) {
    const drawn = sample(remaining, missing, random)
    const category = evaluate([...hole, ...community, ...drawn]).category
    counts.set(category, (counts.get(category) ?? 0) + 1)
  }
  return count([...counts], trials)
}

function count(
  entries: [category: number, count: number][],
  total: number,
): CategoryOdds[] {
  const odds = entries.map(([category, n]) => ({ category, probability: n / total }))
  // Strongest-first, ties broken by category for a stable order.
  odds.sort((a, b) => b.probability - a.probability || a.category - b.category)
  return odds
}

function key(card: Card): string {
  return `${card.rank}${card.suit}`
}

function sumOf(counts: Map<number, number>): number {
  let total = 0
  for (const count of counts.values()) total += count
  return total
}

/** Fisher–Yates on indices, taking the first `size`. */
function sample(remaining: Card[], size: number, random: Random): Card[] {
  const pool = [...remaining]
  const drawn: Card[] = []
  for (let i = 0; i < size; i += 1) {
    const j = random(pool.length - i) + i
    const held = pool[i]
    pool[i] = pool[j]
    pool[j] = held
    drawn.push(pool[i])
  }
  return drawn
}

function walkCombinations(
  cards: Card[],
  size: number,
  visit: (combination: Card[]) => void,
): void {
  const chosen: Card[] = []
  const walk = (start: number): void => {
    if (chosen.length === size) {
      visit([...chosen])
      return
    }
    for (let i = start; i < cards.length; i += 1) {
      chosen.push(cards[i])
      walk(i + 1)
      chosen.pop()
    }
  }
  walk(0)
}

/**
 * Memoised use is the caller's business — the peek asks for the same cards on
 * every press, so the component wraps this in a memo keyed by the cards.
 */
