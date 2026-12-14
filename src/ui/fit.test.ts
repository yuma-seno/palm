import { describe, expect, it } from 'vitest'
import { formatAmount } from '../game'
import { DESIGN_W } from './design'
import { INSTALL_BAR_H } from './Install'
import { LANGUAGES, type Language } from '../i18n/languages'
import { resources } from '../i18n/locales'
import { blockScale } from './HomeColumn'
import { SQUAREST_RATIO, TALLEST_RATIO, appFrame } from './frame'
import { overflows, width, type Slot } from './fit'

/**
 * Every word this app draws has room for it, in all six languages.
 *
 * The layout is written in the design's px and the words are translated, so a
 * screen drawn for one language is a screen that has never been seen in the
 * other five. The home screen's hero card leaves 204 design px between its title
 * and the QR glyph; `home.join` was 213 there in English, 335 in Spanish and 380
 * in Portuguese, so the Spanish and Portuguese cards drew a second line through
 * the glyph and the English one touched it (issue #308). So each place a
 * translated word is drawn is declared here with the room that place gives it,
 * and the room is checked against the font the app draws with, in every
 * language.
 *
 * What this is not: a picture. It measures words against rooms, not whether a
 * screen looks right — spacing, weight and the drawing itself are still a
 * person's read of the screen (`.github/atomaton/agent-definitions`).
 *
 * A slot is one place on one screen. `where` names the file and line that draws
 * it: a layout that moves is a room that changed, and the number here is what
 * has to move with it.
 */

/**
 * The two cards' and the header's figures, from the screens that draw them.
 *
 * Home: the card is inset 24 either side of the frame (`Home.tsx:105`), its
 * title 24 inside that, and the hero card's glyph is 88 wide inset 26 from the
 * card's other edge (`TableCard.tsx:80-91`) — so the title has 342 - 24 - 26 -
 * 88 = 204. The card under it puts the passkey badge where its own word leaves
 * it, 28 from that edge with 16 of padding each side, so the title's room there
 * is that much less the language's word for a passkey.
 */
const CARD = { width: DESIGN_W - 24 - 24, title: 24 }
const HERO_ROOM = CARD.width - CARD.title - 26 - 88
/** A card's title with nothing drawn at its right edge: the card's own inset is all. */
const CARD_ROOM = CARD.width - CARD.title

/** The header row: the mark, the wordmark 33 after it, and the way in, 24 inside either edge. */
const HEADER = { mark: 27, gap: 33, padding: 12, keep: 12 }
const WORDMARK = width('PALM POKER', 13, { tracking: 0.22, weight: 700 })
const LOCKUP = HEADER.mark + HEADER.gap + WORDMARK
const SIGN_IN_ROOM = CARD.width - LOCKUP - HEADER.padding - HEADER.keep

/**
 * The table's action row (`Table.tsx:28`): 24 in from either edge, three pills
 * nine apart — or two twelve apart, where a check is one of the answers — each
 * sharing the row and carrying a hairline border. A word on those is nowrap, so
 * a word too long does not wrap: it draws over its neighbour.
 */
const ACTIONS = { row: CARD.width, gap: 9, buttons: 3, border: 1 }
const ACTION_ROOM =
  (ACTIONS.row - ACTIONS.gap * (ACTIONS.buttons - 1)) / ACTIONS.buttons - ACTIONS.border * 2

/** The install bar (`Install.tsx:38-89`): 24 in from either edge, the Add button 62 wide, 14 in. */
const BAR = { width: CARD.width, label: 54, button: 62, inset: 14 }
const BAR_ROOM = BAR.width - BAR.label - BAR.button - BAR.inset

/** Every place the words are drawn beside something fixed, and the room it has. */
function slots(language: Language): Slot[] {
  return [
    {
      // The hero card's title, and the QR glyph drawn at its right edge
      // (`TableCard.tsx:53-91`). The one that wrapped and ran through the glyph.
      where: 'src/screens/Home.tsx:107 home.join',
      key: 'home.join',
      size: 38,
      tracking: -0.01,
      weight: 600,
      room: HERO_ROOM,
    },
    {
      // The same card, at 38: the signed-in home puts the other invitation in the
      // hero, so this one is drawn beside the glyph there (`Me.tsx:71-76`) and
      // the small card holds `home.join` instead (`Me.tsx:80-86`).
      where: 'src/screens/Me.tsx:73 home.open',
      key: 'home.open',
      size: 38,
      tracking: -0.01,
      weight: 600,
      room: HERO_ROOM,
    },
    {
      // The card under the hero, and the passkey badge at its right edge
      // (`TableCard.tsx:101-145`).
      where: 'src/screens/Home.tsx:116 home.open',
      key: 'home.open',
      size: 26,
      tracking: -0.01,
      weight: 600,
      room: (measured) =>
        CARD.width - CARD.title - 28 - (measured.word('home.passkey', 12) + 16 + 16),
    },
    {
      // …and the hero's own invitation in the small card of that screen, which
      // carries no passkey badge, so the word has the card's width (`Me.tsx:82`).
      where: 'src/screens/Me.tsx:82 home.join',
      key: 'home.join',
      size: 26,
      tracking: -0.01,
      weight: 600,
      room: CARD_ROOM,
    },
    {
      // The header: the lockup at the left, the way in at the right
      // (`Home.tsx:79-99`), in the row the two share.
      where: 'src/screens/Home.tsx:98 home.signIn',
      key: 'home.signIn',
      size: 15,
      room: SIGN_IN_ROOM,
    },
    {
      // The same button while the room connects.
      where: 'src/screens/Home.tsx:98 common.connecting',
      key: 'common.connecting',
      size: 15,
      room: SIGN_IN_ROOM,
    },
    {
      // The install bar's own line, and the Add button beside it.
      where: 'src/ui/Install.tsx:61 install.label',
      key: 'install.label',
      size: 14,
      weight: 500,
      room: BAR_ROOM,
    },
    {
      // The Add button: a fixed 62 in the design, so the word has to be one.
      where: 'src/ui/Install.tsx:87 install.add',
      key: 'install.add',
      size: 14,
      tracking: 0.02,
      weight: 600,
      room: BAR.button,
    },
    {
      // Reading a friend's QR: both lines are the frame's width, one word each.
      where: 'src/screens/JoinScan.tsx:194 join.typeCode',
      key: 'join.typeCode',
      size: 15,
      tracking: 0.04,
      room: DESIGN_W,
    },
    {
      where: 'src/screens/JoinScan.tsx:178 join.cameraDenied',
      key: 'join.cameraDenied',
      size: 11,
      room: DESIGN_W,
    },
    {
      // The action row, three pills sharing it (`Table.tsx:316-331`).
      where: 'src/screens/Table.tsx:316 table.fold',
      key: 'table.fold',
      size: 12,
      room: ACTION_ROOM,
    },
    {
      // The answer is the middle pill of three, and one of two: the three is
      // where it has the least room.
      where: 'src/screens/Table.tsx:325 table.call',
      key: 'table.call',
      values: { amount: formatAmount(1250, language) },
      size: 14,
      room: ACTION_ROOM,
    },
    {
      where: 'src/screens/Table.tsx:325 table.check',
      key: 'table.check',
      size: 14,
      room: ACTION_ROOM,
    },
    {
      where: 'src/screens/Table.tsx:331 table.raise',
      key: 'table.raise',
      size: 13,
      room: ACTION_ROOM,
    },
    {
      where: 'src/screens/Table.tsx:331 table.bet',
      key: 'table.bet',
      size: 13,
      room: ACTION_ROOM,
    },
    {
      where: 'src/screens/Table.tsx:331 table.allIn',
      key: 'table.allIn',
      size: 13,
      room: ACTION_ROOM,
    },
    {
      // Whose turn it is, across the width of the frame, tracked wide and
      // nowrap: 20 px of type with 0.14em after each character (`Table.tsx:231-249`).
      where: 'src/screens/Table.tsx:247 table.away',
      key: 'table.away',
      size: 20,
      tracking: 0.14,
      weight: 600,
      room: DESIGN_W,
    },
    {
      where: 'src/screens/Table.tsx:247 table.yourTurn',
      key: 'table.yourTurn',
      size: 20,
      tracking: 0.14,
      weight: 600,
      room: DESIGN_W,
    },
    {
      where: 'src/screens/Table.tsx:247 table.waitingBigBlind',
      key: 'table.waitingBigBlind',
      size: 20,
      tracking: 0.14,
      weight: 600,
      room: DESIGN_W,
    },
    {
      // The seat number is drawn as the room sent it, and ten seats is the table.
      where: 'src/screens/Table.tsx:247 table.seatTurn',
      key: 'table.seatTurn',
      values: { seat: '10' },
      size: 20,
      tracking: 0.14,
      weight: 600,
      room: DESIGN_W,
    },
    {
      // The showdown's two presses: the way in is the screen's pill, the way out
      // a word across the whole width (`Showdown.tsx:571-595`, `Pill.tsx:41-53`).
      where: 'src/screens/Showdown.tsx:572 showdown.open',
      key: 'showdown.open',
      size: 17,
      tracking: 0.04,
      room: CARD.width,
    },
    {
      where: 'src/screens/Showdown.tsx:590 showdown.muck',
      key: 'showdown.muck',
      size: 12,
      tracking: 0.08,
      room: DESIGN_W,
    },
    {
      // The folds card's name, with the button that defines it 26 along the row
      // (`Stats.tsx:124-145`, `Stats.tsx:417-429`).
      where: 'src/screens/Stats.tsx:428 stats.folds',
      key: 'stats.folds',
      size: 13,
      weight: 500,
      room: CARD.width - 20 - (44 - 5 - 13),
    },
    {
      // The board's own count, in the room between the code and the QR card it
      // is drawn against (`Dealer.tsx:207-221`, on the 844-wide board).
      where: 'src/screens/Dealer.tsx:215 dealer.seated',
      key: 'dealer.seated',
      values: { seated: '10' },
      size: 15,
      weight: 500,
      room: 574 - 120,
    },
  ]
}

/**
 * One language's word for a key, with the placeholders a screen would give it.
 *
 * Read out of the dictionary the screen reads, not through i18next: a key that
 * one language is missing is a screen that says the key, and a fallback into
 * English would measure the wrong word for it. `values` is what the screen puts
 * in `{{placeholders}}`.
 */
function read(language: Language, key: string, values?: Record<string, string>): string {
  const dictionary = resources[language].translation as unknown as Record<string, unknown>
  const text = key
    .split('.')
    .reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], dictionary)
  if (typeof text !== 'string') throw new Error(`${language} has no "${key}"`)
  if (values === undefined) return text
  return text.replace(/\{\{(\w+)\}\}/g, (whole, name: string) => values[name] ?? whole)
}

/**
 * Both ratios the frame is drawn at, and the reason they are both here.
 *
 * Every horizontal length on these screens is a share of one number — the
 * frame's `--u` — and a word's size is capped at its design px (`t()`, and the
 * table's own `u()`), so a word is widest for its room at the design's width and
 * the same width either side of it. What the ratio changes is where a line sits
 * down the screen, not how wide it is. The one thing that could break that is
 * the home column drawing its cards at less than the frame's unit while the QR
 * glyph on the hero card keeps it (`TableCard.tsx:90` draws `88 * unit`, while
 * the card's own 342 is `u(342)`) — so the block has to fit at both bounds, and
 * that is `blockScale` below rather than an assumption.
 */
const RATIOS = [SQUAREST_RATIO, TALLEST_RATIO]

/**
 * The home column's own figures (`Home.tsx:12-13`, `HomeColumn.tsx:12-31`): the
 * hero card's 184, the 118 under it and the 20 between them; the column's foot
 * is the install bar's 68 plus the 2 the mock-up leaves under it, and the notch
 * takes 34 of a phone's own bottom. `blockScale` takes the 84 the header occupies
 * out of the room itself.
 */
const COLUMN = { block: 184 + 118 + 20, safeBottom: 34, bar: INSTALL_BAR_H + 2 }

describe('every word a screen draws', () => {
  for (const language of LANGUAGES) {
    it(`fits the room its place gives it, in ${language}`, () => {
      const found = overflows(slots(language), (key, values) => read(language, key, values))
      expect(
        found.map(
          ({ slot, text, drawn, room }) =>
            `${slot.where}: "${text}" is ${drawn.toFixed(1)} of ${room.toFixed(1)} design px`,
        ),
      ).toEqual([])
    })
  }

  it('is a check that fails: the words these screens used to draw are too wide for them', () => {
    // The hero card's title was "Join a table" in English, "Unirse a una mesa"
    // and "Entrar em uma mesa" beside it — each wider than the 204 the card
    // leaves between its title and the glyph, and each drawn through it. The
    // other invitation was in that same place on the signed-in home, and just as
    // wide there.
    const tooLong: Slot = {
      where: 'the hero card',
      key: 'home.open',
      size: 38,
      tracking: -0.01,
      weight: 600,
      room: HERO_ROOM,
    }
    for (const text of [
      'Join a table',
      'Unirse a una mesa',
      'Entrar em uma mesa',
      'Open a table',
      'Abrir una mesa',
      'Abrir uma mesa',
    ]) {
      const found = overflows([tooLong], () => text)
      expect(found).toHaveLength(1)
      expect(found[0].drawn).toBeGreaterThan(HERO_ROOM)
    }
    // …and the words that replaced them fit.
    for (const text of ['Join', 'Open', 'Abrir']) expect(overflows([tooLong], () => text)).toEqual([])
  })

  it('is measured at both ratios the frame is drawn at', () => {
    // Two ratios, one verdict: nothing above is a room that moves with the
    // ratio — unless the home column ever shrank the cards under their words.
    for (const ratio of RATIOS) {
      for (const glass of [320, 375, 390, 430, 520]) {
        const frame = appFrame(glass, glass * ratio)
        const unit = frame.width / DESIGN_W
        const room = frame.height - (COLUMN.safeBottom + COLUMN.bar * unit)
        expect(blockScale(room, unit, COLUMN.block), `${glass} at ${ratio}`).toBe(1)
      }
    }
  })
})

/**
 * The widths are a table read from the font rather than the font itself
 * (`scripts/font-metrics.mjs`), so a character the table has never seen is a
 * character it cannot measure. This says which one, and the fix is one command,
 * rather than a word silently measured short.
 */
describe('the widths the check measures with', () => {
  const strings = (value: unknown): string[] =>
    typeof value === 'string'
      ? [value]
      : Object.values(value as Record<string, unknown>).flatMap(strings)

  it('cover every character the six dictionaries write', () => {
    const missing: string[] = []
    for (const [language, { translation }] of Object.entries(resources)) {
      for (const text of strings(translation)) {
        for (const weight of [400, 700]) {
          try {
            width(text, 13, { weight })
          } catch (error) {
            missing.push(`${language}: ${(error as Error).message}`)
          }
        }
      }
    }
    expect(missing).toEqual([])
  })
})
