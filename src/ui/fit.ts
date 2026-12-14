import { BOLD, REGULAR, type Widths } from './fontMetrics'

/**
 * How wide a word is drawn, and how much room each one has.
 *
 * A screen places its words in design px (`design.ts`) and every word is a
 * translation, so the same layout has to hold six languages — and the two the
 * design was not drawn in are the ones that break it. This is the rule a change
 * to a dictionary or to a layout is held to (`fit.test.ts`): a word drawn beside
 * a fixed thing has room up to that thing, and no word is wider than the box the
 * design draws it in.
 *
 * The width comes from the font the app draws with — Noto Sans JP, the first
 * family in `--font` — through the advance widths `fontMetrics.ts` carries.
 *
 * Measured against a real browser (Chromium, these six languages, a phone at
 * both ends of the ratio range, every word those screens drew): what it lays out
 * is within 3% of what this returns, and most often this is the wider of the
 * two, because it adds the font's advances up without the kerning a browser
 * applies on top. It is not a measurement of every phone — a device that falls
 * back to another family draws its own widths — so it holds a word against the
 * room the design leaves, in the face the project draws with. Two things it does
 * not model, neither of which any slot here draws: `.num`'s tabular figures, and
 * a word that wraps instead of overrunning.
 */

/** How a weight is drawn: the Bold face at 600 and up, the Regular one below. */
const faceFor = (weight: number): Widths => (weight >= 600 ? BOLD : REGULAR)

export type TextStyle = {
  /** Letter spacing as a share of the size, as CSS takes `em`: -0.01em is -0.01. */
  tracking?: number
  /** The font weight the word is drawn at. 400 unless the screen says otherwise. */
  weight?: number
}

/**
 * The width of a word at `size` design px, in design px.
 *
 * Throws on a character the table has no width for rather than counting it as
 * nothing: a word measured short is a word that passes a check it should fail,
 * and the fix is one command (`npm run fonts`).
 */
export function width(text: string, size: number, style: TextStyle = {}): number {
  const widths = faceFor(style.weight ?? 400)
  const characters = [...text]
  let em = 0
  for (const character of characters) {
    const advance = widths[character.codePointAt(0) ?? 0]
    if (advance === undefined) {
      const code = (character.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0')
      throw new Error(
        `no width for "${character}" (U+${code}) in the ${style.weight ?? 400} face: run npm run fonts`,
      )
    }
    em += advance
  }
  // CSS puts the tracking after every character, the last one included, which is
  // what a box a word overflows is measured against.
  return (em / 1000 + (style.tracking ?? 0) * characters.length) * size
}

/** The other words a slot's room is measured against. */
export type Measured = {
  /** Another word of the same screen, by dictionary key, in this language. */
  word: (key: string, size: number, style?: TextStyle) => number
  /** A word written into the source rather than into the dictionary. */
  literal: (text: string, size: number, style?: TextStyle) => number
}

/**
 * One place a translated word is drawn, and the room that place has for it.
 *
 * `room` is in design px and is what sits between the word and the next fixed
 * thing on its row — a glyph, a badge, the edge of the frame, the other two
 * buttons of a row. A function where the room is another word's width: the
 * passkey badge on the home card is as wide as the language's word for it, so
 * the room beside it moves with the language.
 */
export type Slot = {
  /** Where it is drawn: file and line, so a layout that moves cannot pass silently. */
  where: string
  /** The dictionary key. */
  key: string
  /** What the key's placeholders take in the check — the widest a screen draws them at. */
  values?: Record<string, string>
  /** The size the word is drawn at, in design px. */
  size: number
  tracking?: number
  weight?: number
  room: number | ((measured: Measured) => number)
}

/** A word drawn wider than the room its place on the screen gives it. */
export type Overflow = { slot: Slot; text: string; drawn: number; room: number }

/**
 * Every slot whose word does not fit in one language. `word` reads a dictionary
 * key with the placeholders a screen would give it.
 */
export function overflows(
  slots: Slot[],
  word: (key: string, values?: Record<string, string>) => string,
): Overflow[] {
  const measured: Measured = {
    word: (key, size, style) => width(word(key), size, style),
    literal: (text, size, style) => width(text, size, style),
  }
  const found: Overflow[] = []
  for (const slot of slots) {
    const text = word(slot.key, slot.values)
    const style = { tracking: slot.tracking, weight: slot.weight }
    const drawn = width(text, slot.size, style)
    const room = typeof slot.room === 'number' ? slot.room : slot.room(measured)
    if (drawn > room) found.push({ slot, text, drawn, room })
  }
  return found
}
