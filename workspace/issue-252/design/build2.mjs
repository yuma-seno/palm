import { writeFileSync } from 'node:fs'

// v2 — the same 390 x 844 frame, with the far side and every sentence taken out.
const W = 390
const H = 844
const FONT = "'Noto Sans CJK JP','Noto Sans JP',sans-serif"

const BG = '#070708'
const PLATE2 = '#1c1c1f' // --bg-700
const FACE = '#f6f4ee' // --fg, paper
const FG64 = 'rgba(246,244,238,0.64)'
const FG50 = 'rgba(246,244,238,0.5)'
const MUTED = '#9a999e'
const ACC = '#ee5a3c' // 朱
const INK = '#161618'

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')

function text(x, y, size, weight, fill, str, anchor = 'start', ls = '0') {
  return `<text x="${x}" y="${y}" font-family="${FONT}" font-size="${size}" font-weight="${weight}" letter-spacing="${ls}" fill="${fill}" text-anchor="${anchor}">${esc(str)}</text>`
}

const FILT = new Map()
function sh(w) {
  const id = `sh-${Math.round(w * 10)}`
  FILT.set(
    id,
    `<filter id="${id}" x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="0" dy="${(w * 0.057).toFixed(2)}" stdDeviation="${(w * 0.045).toFixed(2)}" flood-color="#000" flood-opacity="0.55"/></filter>`,
  )
  return `url(#${id})`
}

const SUIT = {
  s: 'M50 8 C46 34 17 47 17 64 c0 11 8 19 18 19 3 0 6-1 8-3 l-5 16 h24 l-5-16 c2 2 5 3 8 3 10 0 18-8 18-19 0-17-29-30-33-56Z',
  h: 'M50 92 C20 69 8 53 8 35 8 20 19 9 32 9 c9 0 15 4 18 11 3-7 9-11 18-11 13 0 24 11 24 26 0 18-12 34-42 57Z',
  d: 'M50 6 L87 50 L50 94 L13 50Z',
}
const LABEL = { 14: 'A', 13: 'K', 12: 'Q', 11: 'J', 10: '10' }

function pip(suit, size) {
  const fill = suit === 'h' || suit === 'd' ? ACC : INK
  if (suit === 'c')
    return `<g transform="scale(${size / 100})" fill="${fill}"><circle cx="50" cy="31" r="17"/><circle cx="27" cy="60" r="17"/><circle cx="73" cy="60" r="17"/><path d="M42 62 l-6 32 h28 l-6-32 z"/></g>`
  return `<g transform="scale(${size / 100})" fill="${fill}"><path d="${SUIT[suit]}"/></g>`
}

function card(x, y, w, rank, suit, shadow = true) {
  const h = w * 1.44
  const label = LABEL[rank] ?? String(rank)
  const size = label.length === 1 ? w * 0.36 : w * 0.28
  const p = w * 0.21
  const red = suit === 'h' || suit === 'd'
  return `<g${shadow ? ` filter="${sh(w)}"` : ''} transform="translate(${x} ${y})"><rect width="${w}" height="${h}" rx="${w * 0.11}" fill="${FACE}"/>${text(w * 0.82, h * 0.78, size, 500, red ? ACC : INK, label, 'end', '-0.02em')}<g transform="translate(${w * 0.78 - p / 2} ${h * 0.82})">${pip(suit, p)}</g></g>`
}

function cardBack(x, y, w, shadow = true) {
  const h = w * 1.44
  const r = w * 0.1
  const i = w * 0.085
  const j = i + w * 0.055
  return `<g${shadow ? ` filter="${sh(w)}"` : ''} transform="translate(${x} ${y})"><rect width="${w}" height="${h}" rx="${r}" fill="${PLATE2}"/><rect x="${i}" y="${i}" width="${w - 2 * i}" height="${h - 2 * i}" rx="${r * 0.6}" fill="none" stroke="${FACE}" stroke-opacity="0.3"/><rect x="${j}" y="${j}" width="${w - 2 * j}" height="${h - 2 * j}" rx="${r * 0.45}" fill="none" stroke="${FACE}" stroke-opacity="0.12"/><g transform="translate(${w / 2} ${h / 2}) scale(${(w * 0.4) / 100}) translate(-50 -50)" opacity="0.42"><path d="M12 22 a12 12 0 0 1 12 -12 h32 l24 24 v54 a12 12 0 0 1 -12 12 h-44 a12 12 0 0 1 -12 -12 Z" fill="${FACE}"/><path d="M56 10 l24 24 h-14 a10 10 0 0 1 -10 -10 Z" fill="${FACE}"/></g></g>`
}

// ---- what the screen is made of (src/screens/Showdown.tsx) ---------------------
const BOARD_TOP = 306
const BOARD_W = 62
const BOARD_GAP = 8
const OWN_TOP = 403.3
const OWN_W = 148
const PILL_TOP = 678
const PILL_H = 58
const BAR_Y = 700
const CHIP_TOP = 640
const CHIP_H = 26
const MUCK_Y = 762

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
]

/** The meta line, the board, the hand, the way out: everything that is already there. */
function base({ ownOpen = false, mucked = false, bar = null }) {
  const out = []
  out.push(`<rect width="${W}" height="${H}" fill="${BG}"/>`)
  out.push(
    `<defs><linearGradient id="edge" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${ACC}" stop-opacity="0"/><stop offset="0.22" stop-color="${ACC}" stop-opacity="0.3"/><stop offset="0.78" stop-color="${ACC}" stop-opacity="0.3"/><stop offset="1" stop-color="${ACC}" stop-opacity="0"/></linearGradient></defs>`,
  )
  out.push(`<rect y="0" width="${W}" height="2" fill="url(#edge)"/>`)
  out.push(text(24, 39, 13, 400, MUTED, '7QF2', 'start', '0.06em'))
  out.push(text(195, 39, 13, 400, MUTED, '5/10 ・ アンティ 5', 'middle'))
  out.push(text(366, 39, 13, 400, MUTED, '3番', 'end'))
  BOARD.forEach((c, i) => out.push(card(24 + i * (BOARD_W + BOARD_GAP), BOARD_TOP, BOARD_W, c[0], c[1])))
  const step = OWN_W - 33
  const left = (W - (OWN_W + step)) / 2
  if (mucked) out.push(text(W / 2, OWN_TOP + OWN_W * 0.72, 13, 400, FG50, 'マック', 'middle', '0.18em'))
  else if (ownOpen) out.push(card(left + step, OWN_TOP, OWN_W, MINE[1][0], MINE[1][1]) + card(left, OWN_TOP, OWN_W, MINE[0][0], MINE[0][1]))
  else out.push(cardBack(left + step, OWN_TOP, OWN_W) + cardBack(left, OWN_TOP, OWN_W))
  out.push(text(W / 2, 822, 13, 400, FG50, '退出する', 'middle', '0.04em'))
  if (bar !== null) out.push(...hairline(bar))
  return out
}

/** The one moving line: 2px at 700, filling or draining. No words either way. */
function hairline(fraction) {
  const out = [`<rect x="24" y="${BAR_Y}" width="342" height="2" rx="1" fill="${PLATE2}"/>`]
  if (fraction > 0) out.push(`<rect x="24" y="${BAR_Y}" width="${342 * fraction}" height="2" rx="1" fill="${FG64}"/>`)
  return out
}

/** The press, at any size: the screen draws it at 342 x 58, the check at 48 and 24. */
function openPill(x = 24, y = PILL_TOP, k = 1) {
  return [
    `<rect x="${x}" y="${y}" width="${342 * k}" height="${PILL_H * k}" rx="${(PILL_H * k) / 2}" fill="${FACE}"/>`,
    text(x + 171 * k, y + 36 * k, 17 * k, 400, INK, 'オープン', 'middle', '0.04em'),
  ]
}

/** マック: one small word under the button, not a second button. */
function muckLink(x = 24, y = MUCK_Y, k = 1) {
  return [text(x + 171 * k, y, 12 * k, 400, FACE, 'マック', 'middle', '0.08em')]
}

/** The aggressor's one word: 朱, 26 tall, directly over the press. */
function chip(x = (W - 116) / 2, y = CHIP_TOP, k = 1) {
  return [
    `<rect x="${x}" y="${y}" width="${116 * k}" height="${CHIP_H * k}" rx="${(CHIP_H * k) / 2}" fill="rgba(238,90,60,0.10)" stroke="rgba(238,90,60,0.55)"/>`,
    text(x + 58 * k, y + 17.5 * k, 12 * k, 500, ACC, '最初にオープン', 'middle', '0.06em'),
  ]
}

const STATES = {
  'a-wait': {
    title: 'A 待機（アクション終了から 1 秒）',
    note: '押すものは無い。2px の線だけが 1000ms で伸びる。',
    body: [...base({ bar: 0.6 })],
  },
  'b-open': {
    title: 'B オープン待ち',
    note: '1000ms でオープンが出る。ほかに何も足さない。',
    body: [...base({}), ...openPill()],
  },
  'c-aggressor': {
    title: 'C オープン待ち（アグレッサー）',
    note: 'ボタンの上に 1 語。誰かが開いたら消える。',
    body: [...base({}), ...chip(), ...openPill()],
  },
  'd-opened': {
    title: 'D オープンした後（押した場合・オールインの自動も同じ絵）',
    note: '自分の 2 枚が表になり、押すものは消える。',
    body: [...base({ ownOpen: true })],
  },
  'e-beaten': {
    title: 'E 負けている（マック）',
    note: 'マックはボタンの下の小さな 1 語。勝っているときは出ない。',
    body: [...base({}), ...openPill(), ...muckLink()],
  },
  'f-mucked': {
    title: 'F マックした後',
    note: '手の場所に「マック」だけが残る。',
    body: [...base({ mucked: true })],
  },
  'g-all-open': {
    title: 'G 全員そろった（3 秒）',
    note: '線が 3000ms で減る。0 で結果。',
    body: [...base({ ownOpen: true, bar: 0.4 })],
  },
}

const defs = () => `<defs>${[...FILT.values()].join('')}</defs>`
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img">\n${defs()}\n${body.join('\n')}\n</svg>\n`

for (const [name, s] of Object.entries(STATES)) {
  writeFileSync(new URL(`./v2-showdown-open-${name}.svg`, import.meta.url), svg(W, H, s.body))
}

// ---- the sheet: the seven screens, the parts, the beats ------------------------
{
  const order = ['a-wait', 'b-open', 'c-aggressor', 'd-opened', 'e-beaten', 'f-mucked', 'g-all-open']
  const COL_W = 390
  const GAP = 48
  const CAP = 72
  const SHEET_W = 4 * COL_W + 5 * GAP
  const ROW_H = H + CAP
  const T = 2 * ROW_H + 3 * GAP + 300
  const SHEET_H = T + 300
  const out = [`<rect width="${SHEET_W}" height="${SHEET_H}" fill="${BG}"/>`]
  out.push(text(GAP, 52, 22, 500, FACE, 'ショーダウンのオープン演出 — v2', 'start', '0.02em'))
  out.push(
    text(
      GAP,
      80,
      13,
      400,
      FG64,
      '390 × 844。墨 #070708 / 紙 #f6f4ee / 朱 #ee5a3c。ほかの人の手は出さない（対面で見える）。',
      'start',
    ),
  )
  order.forEach((name, k) => {
    const s = STATES[name]
    const x = GAP + (k % 4) * (COL_W + GAP)
    const y = 120 + Math.floor(k / 4) * (ROW_H + GAP)
    out.push(`<g transform="translate(${x} ${y})"><rect width="${COL_W}" height="${H}" fill="${BG}" stroke="rgba(246,244,238,0.10)"/>${s.body.join('')}</g>`)
    out.push(text(x, y + H + 26, 14, 500, FACE, s.title, 'start'))
    out.push(text(x, y + H + 46, 11, 400, MUTED, s.note, 'start'))
  })

  // the eighth slot: the parts, and the same three at 48 and 24
  {
    const x = GAP + 3 * (COL_W + GAP)
    const y = 120 + ROW_H + GAP
    out.push(`<g transform="translate(${x} ${y})"><rect width="${COL_W}" height="${H}" fill="${BG}" stroke="rgba(246,244,238,0.10)"/>`)
    out.push(text(24, 44, 13, 500, MUTED, '部品と縮小確認'))
    out.push(...openPill(24, 72, 1))
    out.push(text(24, 152, 10, 400, FG50, 'オープン 342 × 58（実寸）'))
    out.push(...muckLink(24, 184, 1))
    out.push(text(24, 206, 10, 400, FG50, 'マック 12px / 0.08em（実寸・タップ 44）'))
    out.push(...chip(24, 232, 1))
    out.push(text(24, 282, 10, 400, FG50, '最初にオープン 116 × 26（実寸）'))

    const row = (label, sub, top, h) => {
      const k = h / PILL_H
      out.push(text(24, top - 34, 11, 500, MUTED, label))
      out.push(text(24, top - 18, 10, 400, FG50, sub))
      out.push(...openPill(24, top, k))
      out.push(...muckLink(24, top + h + 16, k))
      out.push(...chip(24, top + h + 34, k))
    }
    row('高さ 48px — 文字はまだ読める', 'オープン 48 / マック 10 / 最初にオープン 22', 348, 48)
    row('高さ 24px — 文字はつぶれる', '塗りの丸・線の 1 語・朱の丸だけが残り、まだ 3 つは区別できる', 510, 24)
    out.push(text(24, 620, 10, 400, FG50, '3 つは高さが違うだけで、色と形は実寸と同じ。'))
    out.push(text(24, 640, 10, 400, FG50, '24px で文字が読めないのは承知の上 — アプリ内にこの大きさは無い。'))
    out.push(`</g>`)
  }

  // the beats
  const x0 = GAP
  const px = (ms) => x0 + ms * 0.4
  out.push(text(x0, T - 34, 15, 500, FACE, 'モーションの順番'))
  out.push(`<line x1="${x0}" y1="${T}" x2="${x0 + 3440 * 0.4}" y2="${T}" stroke="rgba(246,244,238,0.22)"/>`)
  const beat = (ms, when, what, accent = false, anchor = 'middle') => {
    out.push(`<line x1="${px(ms)}" y1="${T - 8}" x2="${px(ms)}" y2="${T + 8}" stroke="${accent ? ACC : 'rgba(246,244,238,0.55)'}"/>`)
    out.push(text(px(ms), T - 14, 11, 500, accent ? ACC : FACE, when, anchor))
    out.push(text(px(ms), T + 26, 10, 400, MUTED, what, anchor))
  }
  beat(0, '0 ms', 'アクション終了・線が 1000ms で伸びる', false, 'start')
  beat(1000, '1000', 'オープンが出る／オールインは自動で表', true)
  beat(1600, '押した時', '2 枚が 160ms で表', false)
  beat(2600, '+3000', '全員そろってから 3000ms 待つ', true)
  beat(3400, '結果', '既存の結果画面', false)
  out.push(text(x0, T + 64, 10, 400, FG50, '早道: 一人がオープンして残り全員がマックしたら、3000ms は置かずに結果へ。'))

  writeFileSync(new URL('./v2-showdown-open-sheet.svg', import.meta.url), svg(SHEET_W, SHEET_H, out))
}

console.log('wrote', Object.keys(STATES).length, 'states + sheet')
