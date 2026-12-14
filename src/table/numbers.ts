/**
 * The two numbers at the top of the table, and the four steps they may come
 * down to. The band's top is fixed and both numbers hang from it by their cap:
 * only the size inside it changes, so the rest of the screen never moves when a
 * stack grows a digit (designs/111, palm-numbers, rule 17).
 */

/** Bet and stack, largest first: the first pair that fits the band is drawn. */
export const TIERS = [
  { bet: 132, stack: 60 },
  { bet: 112, stack: 52 },
  { bet: 96, stack: 44 },
  { bet: 82, stack: 38 },
  { bet: 70, stack: 32 },
] as const

/**
 * How wide a glyph is at font-size 1, in em. Digits in a tabular face all take
 * the same advance; the separators and the space a compact form puts before its
 * unit are the only others that appear in these two numbers.
 */
const ADVANCE: Record<string, number> = { ',': 0.28, '.': 0.28, ' ': 0.28 }

/**
 * A full-width glyph — the ten-thousand mark Chinese, Japanese and Korean count
 * in — takes the whole em, where a Latin unit takes its own share.
 */
const FULL_WIDTH = /[\u3000-\u9fff\uac00-\ud7af]/

/** The width a number takes at a size, without asking a browser to lay it out. */
export function textWidth(text: string, size: number): number {
  let em = 0
  for (const glyph of text) em += FULL_WIDTH.test(glyph) ? 1 : (ADVANCE[glyph] ?? 0.6)
  return em * size
}

/**
 * The height of the band, and where it starts: the labels' cap top, and the room
 * the numbers keep under their labels' baseline. Both rows are measured from
 * their cap (`.cap`), so the label's baseline is the bottom of its box and the
 * 14 is the design's own distance from the stack's label to the stack.
 */
export const BAND = { label: 147, gap: 14 }

/**
 * Which of the tiers the pair fits in, given the room between the margins.
 *
 * A tier is taken when the two numbers fit `available` side by side with a gap
 * between them. When nothing fits — a nine-digit stack on a narrow phone — the
 * smallest is used: two numbers closer than the gap read better than one number
 * run through the other.
 */
export function fitTier(bet: string, stack: string, available: number): number {
  const gap = 16
  for (let tier = 0; tier < TIERS.length; tier += 1) {
    const { bet: betSize, stack: stackSize } = TIERS[tier]
    if (textWidth(bet, betSize) + textWidth(stack, stackSize) + gap <= available) return tier
  }
  return TIERS.length - 1
}

/**
 * `1,250` as the language writes it, and its own compact unit from six digits
 * up: a stack of 125,000 is a number of ten-thousands in Chinese, Japanese and
 * Korean, of thousands in English, and of millions in Spanish and Portuguese.
 * The digits are too many to hold in the band at that size. Nothing is rounded
 * that still fits — five digits stay chips.
 *
 * The unit is the platform's own (`Intl`, compact notation) rather than a word
 * this app picks: which power of ten a language counts in is the language's.
 */
export function formatCompact(n: number, language: string): string {
  const amount = Math.round(n)
  if (Math.abs(amount) < 100000) return amount.toLocaleString(language)
  return new Intl.NumberFormat(language, {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(amount)
}
