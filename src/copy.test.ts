import { describe, expect, it } from 'vitest'

/**
 * The wording the design refresh (issue #122) took off the screens, and the
 * wording the second pass (issue #231) took off them after that. Every one of
 * these named a room where the app now names a table, named one thing two ways,
 * or said what an app could do instead of what the person does. A phrase that
 * comes back is a screen that has drifted, so this reads the sources rather than
 * trusting the review.
 *
 * The whole of `src/` is read, comments included: a comment is where the old
 * phrase would otherwise survive the change and be read as still true. That
 * includes `src/i18n/locales/`: a dictionary is where the old phrase would now
 * be said by every screen at once.
 */
const REPLACED = [
  'ルームに参加する',
  'ルームを作る',
  'ルームを作成しました',
  'ルームを出る',
  'ルームのコード',
  '友達のルームの',
  'つながりを待っています',
  '指紋か顔で、すぐ入れます',
  '指紋か顔で、すぐ作れます',
  // The tagline the home screen dropped (issue #130). It outlived that change in
  // the manifest and on the invitation after a hand: an installed app's
  // description and a player's last screen both still said it.
  'スマホを伏せて、卓を囲む',
  // The wording the second pass (issue #231) took off the screens. Four of these
  // are the same thing under another name — a code called three things, leaving
  // called two, the closed table called one thing on its button and another on
  // the screen that says it happened. The rest said what the app does rather than
  // what the person does, or counted something the picture already counted.
  '部屋コード',
  '参加コード',
  '4文字のコード',
  '退室',
  '解散',
  '場を開く',
  'まもなく次の手',
  'そのまま着席します',
  'パスキーひとつで',
  '読み取るだけで',
  'ディーラー画面',
]

/**
 * Japanese, as broadly as JavaScript spells it: the kana, the punctuation that
 * goes with them, the ideographs, and the full-width forms. A screen that holds
 * any of it is a screen that has not moved its words into the dictionary, and it
 * would say Japanese to a reader whose app is in English.
 */
const JAPANESE = /[\u3000-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uff00-\uff60]/

// Read through Vite rather than node: the suite runs in the Workers runtime,
// which has no filesystem, and this is resolved when the test is transformed.
const FILES = import.meta.glob(['./**/*.ts', './**/*.tsx', '!./copy.test.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

// The manifest is the one place outside `src/` a phrase reaches a person: an
// installed app's description comes from it, not from a screen.
const MANIFEST = import.meta.glob(['../public/*.webmanifest'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

describe('the wording the refresh replaced', () => {
  it('is not on any screen', () => {
    const offenders: string[] = []
    for (const [file, text] of Object.entries({ ...FILES, ...MANIFEST })) {
      for (const phrase of REPLACED) {
        if (text.includes(phrase)) offenders.push(`${file}: ${phrase}`)
      }
    }
    expect(offenders).toEqual([])
  })
})

/**
 * Everything a phone draws, less the three places Japanese is the point: the
 * Japanese dictionary, a test's own fixtures, and the dev gallery's stand-in for
 * what the room sends — a hand name, which the room still names in Japanese
 * (issue #302).
 */
const DRAWN = import.meta.glob(
  [
    './**/*.ts',
    './**/*.tsx',
    './**/*.css',
    '!./**/*.test.ts',
    '!./**/*.test.tsx',
    '!./i18n/locales/**',
    '!./dev/Gallery.tsx',
  ],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>

describe('the Japanese a screen still holds', () => {
  it('is only in the dictionary that means to hold it', () => {
    const offenders = Object.entries(DRAWN)
      .filter(([, text]) => JAPANESE.test(text))
      .map(([file]) => file)
    expect(offenders).toEqual([])
  })
})
