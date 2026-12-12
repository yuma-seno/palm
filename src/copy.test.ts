import { describe, expect, it } from 'vitest'

/**
 * The wording the design refresh (issue #122) took off the screens. Every one of
 * these named a room where the app now names a table, or said what an app could
 * do instead of what the person does. A phrase that comes back is a screen that
 * has drifted, so this reads the sources rather than trusting the review.
 *
 * The whole of `src/` is read, comments included: a comment is where the old
 * phrase would otherwise survive the change and be read as still true.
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
]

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
