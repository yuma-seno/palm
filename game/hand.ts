import type { Card } from './cards'

/** Hand categories, ascending: a bigger number is a stronger hand. */
export const HIGH_CARD = 0
export const PAIR = 1
export const TWO_PAIR = 2
export const TRIPS = 3
export const STRAIGHT = 4
export const FLUSH = 5
export const FULL_HOUSE = 6
export const QUADS = 7
export const STRAIGHT_FLUSH = 8

export interface HandValue {
  category: number
  /** Tie-breakers, most significant first: comparing these in order compares the hands. */
  ranks: number[]
}

/** What each category is called at the table (screen 09 shows the name). */
const NAMES = [
  'ハイカード',
  'ワンペア',
  'ツーペア',
  'スリーカード',
  'ストレート',
  'フラッシュ',
  'フルハウス',
  'フォーカード',
  'ストレートフラッシュ',
]

/** The hand's name, from the category it falls in. */
export function handName(value: HandValue): string {
  return NAMES[value.category]
}

/** The same names, for a category alone — what the odds panel shows. */
export function categoryName(category: number): string {
  return NAMES[category]
}

/** The best five-card hand in `cards` (5, 6 or 7 of them — seven at a showdown). */
export function evaluate(cards: readonly Card[]): HandValue {
  return bestOf(cards).value
}

/**
 * Which of `cards` make the hand, as the five indices it used — `evaluate` is the
 * same search without them. A player's hand is five of the seven cards they can
 * see, so a board can stand out the cards of itself the hand took and leave the
 * rest.
 *
 * Where two fives are equally good — four to a flush on the board and the fifth
 * in hand, say — the first found wins, and the walk starts from the cards as they
 * were given, so the held cards are preferred to the board's: the hand is read as
 * the player's, not as the table's.
 */
export function bestFive(cards: readonly Card[]): number[] {
  return bestOf(cards).indices
}

/**
 * Which of the board's cards the hand used, as indices into `community`. A hand
 * is five of the seven cards a player can see, so between two and five of them
 * are the board's: the ones named here are the ones to stand out of the row.
 *
 * Nothing is used while the hand cannot be read yet — a board of fewer than
 * three cards with two in hand is not five cards, and neither is an empty one.
 * A board the showdown filled is read like any other: when the five cards out
 * are the hand themselves, all five come back.
 *
 * It sits beside `bestFive` because the room reads it as well as the screens do:
 * the dealer's screen is sent the indices the winning hand's cards have on the
 * board, worked out where the cards are held.
 */
export function usedOnBoard(hole: readonly Card[], community: readonly Card[]): number[] {
  if (hole.length !== 2 || community.length < 3) return []
  return bestFive([...hole, ...community])
    .filter((index) => index >= hole.length)
    .map((index) => index - hole.length)
}

function bestOf(cards: readonly Card[]): { value: HandValue; indices: number[] } {
  if (cards.length < 5) throw new Error('a hand needs at least five cards')
  let best: { value: HandValue; indices: number[] } | null = null
  for (const indices of combinations(cards.length, 5)) {
    const value = evaluateFive(indices.map((index) => cards[index]))
    if (best === null || compare(value, best.value) > 0) best = { value, indices }
  }
  return best as { value: HandValue; indices: number[] }
}

/** Negative when `a` loses to `b`, zero when they are the same hand. */
export function compare(a: HandValue, b: HandValue): number {
  if (a.category !== b.category) return a.category - b.category
  for (let i = 0; i < Math.max(a.ranks.length, b.ranks.length); i += 1) {
    const difference = (a.ranks[i] ?? 0) - (b.ranks[i] ?? 0)
    if (difference !== 0) return difference
  }
  return 0
}

function evaluateFive(cards: readonly Card[]): HandValue {
  const ranks = cards.map((card) => card.rank).sort((a, b) => b - a)
  const counted = new Map<number, number>()
  for (const rank of ranks) counted.set(rank, (counted.get(rank) ?? 0) + 1)
  // By how many times a rank repeats, then by rank: quad, trips, pairs, kickers.
  const groups = [...counted].sort((a, b) => b[1] - a[1] || b[0] - a[0])
  const flush = cards.every((card) => card.suit === cards[0].suit)
  const straightTop = straightHighCard(ranks)

  if (straightTop !== null && flush) return { category: STRAIGHT_FLUSH, ranks: [straightTop] }
  if (groups[0][1] === 4) return { category: QUADS, ranks: [groups[0][0], groups[1][0]] }
  if (groups[0][1] === 3 && groups[1][1] === 2) {
    return { category: FULL_HOUSE, ranks: [groups[0][0], groups[1][0]] }
  }
  if (flush) return { category: FLUSH, ranks }
  if (straightTop !== null) return { category: STRAIGHT, ranks: [straightTop] }
  if (groups[0][1] === 3) {
    return { category: TRIPS, ranks: [groups[0][0], groups[1][0], groups[2][0]] }
  }
  if (groups[0][1] === 2 && groups[1][1] === 2) {
    return { category: TWO_PAIR, ranks: [groups[0][0], groups[1][0], groups[2][0]] }
  }
  if (groups[0][1] === 2) {
    return { category: PAIR, ranks: [groups[0][0], groups[1][0], groups[2][0], groups[3][0]] }
  }
  return { category: HIGH_CARD, ranks }
}

/** The top card of a five-card run, or null. Ace counts low only in A-2-3-4-5. */
function straightHighCard(ranks: readonly number[]): number | null {
  const unique = [...new Set(ranks)].sort((a, b) => b - a)
  if (unique[0] === 14) unique.push(1)
  for (let i = 0; i + 4 < unique.length; i += 1) {
    if (unique[i] - unique[i + 4] === 4) return unique[i]
  }
  return null
}

/** Every `size`-long increasing run of card indices, from `count` cards. */
function combinations(count: number, size: number): number[][] {
  const result: number[][] = []
  const chosen: number[] = []
  const walk = (start: number): void => {
    if (chosen.length === size) {
      result.push([...chosen])
      return
    }
    for (let i = start; i < count; i += 1) {
      chosen.push(i)
      walk(i + 1)
      chosen.pop()
    }
  }
  walk(0)
  return result
}
