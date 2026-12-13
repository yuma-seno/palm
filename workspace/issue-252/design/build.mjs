import { writeFileSync } from 'node:fs'

// 390 x 844 — the design's frame (src/ui/design.ts), drawn at 1 design px = 1 unit.
const W = 390
const H = 844
const FONT = "'Noto Sans CJK JP','Noto Sans JP',sans-serif"

const BG = '#070708'
const PLATE = '#121214' // --bg-800
const PLATE2 = '#1c1c1f' // --bg-700, the card back
const FACE = '#f6f4ee' // --fg, paper
const FG64 = 'rgba(246,244,238,0.64)'
const FG50 = 'rgba(246,244,238,0.5)'
const MUTED = '#9a999e'
const ACC = '#ee5a3c' // 朱
const INK = '#161618'

const FILT = new Map()
/** The lift a card of width `w` sits on: the app's drop-shadow, in the card's own size. */
function sh(w) {
  const id = `sh-${Math.round(w * 10)}`
  FILT.set(
    id,
    `<filter id="${id}" x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="0" dy="${(w * 0.057).toFixed(2)}" stdDeviation="${(w * 0.045).toFixed(2)}" flood-color="#000" flood-opacity="0.55"/></filter>`,
  )
  return `url(#${id})`
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')

function text(x, y, size, weight, fill, str, anchor = 'start', ls = '0') {
  return `<text x="${x}" y="${y}" font-family="${FONT}" font-size="${size}" font-weight="${weight}" letter-spacing="${ls}" fill="${fill}" text-anchor="${anchor}">${esc(str)}</text>`
}

const SUIT = {
  // the design's suit outlines, 100x100 (src/ui/Card.tsx)
  s: 'M50 8 C46 34 17 47 17 64 c0 11 8 19 18 19 3 0 6-1 8-3 l-5 16 h24 l-5-16 c2 2 5 3 8 3 10 0 18-8 18-19 0-17-29-30-33-56Z',
  h: 'M50 92 C20 69 8 53 8 35 8 20 19 9 32 9 c9 0 15 4 18 11 3-7 9-11 18-11 13 0 24 11 24 26 0 18-12 34-42 57Z',
  d: 'M50 6 L87 50 L50 94 L13 50Z',
}
const LABEL = { 14: 'A', 13: 'K', 12: 'Q', 11: 'J', 10: '10' }

function pip(suit, size) {
  const red = suit === 'h' || suit === 'd'
  const fill = red ? ACC : INK
  if (suit === 'c')
    return `<g transform="scale(${size / 100})" fill="${fill}"><circle cx="50" cy="31" r="17"/><circle cx="27" cy="60" r="17"/><circle cx="73" cy="60" r="17"/><path d="M42 62 l-6 32 h28 l-6-32 z"/></g>`
  return `<g transform="scale(${size / 100})" fill="${fill}"><path d="${SUIT[suit]}"/></g>`
}

// CardFace: rank and pip in the bottom-right corner, as src/ui/Card.tsx draws them.
function card(x, y, w, rank, suit, shadow = false) {
  const h = w * 1.44
  const label = LABEL[rank] ?? String(rank)
  const size = label.length === 1 ? w * 0.36 : w * 0.28
  const p = w * 0.21
  const red = suit === 'h' || suit === 'd'
  return `<g${shadow ? ` filter="${sh(w)}"` : ''} transform="translate(${x} ${y})"><rect width="${w}" height="${h}" rx="${w * 0.11}" fill="${FACE}"/>${text(w * 0.82, h * 0.78, size, 500, red ? ACC : INK, label, 'end', '-0.02em')}<g transform="translate(${w * 0.78 - p / 2} ${h * 0.82})">${pip(suit, p)}</g></g>`
}

function cardBack(x, y, w, opacity = 1, shadow = false) {
  const h = w * 1.44
  const r = w * 0.1
  const i = w * 0.085
  const j = i + w * 0.055
  return `<g${shadow ? ` filter="${sh(w)}"` : ''} transform="translate(${x} ${y})" opacity="${opacity}"><rect width="${w}" height="${h}" rx="${r}" fill="${PLATE2}"/><rect x="${i}" y="${i}" width="${w - 2 * i}" height="${h - 2 * i}" rx="${r * 0.6}" fill="none" stroke="${FACE}" stroke-opacity="0.3"/><rect x="${j}" y="${j}" width="${w - 2 * j}" height="${h - 2 * j}" rx="${r * 0.45}" fill="none" stroke="${FACE}" stroke-opacity="0.12"/><g transform="translate(${w / 2} ${h / 2}) scale(${(w * 0.4) / 100}) translate(-50 -50)" opacity="0.42"><path d="M12 22 a12 12 0 0 1 12 -12 h32 l24 24 v54 a12 12 0 0 1 -12 12 h-44 a12 12 0 0 1 -12 -12 Z" fill="${FACE}"/><path d="M56 10 l24 24 h-14 a10 10 0 0 1 -10 -10 Z" fill="${FACE}"/></g></g>`
}

// ---- the screen's fixed parts (Showdown.tsx) ------------------------------------

const BOARD_TOP = 306
const BOARD_W = 62
const BOARD_GAP = 8
const OWN_TOP = 403.3
const OWN_W = 148
const PILL_TOP = 678
const PILL_H = 58
const LINE_Y = 650
const BAR_Y = 700

function frame({ board, own, ownOpen, mucked = false }) {
  const out = []
  out.push(`<rect width="${W}" height="${H}" fill="${BG}"/>`)
  // LiveEdge, dim: nobody's turn.
  out.push(
    `<defs><linearGradient id="edge" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${ACC}" stop-opacity="0"/><stop offset="0.22" stop-color="${ACC}" stop-opacity="0.3"/><stop offset="0.78" stop-color="${ACC}" stop-opacity="0.3"/><stop offset="1" stop-color="${ACC}" stop-opacity="0"/></linearGradient><filter id="sh" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="8" stdDeviation="9" flood-color="#000" flood-opacity="0.55"/></filter></defs>`,
  )
  out.push(`<rect y="0" width="${W}" height="2" fill="url(#edge)"/>`)
  // meta
  out.push(text(24, 39, 13, 400, MUTED, '7QF2', 'start', '0.06em'))
  out.push(text(195, 39, 13, 400, MUTED, '5/10 ・ アンティ 5', 'middle'))
  out.push(text(366, 39, 13, 400, MUTED, '3番', 'end'))
  out.push(text(W / 2, 822, 13, 400, FG50, '退出する', 'middle', '0.04em'))
  // board
  board.forEach((c, i) => out.push(card(24 + i * (BOARD_W + BOARD_GAP), BOARD_TOP, BOARD_W, c[0], c[1])))
  // the near side: my two cards, the left one on top
  const step = OWN_W - 33
  const left = (W - (OWN_W + step)) / 2
  if (mucked) {
    out.push(text(W / 2, OWN_TOP + OWN_W * 0.72, 13, 400, FG50, 'マック', 'middle', '0.18em'))
  } else if (ownOpen) {
    out.push(card(left + step, OWN_TOP, OWN_W, own[1][0], own[1][1], true) + card(left, OWN_TOP, OWN_W, own[0][0], own[0][1], true))
  } else {
    out.push(cardBack(left + step, OWN_TOP, OWN_W, 1, true) + cardBack(left, OWN_TOP, OWN_W, 1, true))
  }
  return out
}

// ---- the far side: one column per other seat --------------------------------

const COLS = (n) => {
  const gap = 10
  const col = Math.min(88, (342 - gap * (n - 1)) / n)
  const total = col * n + gap * (n - 1)
  return { col, gap, x0: (W - total) / 2 }
}

/** `seats`: [{ seat, state: 'down'|'open'|'muck', cards }] */
function farSide(seats, top = 172) {
  const { col, gap, x0 } = COLS(seats.length)
  const c = Math.min(48, Math.floor(col / 1.75))
  const step = c * 0.72
  const out = []
  seats.forEach((s, k) => {
    const cx = x0 + k * (col + gap) + col / 2
    out.push(text(cx, top - 8, 10, 400, MUTED, `${s.seat}番`, 'middle', '0.06em'))
    const left = cx - (c + step) / 2
    if (s.state === 'open') {
      out.push(card(left + step, top, c, s.cards[1][0], s.cards[1][1], true) + card(left, top, c, s.cards[0][0], s.cards[0][1], true))
    } else if (s.state === 'muck') {
      out.push(text(cx, top + c * 0.72 + 6, 10, 400, FG50, 'マック', 'middle', '0.12em'))
    } else {
      out.push(cardBack(left + step, top, c, 0.55))
      out.push(cardBack(left, top, c, 0.55))
    }
  })
  return out
}

function badge(top = 84) {
  return plate((W - 168) / 2, top)
}

// ---- the bottom band: a line, a hairline, one or two pills -------------------

function status(str, accent = false, size = 11) {
  return [text(W / 2, LINE_Y, size, 400, accent ? ACC : MUTED, str, 'middle', '0.04em')]
}

function bar(fraction, from = 24) {
  const track = `<rect x="24" y="${BAR_Y}" width="342" height="2" rx="1" fill="${PLATE2}"/>`
  const w = 342 * fraction
  const fill = w > 0 ? `<rect x="24" y="${BAR_Y}" width="${w}" height="2" rx="1" fill="${FG64}"/>` : ''
  return [track, fill]
}

function pill(label, { x = 24, y = PILL_TOP, w = 342, fill = false, size = 17 } = {}) {
  // the app's Pill: paper with the ink on it, or the plate with a 0.45 hairline (src/ui/Pill.tsx)
  const bg = fill ? FACE : PLATE2
  const fg = fill ? INK : FACE
  const border = fill ? '' : `<rect x="${x + 0.5}" y="${y + 0.5}" width="${w - 1}" height="${PILL_H - 1}" rx="${(PILL_H - 1) / 2}" fill="none" stroke="rgba(246,244,238,0.45)"/>`
  return [`<rect x="${x}" y="${y}" width="${w}" height="${PILL_H}" rx="${PILL_H / 2}" fill="${bg}"/>`, border, text(x + w / 2, y + 36, size, 400, fg, label, 'middle', '0.04em')]
}

/** The aggressor's plate, at any place: the screen's copy above, the small check's below. */
function plate(x, y, w = 168, h = 44) {
  return [
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="rgba(238,90,60,0.08)" stroke="rgba(238,90,60,0.55)"/>`,
    text(x + w / 2, y + 19, 13, 500, ACC, '最初にオープン', 'middle', '0.04em'),
    text(x + w / 2, y + 35, 10, 400, FG64, '誰も出さなければ', 'middle', '0.04em'),
  ]
}

const OPEN_FULL = () => pill('オープン', { fill: true })
const OPEN_HALF = () => pill('オープン', { x: 201, w: 165, fill: true })
const MUCK_HALF = () => pill('マック', { x: 24, w: 165, fill: false })

// ---- the hand every state is drawn on (one board, so the states agree) -------
const BOARD = [
  [13, 'd'],
  [7, 'h'],
  [2, 'd'],
  [11, 'c'],
  [4, 's'],
]
const MINE = [
  [14, 's'],
  [13, 'c'],
] // A♠ K♣ — ワンペア K
const SEAT1 = [
  [12, 's'],
  [12, 'h'],
] // Q Q — ワンペア Q, behind me
const SEAT2 = [
  [8, 'd'],
  [8, 'c'],
] // 8 8 — ワンペア 8, behind me
const SEAT4 = [
  [11, 'd'],
  [11, 'h'],
] // J J — スリーカード J, ahead of me

const seats = (s1 = 'down', s2 = 'down', s4 = 'down', others = []) => [
  { seat: 1, state: s1, cards: SEAT1 },
  { seat: 2, state: s2, cards: SEAT2 },
  { seat: 4, state: s4, cards: SEAT4 },
  ...others,
]

const STATES = {
  'a-wait': {
    title: 'A 待機（アクション終了から 1 秒）',
    note: 'ボタンはまだ出ない。細い線が 1000ms で伸びきる。',
    body: [...frame({ board: BOARD, own: MINE, ownOpen: false }), ...farSide(seats()), ...status('まもなくオープン'), ...bar(0.6)],
  },
  'b-aggressor': {
    title: 'B オープン待ち（アグレッサー）',
    note: '1000ms でボタンとバッジが出る。',
    body: [...frame({ board: BOARD, own: MINE, ownOpen: false }), ...badge(), ...farSide(seats()), ...status('あなたからオープンします'), ...OPEN_FULL()],
  },
  'c-opened': {
    title: 'C 自分がオープンした後',
    note: '自分の 2 枚が 160ms で表になる。押すものは無い。',
    body: [...frame({ board: BOARD, own: MINE, ownOpen: true }), ...farSide(seats('down', 'open', 'down')), ...status('ほかの人のオープンを待っています')],
  },
  'd-beaten': {
    title: 'D 他人がオープン・自分が負け（マック）',
    note: '負けている席にだけ「マック」が並ぶ。判定は 14px。',
    body: [...frame({ board: BOARD, own: MINE, ownOpen: false }), ...farSide(seats('down', 'down', 'open')), ...status('4番のスリーカードに負けています', false, 14), ...MUCK_HALF(), ...OPEN_HALF()],
  },
  'e-ahead': {
    title: 'E 他人がオープン・自分が勝ち（マックなし）',
    note: '勝っているのでマックは出ない。オープンは 1 つだけ。',
    body: [...frame({ board: BOARD, own: MINE, ownOpen: false }), ...farSide(seats('open', 'down', 'down')), ...status('1番のワンペアに勝っています', true, 14), ...OPEN_FULL()],
  },
  'f-allin': {
    title: 'F オールインの自動オープン',
    note: '1000ms で自動で表になる。マックは出ない。',
    body: [...frame({ board: BOARD, own: MINE, ownOpen: true }), ...farSide(seats()), ...status('オールインのため自動でオープン')],
  },
  'i-many': {
    title: 'I 6 人のとき（遠い側が 1 行に収まるか）',
    note: '列の幅は 342 を等分。カードは幅 35 まで縮む。',
    body: [
      ...frame({ board: BOARD, own: MINE, ownOpen: false }),
      ...farSide([
        { seat: 1, state: 'open', cards: SEAT1 },
        { seat: 2, state: 'down', cards: SEAT2 },
        { seat: 4, state: 'open', cards: SEAT4 },
        { seat: 5, state: 'down', cards: [[9, 's'], [9, 'h']] },
        { seat: 6, state: 'muck', cards: [[14, 'd'], [12, 'd']] },
        { seat: 7, state: 'down', cards: [[10, 'c'], [10, 'd']] },
      ]),
      ...status('4番のスリーカードに負けています', false, 14),
      ...MUCK_HALF(),
      ...OPEN_HALF(),
    ],
  },
  'j-nine': {
    title: 'J 9 人のとき（10 人卓の上限）',
    note: '列 29・カード幅 16。ランクは読めない。',
    body: [
      ...frame({ board: BOARD, own: MINE, ownOpen: false }),
      ...farSide([
        { seat: 1, state: 'open', cards: SEAT1 },
        { seat: 2, state: 'down', cards: SEAT2 },
        { seat: 4, state: 'open', cards: SEAT4 },
        { seat: 5, state: 'down', cards: [[9, 's'], [9, 'h']] },
        { seat: 6, state: 'muck', cards: [[14, 'd'], [12, 'd']] },
        { seat: 7, state: 'down', cards: [[10, 'c'], [10, 'd']] },
        { seat: 8, state: 'down', cards: [[5, 's'], [4, 'h']] },
        { seat: 9, state: 'down', cards: [[3, 'c'], [2, 'd']] },
        { seat: 10, state: 'open', cards: [[6, 's'], [6, 'h']] },
      ]),
      ...status('4番のスリーカードに負けています', false, 14),
      ...MUCK_HALF(),
      ...OPEN_HALF(),
    ],
  },
  'g-mucked': {
    title: 'G マックした後',
    note: '自分の 2 枚は伏せたまま消え、席は待つだけ。',
    body: [...frame({ board: BOARD, own: MINE, ownOpen: false, mucked: true }), ...farSide(seats('down', 'open', 'open')), ...status('ほかの人のオープンを待っています')],
  },
  'h-all-open': {
    title: 'H 全員そろった（3 秒待ち）',
    note: '全員そろったら 3000ms の線が減る。0 で結果。',
    body: [...frame({ board: BOARD, own: MINE, ownOpen: true }), ...farSide(seats('open', 'muck', 'open')), ...status('全員そろいました・まもなく結果'), ...bar(0.4)],
  },
}

const defs = () => `<defs>${[...FILT.values()].join('')}</defs>`
const svg = (body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img">\n${defs()}\n${body.join('\n')}\n</svg>\n`

for (const [name, s] of Object.entries(STATES)) {
  writeFileSync(new URL(`./showdown-open-${name}.svg`, import.meta.url), svg(s.body))
}

// ---- the sheet: every state, with its caption -------------------------------
const order = ['a-wait', 'b-aggressor', 'c-opened', 'd-beaten', 'e-ahead', 'f-allin', 'g-mucked', 'h-all-open']
const COL_W = 390
const GAP = 48
const CAP = 76
const SHEET_W = 4 * COL_W + 5 * GAP
const SHEET_H = 2 * (H + CAP) + 2 * GAP + 120 + 280
{
  const out = [`<rect width="${SHEET_W}" height="${SHEET_H}" fill="${BG}"/>`]
  out.push(text(GAP, 52, 22, 500, FACE, 'ショーダウンのオープン演出 — 状態ごとの画面', 'start', '0.02em'))
  out.push(
    text(
      GAP,
      80,
      13,
      400,
      FG64,
      '390 × 844。墨 #070708 / 紙 #f6f4ee / 朱 #ee5a3c。ショーダウン画面（src/screens/Showdown.tsx）の上に描く。',
      'start',
    ),
  )
  order.forEach((name, k) => {
    const s = STATES[name]
    const x = GAP + (k % 4) * (COL_W + GAP)
    const y = 120 + Math.floor(k / 4) * (H + CAP + GAP)
    out.push(`<g transform="translate(${x} ${y})"><rect width="${COL_W}" height="${H}" fill="${BG}" stroke="rgba(246,244,238,0.10)"/>${s.body.join('')}</g>`)
    out.push(text(x, y + H + 26, 14, 500, FACE, s.title, 'start'))
    out.push(text(x, y + H + 46, 11, 400, MUTED, s.note, 'start'))
  })
  // the beats, on one axis: 0 to 4000ms at 0.4px the ms
  const T = 2200
  const x0 = 48
  const px = (ms) => x0 + ms * 0.4
  out.push(text(x0, T - 34, 15, 500, FACE, 'モーションの順番'))
  out.push(`<line x1="${x0}" y1="${T}" x2="${x0 + 3440 * 0.4}" y2="${T}" stroke="rgba(246,244,238,0.22)"/>`)
  const beat = (ms, when, what, accent = false, anchor = 'middle') => {
    const xa = anchor === 'start' ? px(ms) : anchor === 'end' ? px(ms) : px(ms)
    out.push(`<line x1="${px(ms)}" y1="${T - 8}" x2="${px(ms)}" y2="${T + 8}" stroke="${accent ? ACC : 'rgba(246,244,238,0.55)'}"/>`)
    out.push(text(xa, T - 14, 11, 500, accent ? ACC : FACE, when, anchor))
    out.push(text(xa, T + 26, 10, 400, MUTED, what, anchor))
  }
  beat(0, '0 ms', 'アクション終了・線が 1000ms で伸びる', false, 'start')
  beat(1000, '1000', 'オープンとバッジが出る／オールインは自動で表', true)
  beat(1600, '押した時（任意）', '自分の 2 枚が 160ms で表', false)
  beat(2600, '+3000', '全員そろってから 3000ms 待つ', true)
  beat(3400, '結果', '役名と獲得額（数字は 640ms）', false, 'middle')
  out.push(text(x0, T + 64, 10, 400, FG50, '早道: 一人がオープンして残り全員がマックしたら、3000ms は置かずに結果へ（線も出さない）。'))
  writeFileSync(new URL('./showdown-open-sheet.svg', import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SHEET_W} ${SHEET_H}">\n${defs()}\n${out.join('\n')}\n</svg>\n`)
}

// ---- the small-size check: the buttons and the badge at 24px tall -----------
{
  const SW = 780
  const SH = 620
  const out = [`<rect width="${SW}" height="${SH}" fill="${BG}"/>`]
  out.push(text(24, 44, 16, 500, FACE, '24px 相当の確認 — ボタンとバッジを縮めて見る', 'start', '0.02em'))
  out.push(text(24, 70, 11, 400, MUTED, '同じ 3 つを、実寸 / 高さ 48px / 高さ 24px で並べる。縮めたときに残るのは形と色だけ。'))

  const OPEN = (x, y, w) => pill('オープン', { x, y, w, fill: true })
  const MUCK = (x, y, w) => pill('マック', { x, y, w })

  // the three, at their real size, one under the other
  out.push(text(24, 112, 12, 500, MUTED, '実寸（390 幅の画面での大きさ）'))
  out.push(...OPEN(24, 124, 342))
  out.push(...MUCK(24, 198, 165))
  out.push(...plate(24, 272))
  out.push(text(400, 148, 11, 400, FG50, '塗りの丸＝押すもの。'))
  out.push(text(400, 222, 11, 400, FG50, '線の丸＝押さないもの（マック）。'))
  out.push(text(400, 296, 11, 400, FG50, '朱の板＝自分の順番（アグレッサー）。'))

  // the same three at a height of 48 and of 24: the width follows the height
  const row = (top, h, label, note) => {
    const k = h / PILL_H
    out.push(text(24, top - 12, 12, 500, MUTED, label))
    out.push(`<g transform="translate(24 ${top}) scale(${k})">${OPEN(0, 0, 342).join('')}</g>`)
    out.push(`<g transform="translate(${24 + 342 * k + 16} ${top + (h - PILL_H * k) / 2}) scale(${k})">${MUCK(0, 0, 165).join('')}</g>`)
    const kb = h / 44
    out.push(`<g transform="translate(${24 + (342 + 16) * k + 165 * k + 32} ${top + (h - 44 * kb) / 2}) scale(${kb})">${plate(0, 0).join('')}</g>`)
    out.push(text(24, top + h + 18, 11, 400, FG50, note))
  }
  row(400, 48, '高さ 48px（×0.83）', '文字はまだ読める。形も色も同じ。')
  row(512, 24, '高さ 24px（×0.41）', '文字はつぶれて読めない。塗り / 線 / 朱の 3 つだけが残る。')
  writeFileSync(new URL('./showdown-open-small.svg', import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SW} ${SH}">\n${out.join('\n')}\n</svg>\n`)
}

console.log('wrote', Object.keys(STATES).length, 'states + sheet + small')
