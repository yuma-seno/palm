import { describe, expect, it } from 'vitest'

/**
 * The rules layer decides what a hand is worth, never what it is called: a
 * category comes out of `game/`, and the screens put it into the words the
 * reader has, through `src/i18n/locales` (issue #302). A Japanese string left in
 * there is a table named in one language for everybody.
 *
 * Comments are read out of a file before it is searched — `game/engine.ts`
 * quotes the table's own words to explain a rule, and explaining a rule is still
 * the rules layer's business.
 */
const SOURCES = import.meta.glob(['../game/*.ts', '!../game/*.test.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

const JAPANESE = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u

describe('the rules layer', () => {
  it('names no hand in a language of its own', () => {
    const offenders = Object.entries(SOURCES)
      .filter(([, source]) => JAPANESE.test(withoutComments(source)))
      .map(([file]) => file)
    expect(offenders).toEqual([])
  })
})

function withoutComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '')
}
