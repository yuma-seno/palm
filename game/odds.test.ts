import { describe, expect, it } from 'vitest'
import { createDeck, type Card } from './cards'
import { evaluate, FLUSH, PAIR, STRAIGHT, STRAIGHT_FLUSH } from './hand'
import { atLeastOdds, handOdds, PREFLOP_TRIALS } from './odds'
import { parseCards } from './testing'

/** A seeded Lehmer generator: the same seed, the same sampled runout. */
function seeded(seed: number) {
  let state = seed % 2147483647 || 1
  return (max: number) => {
    state = (state * 48271) % 2147483647
    return state % max
  }
}

function probabilityOf(odds: { category: number; probability: number }[], category: number) {
  return odds.find((odd) => odd.category === category)?.probability ?? 0
}

function totalProbability(odds: { probability: number }[]) {
  return odds.reduce((sum, odd) => sum + odd.probability, 0)
}

/** The categories the player already holds, rather than is drawing to. */
function madeCategories(odds: { category: number; made: boolean }[]) {
  return odds.filter((odd) => odd.made).map((odd) => odd.category)
}

/** An independent brute-force count of a final category, for the exact streets. */
function exactProbability(hole: Card[], community: Card[], category: number): number {
  const known = new Set([...hole, ...community].map((card) => `${card.rank}${card.suit}`))
  const remaining = createDeck().filter((card) => !known.has(`${card.rank}${card.suit}`))
  const missing = 5 - community.length
  let hits = 0
  let total = 0
  for (let i = 0; i < remaining.length; i += 1) {
    if (missing === 1) {
      const board = [...community, remaining[i]]
      if (evaluate([...hole, ...board]).category === category) hits += 1
      total += 1
      continue
    }
    for (let j = i + 1; j < remaining.length; j += 1) {
      const board = [...community, remaining[i], remaining[j]]
      if (evaluate([...hole, ...board]).category === category) hits += 1
      total += 1
    }
  }
  return hits / total
}

describe('handOdds', () => {
  it('reads a complete board exactly, as the showdown does', () => {
    const hole = parseCards('Ah 9h')
    const board = parseCards('Kh Qh 2c 3d Th')
    const odds = handOdds(hole, board)
    expect(odds).toEqual([{ category: FLUSH, probability: 1, made: true }])
    expect(evaluate([...hole, ...board]).category).toBe(FLUSH)
  })

  it('marks the category already held from the flop on, and only that one', () => {
    // A flush on the flop is already held; a full house or better is not.
    const flop = handOdds(parseCards('Ah Kh'), parseCards('Qh 7h 2h'))
    expect(madeCategories(flop)).toEqual([FLUSH])
    // The turn is read the same way: the straight is held, the flush is not.
    const turn = handOdds(parseCards('7d 8d'), parseCards('9d Td Jc 2h'))
    expect(madeCategories(turn)).toEqual([STRAIGHT])
    expect(turn.find((odd) => odd.category === FLUSH)?.made).toBe(false)
  })

  it('marks nothing as held before the flop', () => {
    const odds = handOdds(parseCards('7s 8s'), [], seeded(7))
    expect(odds.length).toBeGreaterThan(0)
    expect(odds.every((odd) => odd.made === false)).toBe(true)
  })

  it('enumerates the flop exactly, matching a brute-force count', () => {
    const hole = parseCards('As Ks')
    const board = parseCards('Qs Jh 4d')
    const odds = handOdds(hole, board)
    for (const { category, probability } of odds) {
      expect(probability).toBeCloseTo(exactProbability(hole, board, category), 10)
    }
    // A flush draw two cards from coming in: the reference is the exact count
    // of runouts that make five spades, straight flushes included.
    expect(probabilityOf(odds, FLUSH)).toBeCloseTo(exactProbability(hole, board, FLUSH), 10)
  })

  it('enumerates the turn exactly, matching a brute-force count', () => {
    const hole = parseCards('7d 8d')
    const board = parseCards('9d Td Kc 2h')
    const odds = handOdds(hole, board)
    for (const { category, probability } of odds) {
      expect(probability).toBeCloseTo(exactProbability(hole, board, category), 10)
    }
  })

  it('samples the preflop runout to the known flush figure for suited cards', () => {
    // Suited hole cards make a flush by the river ≈ 6.4% of the time.
    const odds = handOdds(parseCards('7s 8s'), [], seeded(7))
    const flush = probabilityOf(odds, FLUSH)
    expect(flush).toBeGreaterThan(0.055)
    expect(flush).toBeLessThan(0.075)
    // A straight flush is possible but rare; its own category keeps the count.
    const straightFlush = probabilityOf(odds, STRAIGHT_FLUSH)
    expect(straightFlush).toBeGreaterThan(0)
    expect(straightFlush).toBeLessThan(0.01)
  })

  it('puts a pocket pair at its exact one-pair figure', () => {
    // A pocket pair ends as exactly one pair when the five board cards are of
    // distinct ranks (no ace among them), make no straight with the pocket ace
    // (no A-2-3-4-5, no A-K-Q-J-10, no run inside the board) and make no flush
    // with the pocket suits. That is 770 of the C(12,5) rank sets, and 1024−34
    // of the 4⁵ suit assignments per set (the 34 that reach five of a suit
    // with a pocket card), so 770·990 / C(50,5) ≈ 0.3600.
    const odds = handOdds(parseCards('Ad Ac'), [], seeded(11), 8000)
    expect(probabilityOf(odds, PAIR)).toBeGreaterThan(0.348)
    expect(probabilityOf(odds, PAIR)).toBeLessThan(0.372)
  })

  it('sums to one, strongest first, and repeats itself for the same seed', () => {
    const hole = parseCards('Th 9h')
    const first = handOdds(hole, [], seeded(3))
    const second = handOdds(hole, [], seeded(3))
    expect(first).toEqual(second)
    expect(totalProbability(first)).toBeCloseTo(1, 9)
    for (let i = 1; i < first.length; i += 1) {
      expect(first[i - 1].probability).toBeGreaterThanOrEqual(first[i].probability)
    }
  })

  it('spends its trial budget only on the street that needs sampling', () => {
    let drawn = 0
    const counter = (max: number) => {
      drawn += 1
      return max > 1 ? max - 1 : 0
    }
    handOdds(parseCards('Ah Ad'), [], counter, 100)
    // 100 preflop runouts, 5 draws each; the flop would enumerate, not sample.
    expect(drawn).toBe(500)
    handOdds(parseCards('Ah Ad'), parseCards('2c 7d 9h'), counter, 100)
    expect(drawn).toBe(500)
  })

  it('answers nothing for a hand that is not dealt', () => {
    expect(handOdds([], parseCards('2c 7d 9h'))).toEqual([])
    expect(handOdds(parseCards('Ah Ad'), parseCards('2c 7d 9h Ts 4s 8c Qs'))).toEqual([])
  })

  it('keeps its default budget where a phone press can afford it', () => {
    const start = performance.now()
    handOdds(parseCards('Ah Kd'), [])
    const elapsed = performance.now() - start
    expect(elapsed).toBeLessThan(1000)
    expect(PREFLOP_TRIALS).toBeGreaterThanOrEqual(2000)
  })
})

describe('the rows the peeked hand shows', () => {
  it('reads "or better": each row is that hand and everything above it', () => {
    // One pair is the bottom row, four of a kind the top, and the straight
    // flush is folded into the flush rather than given a row of its own.
    const odds = [
      { category: 1, probability: 0.4 },
      { category: 2, probability: 0.1 },
      { category: 3, probability: 0.05 },
      { category: 8, probability: 0.01 },
    ]
    // Read strongest-first and summed, then listed the way the panel lists it:
    // one pair at the top, four of a kind at the bottom (designs/111).
    expect(atLeastOdds(odds)).toEqual([
      { category: 1, probability: 0.56 },
      { category: 2, probability: 0.16 },
      { category: 3, probability: 0.05 + 0.01 },
    ])
  })

  it('draws seven rows at most, and never one for a high card', () => {
    const everyRow = Array.from({ length: 9 }, (_, category) => ({
      category,
      probability: 0.01,
    }))
    const rows = atLeastOdds(everyRow)
    expect(rows).toHaveLength(7)
    expect(rows[0].category).toBe(1)
    expect(rows.at(-1)?.category).toBe(7)
  })

  it('has nothing to say about a hand that is not dealt', () => {
    expect(atLeastOdds([])).toEqual([])
  })
})
