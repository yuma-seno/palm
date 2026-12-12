/**
 * Builds the mocks under out/ — the player screen with the board (river), the
 * same screen with a thumb on the cards, the board's five states, and the two
 * room-creation modes.
 *
 * Every number is design px on a 390x844 canvas, taken from the code the screens
 * are drawn with: `src/ui/design.ts` (x/y), `src/table/numbers.ts` (BAND 150/262,
 * TIERS), `src/table/Cards.tsx` (CARD_W 140, step 107), `src/ui/Card.tsx` (1.44
 * height, 0.11 radius, index at 0.82/0.78, pip 0.21, back --bg-700), 
 * `src/screens/Table.tsx` (ACTIONS left 24 gap 9 height 50, top y(468)),
 * `src/table/Hand.tsx` (HAND_CY 712, LIFT 55), `src/table/OddsPanel.tsx`
 * (left 24 width 86 top 618 line 17.5).
 *
 *   node build.mjs
 */
import { writeFileSync, mkdirSync } from 'node:fs'

const OUT = '/tmp/atomaton-workspace/design/out'

const C = {
  ink: '#070708', // --bg-950
  face: '#121214', // --bg-800
  raised: '#1c1c1f', // --bg-700
  fg: '#f6f4ee', // --fg
  muted: '#9a999e', // --muted
  acc: '#ee5a3c', // --acc / --red
  inkPaper: '#101013',
  hair: 'rgba(246,244,238,0.18)',
  slot: 'rgba(246,244,238,0.16)',
}

const W = 390
const H = 844

/* ── primitives ─────────────────────────────────────────────────────────── */

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const round = (n, d = 2) => Number(n.toFixed(d))

function txt(x, y, s, o = {}) {
  const {
    size = 13,
    weight = 400,
    fill = C.fg,
    anchor = 'start',
    tracking = null,
    opacity = null,
    numeric = false,
  } = o
  const attrs = [
    `x="${x}"`,
    `y="${y}"`,
    `font-size="${size}"`,
    weight === 400 ? '' : `font-weight="${weight}"`,
    `fill="${fill}"`,
    anchor === 'start' ? '' : `text-anchor="${anchor}"`,
    tracking === null ? '' : `letter-spacing="${tracking}"`,
    opacity === null ? '' : `opacity="${opacity}"`,
    numeric ? 'style="font-variant-numeric:tabular-nums"' : '',
  ]
    .filter(Boolean)
    .join(' ')
  return `<text ${attrs}>${esc(s)}</text>`
}

function rect(x, y, w, h, o = {}) {
  const { r = 0, fill = 'none', stroke = null, width = 1, dash = null, opacity = null } = o
  return `<rect x="${round(x)}" y="${round(y)}" width="${round(w)}" height="${round(h)}"${
    r ? ` rx="${r}"` : ''
  } fill="${fill}"${stroke === null ? '' : ` stroke="${stroke}" stroke-width="${width}"`}${
    dash === null ? '' : ` stroke-dasharray="${dash}"`
  }${opacity === null ? '' : ` opacity="${opacity}"`}/>`
}

/** The suits, drawn in a 100 box (src/ui/Card.tsx). */
const SUIT = {
  s: '<path d="M50 8 C46 34 17 47 17 64 c0 11 8 19 18 19 3 0 6-1 8-3 l-5 16 h24 l-5-16 c2 2 5 3 8 3 10 0 18-8 18-19 0-17-29-30-33-56Z"/>',
  h: '<path d="M50 92 C20 69 8 53 8 35 8 20 19 9 32 9 c9 0 15 4 18 11 3-7 9-11 18-11 13 0 24 11 24 26 0 18-12 34-42 57Z"/>',
  d: '<path d="M50 6 L87 50 L50 94 L13 50Z"/>',
  c: '<circle cx="50" cy="31" r="17"/><circle cx="27" cy="60" r="17"/><circle cx="73" cy="60" r="17"/><path d="M42 62 l-6 32 h28 l-6-32 z"/>',
}

const LABELS = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' }
const rankLabel = (rank) => LABELS[rank] ?? String(rank)
const RED = (suit) => suit === 'h' || suit === 'd'

/** One card, face up: paper, the index where the thumb leaves it, the pip under it. */
function cardFace(x, y, w, card) {
  const h = w * 1.44
  const label = rankLabel(card.rank)
  const size = label.length === 1 ? w * 0.36 : w * 0.28
  const pip = w * 0.21
  const colour = RED(card.suit) ? C.acc : C.inkPaper
  return [
    rect(x, y, w, h, { r: round(w * 0.11), fill: C.fg }),
    txt(round(x + w * 0.82), round(y + h * 0.78), label, {
      size: round(size),
      weight: 500,
      fill: colour,
      anchor: 'end',
      tracking: '-0.02em',
    }),
    `<g transform="translate(${round(x + w * 0.78 - pip / 2)} ${round(y + h * 0.82)}) scale(${round(pip / 100, 4)})" fill="${colour}">${SUIT[card.suit]}</g>`,
  ].join('\n  ')
}

/** The slot a card will be dealt into: a 1px dashed outline, the dealer board's own. */
function cardSlot(x, y, w) {
  return rect(x, y, w, w * 1.44, { r: round(w * 0.11), stroke: C.slot, width: 1, dash: '3 3' })
}

const CARD_MARK =
  '<path d="M12 22 a12 12 0 0 1 12 -12 h32 l24 24 v54 a12 12 0 0 1 -12 12 h-44 a12 12 0 0 1 -12 -12 Z"/>' +
  '<path d="M56 10 l24 24 h-14 a10 10 0 0 1 -10 -10 Z"/>'

/** The back: the raised face, a double paper rule, the mark at 42% (src/ui/Card.tsx). */
function cardBack(x, y, w) {
  const h = w * 1.44
  const r = w * 0.1
  const i = w * 0.085
  const j = i + w * 0.055
  const s = (w * 0.4) / 100
  return [
    rect(x, y, w, h, { r: round(r), fill: C.raised }),
    rect(x + i, y + i, w - 2 * i, h - 2 * i, { r: round(r * 0.6), stroke: C.fg, opacity: 0.3 }),
    rect(x + j, y + j, w - 2 * j, h - 2 * j, { r: round(r * 0.45), stroke: C.fg, opacity: 0.12 }),
    `<g transform="translate(${round(x + w / 2 - 46 * s)} ${round(y + h / 2 - 55 * s)}) scale(${round(s, 4)})" fill="${C.fg}" opacity="0.42">${CARD_MARK}</g>`,
  ].join('\n  ')
}

/** `filter: drop-shadow(0 8px 18px rgba(0,0,0,0.55))` — the design's one shadow (rule 3). */
const LIFT_DEFS =
  '<defs><filter id="lift" x="-40%" y="-30%" width="180%" height="170%">' +
  '<feDropShadow dx="0" dy="8" stdDeviation="9" flood-color="#000000" flood-opacity="0.55"/>' +
  '</filter></defs>'

/* ── the board band ─────────────────────────────────────────────────────── */

/** 62 wide with four 8px gaps: five cards fill exactly the 342 the margins leave. */
const BOARD = { w: 62, gap: 8, top: 330, label: 'ボード', labelY: 322 }
const boardX = (i) => 24 + i * (BOARD.w + BOARD.gap)

/** The label and five slots: the band never changes height, whatever street it is. */
function boardBand({ cards = [], label = true, opacity = null, top = BOARD.top }) {
  const parts = []
  if (label) {
    parts.push(txt(24, BOARD.labelY + (top - BOARD.top), BOARD.label, { size: 11, weight: 500, fill: C.muted, tracking: '0.12em' }))
  }
  for (let i = 0; i < 5; i += 1) {
    const card = cards[i]
    const x = boardX(i)
    parts.push(card === undefined ? cardSlot(x, top, BOARD.w) : cardFace(x, top, BOARD.w, card))
  }
  return `<g${opacity === null ? '' : ` opacity="${opacity}"`}>${parts.join('\n  ')}</g>`
}

/* ── the player screen (src/screens/Table.tsx) ──────────────────────────── */

function header() {
  return [
    txt(24, 43, '7QF2', { size: 13, fill: C.muted, tracking: '0.06em' }),
    txt(195, 43, '2/5 ・ アンティ 5', { size: 13, fill: C.muted, anchor: 'middle' }),
    // The seat is a chip (#141, designs/134): the number, and the way to move it.
    rect(310, 28, 56, 34, { r: 17, fill: C.raised }),
    txt(322, 50, '3番', { size: 13, fill: C.fg }),
    `<path d="M350 43 l4 4 l4 -4" fill="none" stroke="${C.muted}" stroke-width="1.4" stroke-linecap="round"/>`,
  ].join('\n  ')
}

/** Under the seat, out of the lane the bet and the stack own (#141). */
function awayButton(opacity = 1) {
  return [
    rect(310, 74, 56, 28, { r: 14, fill: C.face, opacity }),
    txt(338, 92, '離席', { size: 11, fill: C.muted, anchor: 'middle', opacity }),
  ].join('\n  ')
}

function badgeRow() {
  return [
    rect(24, 68, 92, 48, { r: 24, fill: C.acc }),
    txt(70, 100, 'BTN', { size: 21, weight: 500, fill: C.ink, anchor: 'middle' }),
    txt(140, 100, 'あなたの番', { size: 21, fill: C.acc }),
  ].join('\n  ')
}

function numbers(bet, stack) {
  return [
    txt(24, 161, 'ベット', { size: 11, weight: 500, fill: C.muted, tracking: '0.12em' }),
    txt(366, 161, 'スタック', { size: 11, weight: 500, fill: C.muted, tracking: '0.12em', anchor: 'end' }),
    txt(24, 261, bet, { size: 132, weight: 300, fill: C.acc, tracking: '-0.035em', numeric: true }),
    txt(366, 261, stack, { size: 60, weight: 300, fill: C.fg, tracking: '-0.035em', anchor: 'end', numeric: true }),
  ].join('\n  ')
}

/** Three pills on one line, y(468), 50 tall (ACTIONS + ActionButton). */
function actions() {
  const pill = (x, label, size, filled) =>
    [
      filled
        ? rect(x + 0.5, 468, 108, 50, { r: 25, fill: C.fg })
        : rect(x + 0.5, 468, 108, 50, { r: 25, stroke: C.hair }),
      txt(x + 54.5, 497.5, label, { size, fill: filled ? C.ink : C.fg, anchor: 'middle' }),
    ].join('\n  ')
  return pill(24, 'フォールド', 12, false) + pill(141, 'コール 5', 14, true) + pill(258, 'レイズ', 13, false)
}

/** The pair at HAND_CY 712, one card sitting on the other. */
function hand({ cards = null, lift = 0 }) {
  const w = 140
  const top = 712 - (w * 1.44) / 2
  const left = 195 - 247 / 2 + lift
  const one = (i) => {
    const x = left + i * 107
    const face = cards === null ? cardBack(x, top, w) : cardFace(x, top, w, cards[i])
    return `<g filter="url(#lift)">${face}</g>`
  }
  return LIFT_DEFS + one(0) + one(1)
}

function oddsPanel(rows) {
  return rows
    .map(([name, value], i) =>
      txt(24, 631 + i * 17.5, name, { size: 12, fill: C.muted }) +
      txt(110, 631 + i * 17.5, value, { size: 12, fill: C.fg, anchor: 'end', numeric: true }),
    )
    .join('\n  ')
}

/** The 朱 line at the top of the screen: whose turn (LiveEdge). */
function liveEdge() {
  return `<defs><linearGradient id="live" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="${C.acc}" stop-opacity="0.22"/>
    <stop offset="100%" stop-color="${C.acc}" stop-opacity="0"/>
  </linearGradient></defs><rect width="390" height="16" fill="url(#live)"/>`
}

const ground = (w, h) => rect(0, 0, w, h, { fill: C.ink })

function svg(w, h, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" font-family="Noto Sans JP, Hiragino Sans, Yu Gothic, sans-serif">\n  ${body}\n</svg>\n`
}

/* ── 1. the table at the river ──────────────────────────────────────────── */

const RIVER = [
  { rank: 12, suit: 's' },
  { rank: 9, suit: 'h' },
  { rank: 3, suit: 'h' },
  { rank: 7, suit: 's' },
  { rank: 10, suit: 'd' },
]

function tableRiver() {
  const body = [
    ground(W, H),
    liveEdge(),
    header(),
    awayButton(),
    badgeRow(),
    numbers('5', '1,250'),
    boardBand({ cards: RIVER }),
    actions(),
    hand({}),
  ].join('\n  ')
  writeFileSync(`${OUT}/palm-table-board.svg`, svg(W, H, body))
}

/* ── 2. the same screen, a thumb on the cards ───────────────────────────── */

const TURN = [
  { rank: 12, suit: 'h' },
  { rank: 9, suit: 'h' },
  { rank: 3, suit: 's' },
  { rank: 7, suit: 's' },
]
const HOLD = [
  { rank: 13, suit: 'h' },
  { rank: 11, suit: 'h' },
]

// What the room computes for this hand on this board: atLeastOdds(handOdds(...))
// run against game/odds.ts — ワンペア 67%, ストレート 33%, フラッシュ 20%.
const PEEK_ODDS = [
  ['ワンペア', '67%'],
  ['ストレート', '33%'],
  ['フラッシュ', '20%'],
]

/**
 * The veil goes over everything the thumb is not on. The board is NOT put back:
 * it is drawn after the veil, at full strength, because the hand is read against
 * it and 朱 on paper is already only 3.10:1 -- any fade takes it under 3:1. The
 * away button is not drawn at all: #141 fades it out in 120ms while peeking.
 */
function tablePeek(boardOpacity, name) {
  const body = [
    ground(W, H),
    liveEdge(),
    header(),
    awayButton(0),
    badgeRow(),
    numbers('5', '1,250'),
    actions(),
    rect(0, 0, W, H, { fill: C.ink, opacity: 0.55 }),
    boardBand({ cards: TURN, opacity: boardOpacity }),
    hand({ cards: HOLD, lift: 55 }),
    oddsPanel(PEEK_ODDS),
  ].join('\n  ')
  writeFileSync(`${OUT}/${name}.svg`, svg(W, H, body))
}

/* ── 3. the board's five states, at 1:1 ─────────────────────────────────── */

const STREETS = [
  ['プリフロップ', '0 / 5　破線5つが場所を占める', []],
  ['フロップ', '3 / 5　右の2つは破線のまま', RIVER.slice(0, 3)],
  ['ターン', '4 / 5　位置は動かない', RIVER.slice(0, 4)],
  ['リバー', '5 / 5　5枚そろう', RIVER],
  ['ショーダウン', '同じ5枚を y306 に・ラベル無し', RIVER],
]

function statesSheet() {
  const rowH = 150
  const top = 84
  const height = top + rowH * STREETS.length + 24
  const parts = [
    ground(W, height),
    txt(24, 40, 'ボードの5状態', { size: 15, weight: 600 }),
    txt(24, 60, '1:1 / 390×844。ラベル y310、カード y330、62×89.28、間隔 8', { size: 11, fill: C.muted }),
  ]
  STREETS.forEach(([name, note, cards], i) => {
    const y = top + i * rowH
    parts.push(txt(24, y, name, { size: 13, weight: 500 }))
    parts.push(txt(112, y, note, { size: 11, fill: C.muted }))
    parts.push(boardBand({ cards, label: false, top: y + 16 }))
    if (i < STREETS.length - 1) parts.push(rect(24, y + 126, 342, 1, { fill: 'rgba(246,244,238,0.08)' }))
  })
  writeFileSync(`${OUT}/palm-board-states.svg`, svg(W, height, parts.join('\n  ')))
}

/* ── 4. the room's two modes ────────────────────────────────────────────── */

/**
 * The creation step: two ways to open a table, one of them chosen. The chosen
 * card is a raised face with a paper edge and a filled dot; the press that
 * follows is the screen's one paper pill, so the action still outweighs the
 * choice.
 */
function createPanel(kind) {
  const card = (y, title, sub, on) =>
    [
      rect(24, y, 342, 104, { r: 22, fill: C.face }),
      on ? rect(24, y, 342, 104, { r: 22, stroke: C.fg, width: 1.5 }) : '',
      txt(46, y + 38, title, { size: 19, weight: 600, fill: on ? C.fg : C.muted, opacity: on ? 1 : 0.8 }),
      txt(46, y + 62, sub, { size: 12.5, fill: C.muted, opacity: on ? 1 : 0.7 }),
      on
        ? `<circle cx="332" cy="${y + 52}" r="9" fill="none" stroke="${C.fg}" stroke-width="1.5"/><circle cx="332" cy="${y + 52}" r="4.5" fill="${C.fg}"/>`
        : `<circle cx="332" cy="${y + 52}" r="9" fill="none" stroke="${C.muted}" stroke-width="1.5" opacity="0.5"/>`,
    ].join('\n  ')

  const NONE = ['ディーラーなしで遊ぶ', 'ボードは全員のスマホに出ます']
  const DEALER = ['ディーラー端末を使う', 'この端末がボードになります']
  const guide =
    kind === 'dealerless'
      ? ['ディーラー画面はありません。', '配る・めくるは自動で進みます。']
      : ['この端末がディーラー画面になります。', '作ったあと、この端末で開きます。']

  return [
    txt(24, 76, 'ルームを作る', { size: 26, weight: 600 }),
    txt(24, 118, 'ルームのかたち', { size: 11, weight: 500, fill: C.muted, tracking: '0.12em' }),
    card(134, NONE[0], NONE[1], kind === 'dealerless'),
    card(250, DEALER[0], DEALER[1], kind === 'dealer'),
    txt(24, 396, guide[0], { size: 13, fill: C.muted }),
    txt(24, 418, guide[1], { size: 13, fill: C.muted }),
    rect(24, 700, 342, 60, { r: 30, fill: C.fg }),
    txt(195, 738, '卓を作る', { size: 17, weight: 600, fill: C.ink, anchor: 'middle' }),
  ].join('\n  ')
}

function createSheet() {
  const gap = 48
  const width = 24 + W + gap + W + 24
  const height = 844 + 96
  const frame = (x, kind, caption) => [
    rect(x, 56, W, H, { fill: C.ink, stroke: 'rgba(246,244,238,0.12)' }),
    `<g transform="translate(${x} 56)">${createPanel(kind)}</g>`,
    txt(x, 40, caption, { size: 13, weight: 500, fill: C.fg }),
  ].join('\n  ')
  const body = [
    ground(width, height),
    frame(24, 'dealer', 'A — ディーラー端末を選んだとき'),
    frame(24 + W + gap, 'dealerless', 'B — なしでプレイを選んだとき(案内は出ない)'),
  ].join('\n  ')
  writeFileSync(`${OUT}/palm-create-modes.svg`, svg(width, height, body))
}

/* ── run ────────────────────────────────────────────────────────────────── */

mkdirSync(OUT, { recursive: true })
tableRiver()
tablePeek(1, 'palm-table-peek')
statesSheet()
createSheet()
console.log('built', OUT)
