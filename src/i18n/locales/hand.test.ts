import { createInstance } from 'i18next'
import { describe, expect, it } from 'vitest'
import {
  FLUSH,
  FULL_HOUSE,
  HIGH_CARD,
  PAIR,
  QUADS,
  STRAIGHT,
  STRAIGHT_FLUSH,
  TRIPS,
  TWO_PAIR,
} from '../../../game/hand'
import { handName } from '../hand'
import { LANGUAGES } from '../languages'
import { resources } from './index'

/** Every category the rules layer reads, weakest first. */
const CATEGORIES = [HIGH_CARD, PAIR, TWO_PAIR, TRIPS, STRAIGHT, FLUSH, FULL_HOUSE, QUADS, STRAIGHT_FLUSH]

/**
 * What the screens say for one language: the key is built from the category the
 * room sent, exactly as `Showdown` and `OddsPanel` build it. A language of its
 * own instance, so one test's choice of language is not the next one's.
 */
async function names(language: string): Promise<string[]> {
  const i18next = createInstance()
  await i18next.init({ resources, lng: language, fallbackLng: false, initAsync: false })
  return CATEGORIES.map((category) => handName(category, i18next.t.bind(i18next)))
}

describe('the hand names', () => {
  it('are English names in English', async () => {
    expect(await names('en')).toEqual([
      'High Card',
      'One Pair',
      'Two Pair',
      'Three of a Kind',
      'Straight',
      'Flush',
      'Full House',
      'Four of a Kind',
      'Straight Flush',
    ])
  })

  it('are the Japanese names the table already used in Japanese', async () => {
    expect(await names('ja')).toEqual([
      'ハイカード',
      'ワンペア',
      'ツーペア',
      'スリーカード',
      'ストレート',
      'フラッシュ',
      'フルハウス',
      'フォーカード',
      'ストレートフラッシュ',
    ])
  })

  it('are there for every hand in every language the app offers', async () => {
    for (const language of LANGUAGES) {
      for (const [index, name] of (await names(language)).entries()) {
        // A missing key comes back as the key itself, which is what a language
        // with a category left out of its file would show at the table.
        expect(name, `${language} hand ${CATEGORIES[index]}`).not.toBe(`hand.${CATEGORIES[index]}`)
      }
    }
  })
})
