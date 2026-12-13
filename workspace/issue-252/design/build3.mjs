import { writeFileSync } from 'node:fs'

// v3 — the showdown open sequence, drawn twice: a room with no dealer (the board
// is on this phone) and one with a dealer (the board is on the dealer's screen).
const W = 390
const H = 844
const FONT = "'Noto Sans CJK JP','Noto Sans JP',sans-serif"

const BG = '#070708'
const PLATE2 = '#1c1c1f' // --bg-700
const FACE = '#f6f4ee' // --fg, paper
const FG64 = 'rgba(246,244,238,0.64)'
const FG50 = 'rgba(246,244,238,0.5)'
const HAIR = 'rgba(246,244,238,0.10)'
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

// ---- the places (src/screens/Showdown.tsx, after this round) -------------------
const BOARD_LEFT = 24
const BOARD_TOP = 306 // unchanged: the stack line above it ends at 296
const BOARD_W = 62
const BOARD_GAP = 8
const BOARD_H = BOARD_W * 1.44
const OWN_W = 148
const OWN_W_DEALER = 168 // no board on this screen, so the hand takes the room it leaves
const OWN_GAP = 24 // was 8 — the board and the hand were touching
const OWN_TOP_BOARD = BOARD_TOP + BOARD_H + OWN_GAP // 419.3
const OWN_TOP_DEALER = 364 // 68 above it to the stack line, 72 below it to the press
const PILL_TOP = 678 // unchanged
const PILL_H = 58
const BAR_Y = 707 // inside the band the press takes
const CHIP_TOP = 96 // information, so it sits at the top and away from the thumb
const CHIP_H = 26
// 54 design px under the press's bottom edge, so a 44 tap box centred on the word
// still starts 25 below the pill: the thumb reaches for the pill and misses it.
const MUCK_Y = 790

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

function hairline(fraction) {
  const out = [`<rect x="24" y="${BAR_Y}" width="342" height="2" rx="1" fill="${PLATE2}"/>`]
  if (fraction > 0)
    out.push(`<rect x="24" y="${BAR_Y}" width="${342 * fraction}" height="2" rx="1" fill="${FG64}"/>`)
  return out
}

/** The press, at any size: the screen draws it at 342 x 58, the check at 48 and 24. */
function openPill(x = 24, y = PILL_TOP, k = 1, label = 'オープン') {
  return [
    `<rect x="${x}" y="${y}" width="${342 * k}" height="${PILL_H * k}" rx="${(PILL_H * k) / 2}" fill="${FACE}"/>`,
    text(x + 171 * k, y + 36 * k, 17 * k, 400, INK, label, 'middle', '0.04em'),
  ]
}

/** マック: one small word under the press, further down than a thumb reaches by mistake. */
function muckLink(x = 24, y = MUCK_Y, k = 1) {
  return [text(x + 171 * k, y, 12 * k, 400, FG64, 'マック', 'middle', '0.08em')]
}

function infoIcon(cx, cy, r = 6.5) {
  return [
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${ACC}" stroke-width="1.2"/>`,
    `<circle cx="${cx}" cy="${cy - r * 0.4}" r="1" fill="${ACC}"/>`,
    `<rect x="${cx - 0.9}" y="${cy - r * 0.12}" width="1.8" height="${r * 0.62}" rx="0.9" fill="${ACC}"/>`,
  ]
}

/** The aggressor's label: 朱, one word, and an i that opens what it means. */
function chip(y = CHIP_TOP, k = 1) {
  const pad = 12 * k
  const ir = 6.5 * k
  const gap = 7 * k
  const size = 12 * k
  const tw = 7 * 12 * 1.06 * k - 0.06 * size
  const w = pad * 2 + ir * 2 + gap + tw
  const x = (W - w) / 2
  const out = [
    `<rect x="${x}" y="${y}" width="${w}" height="${CHIP_H * k}" rx="${(CHIP_H * k) / 2}" fill="rgba(238,90,60,0.10)" stroke="rgba(238,90,60,0.55)" stroke-width="${k}"/>`,
  ]
  out.push(...infoIcon(x + pad + ir, y + (CHIP_H / 2) * k, ir))
  out.push(text(x + pad + ir * 2 + gap, y + 17.5 * k, size, 500, ACC, '最初にオープン', 'start', '0.06em'))
  return out
}

/** What the i opens: the rule in two lines and one, and a way back. */
function dialog() {
  const x = 24
  const top = 292
  const out = [
    `<rect width="${W}" height="${H}" fill="rgba(7,7,8,0.72)"/>`,
    `<rect x="${x}" y="${top}" width="342" height="244" rx="24" fill="${PLATE2}" stroke="${HAIR}"/>`,
    text(48, 340, 15, 500, FACE, '最初にオープン', 'start', '0.04em'),
    text(48, 384, 13, 400, FG64, '誰もオープンしないときは、'),
    text(48, 404, 13, 400, FG64, 'あなたが最初に見せます。'),
    text(48, 432, 11, 400, FG50, 'あなたが開けば、ほかの人も見せる番です。'),
    `<rect x="48" y="460" width="294" height="52" rx="26" fill="none" stroke="rgba(246,244,238,0.22)"/>`,
    text(195, 493, 15, 400, FACE, '閉じる', 'middle', '0.04em'),
  ]
  return out
}

/** Everything the screen already draws — minus the way out, which this screen no longer offers. */
function screen({ dealer, ownOpen = false, mucked = false, bar = null, chipOn = false, pill = false, muck = false, withDialog = false }) {
  const out = [`<rect width="${W}" height="${H}" fill="${BG}"/>`]
  out.push(
    `<defs><linearGradient id="edge" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${ACC}" stop-opacity="0"/><stop offset="0.22" stop-color="${ACC}" stop-opacity="0.3"/><stop offset="0.78" stop-color="${ACC}" stop-opacity="0.3"/><stop offset="1" stop-color="${ACC}" stop-opacity="0"/></linearGradient></defs>`,
  )
  out.push(`<rect y="0" width="${W}" height="2" fill="url(#edge)"/>`)
  out.push(text(24, 39, 13, 400, MUTED, '7QF2', 'start', '0.06em'))
  out.push(text(195, 39, 13, 400, MUTED, '5/10 ・ アンティ 5', 'middle'))
  out.push(text(366, 39, 13, 400, MUTED, '3番', 'end'))
  if (chipOn) out.push(...chip())
  if (!dealer) BOARD.forEach((c, i) => out.push(card(BOARD_LEFT + i * (BOARD_W + BOARD_GAP), BOARD_TOP, BOARD_W, c[0], c[1])))
  const top = dealer ? OWN_TOP_DEALER : OWN_TOP_BOARD
  const w = dealer ? OWN_W_DEALER : OWN_W
  const step = w - 33
  const left = (W - (w + step)) / 2
  if (mucked) out.push(text(W / 2, top + w * 0.72, 13, 400, FG50, 'マック', 'middle', '0.18em'))
  else if (ownOpen)
    out.push(card(left + step, top, w, MINE[1][0], MINE[1][1]) + card(left, top, w, MINE[0][0], MINE[0][1]))
  else out.push(cardBack(left + step, top, w) + cardBack(left, top, w))
  if (pill) out.push(...openPill())
  if (muck) out.push(...muckLink())
  if (bar !== null) out.push(...hairline(bar))
  if (withDialog) out.push(...dialog())
  return out
}

/** The result, drawn once per pattern: this is what fills the band over the board. */
function resultScreen({ dealer }) {
  const out = screen({ dealer, ownOpen: true, pill: false })
  out.push(text(195, 132, 17, 400, FG64, 'ツーペア', 'middle', '0.04em'))
  out.push(text(195, 256, 76, 400, ACC, '+1,240', 'middle', '-0.02em'))
  out.push(text(195, 293, 13, 400, MUTED, 'スタック 3,240', 'middle'))
  out.push(text(195, 648, 11, 400, FG50, 'あなたが次のハンドを配ります', 'middle', '0.06em'))
  out.push(...openPill(24, PILL_TOP, 1, '次のハンドを配る'))
  out.push(text(195, 822, 13, 400, FG50, '退出する', 'middle', '0.04em'))
  return out
}

const STATES = (dealer) => ({
  'a-wait': {
    title: 'A 待機（アクション終了から 1 秒）',
    note: '押すものは無い。2px の線だけが 1000ms で伸びる。',
    body: screen({ dealer, bar: 0.6 }),
  },
  'b-open': {
    title: 'B オープン待ち',
    note: '押すものは 1 つ。ほかに何も足さない。',
    body: screen({ dealer, pill: true }),
  },
  'c-chip': {
    title: 'C アグレッサー',
    note: '上に 1 語と i。誰かが開いたら消える。',
    body: screen({ dealer, chipOn: true, pill: true }),
  },
  'd-dialog': {
    title: 'D i を押した（説明）',
    note: '160ms で出る。閉じると C に戻る。',
    body: screen({ dealer, chipOn: true, pill: true, withDialog: true }),
  },
  'e-opened': {
    title: 'E オープンした後（オールインの自動も同じ）',
    note: '自分の 2 枚が表。押すものは消える。',
    body: screen({ dealer, ownOpen: true }),
  },
  'f-beaten': {
    title: 'F 負けている（マックあり）',
    note: 'オープンの下 54px に小さく 1 語。勝っているときは出ない。',
    body: screen({ dealer, pill: true, muck: true }),
  },
  'g-mucked': {
    title: 'G マックした後',
    note: '手の場所に「マック」だけが残る。',
    body: screen({ dealer, mucked: true }),
  },
  'h-all-open': {
    title: 'H 全員そろった（3 秒）',
    note: '3000ms 待つ。線がその 3000ms で減る。',
    body: screen({ dealer, ownOpen: true, bar: 0.4 }),
  },
  result: {
    title: '結果（この画面は変えない）',
    note: '帯が埋まる。押すものは次のハンド、退出するは戻る。',
    body: resultScreen({ dealer }),
  },
})

const defs = () => `<defs>${[...FILT.values()].join('')}</defs>`
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img">\n${defs()}\n${body.join('\n')}\n</svg>\n`

// ---- the parts and the two sizes nobody reads at ------------------------------
function parts() {
  const out = [`<rect width="390" height="600" fill="${BG}"/>`]
  out.push(text(24, 44, 13, 500, MUTED, '部品と縮小確認'))
  out.push(...openPill(24, 72, 1))
  out.push(text(24, 152, 10, 400, FG50, 'オープン 342 × 58（実寸）'))
  out.push(...muckLink(24, 184, 1))
  out.push(text(24, 206, 10, 400, FG50, 'マック 12px / 0.08em（実寸・タップ 44・ボタンから 54）'))
  out.push(...chip(232, 1))
  out.push(text(24, 282, 10, 400, FG50, '最初にオープン 133 × 26（実寸・タップ 44）'))
  const row = (label, sub, top, k) => {
    out.push(text(24, top - 34, 11, 500, MUTED, label))
    out.push(text(24, top - 18, 10, 400, FG50, sub))
    out.push(...openPill(24, top, k))
    out.push(...muckLink(24, top + PILL_H * k + 16, k))
    out.push(...chip(top + PILL_H * k + 34, k))
  }
  row('高さ 48px — 文字はまだ読める', 'オープン 48 / マック 10 / 最初にオープン 22', 348, 48 / 58)
  row('高さ 24px — 文字はつぶれる', '塗りの丸・線の 1 語・朱の丸と i だけが残る', 500, 24 / 58)
  return out
}

for (const dealer of [false, true]) {
  const tag = dealer ? 'dealer' : 'nodealer'
  for (const [name, s] of Object.entries(STATES(dealer))) {
    writeFileSync(new URL(`./v3-${tag}-${name}.svg`, import.meta.url), svg(W, H, s.body))
  }
}
writeFileSync(new URL('./v3-parts.svg', import.meta.url), svg(390, 600, parts()))

// ---- the sheets: one per pattern ----------------------------------------------
for (const dealer of [false, true]) {
  const tag = dealer ? 'dealer' : 'nodealer'
  const states = STATES(dealer)
  const names = Object.keys(states)
  const COLS = 3
  const GAP = 48
  const CAP = 72
  const SW = COLS * W + (COLS + 1) * GAP
  const rows = Math.ceil(names.length / COLS)
  const SH = 130 + rows * (H + CAP) + GAP * (rows - 1) + 40
  const out = [`<rect width="${SW}" height="${SH}" fill="${BG}"/>`]
  out.push(text(GAP, 52, 22, 500, FACE, dealer ? 'ショーダウンのオープン演出 — ディーラーあり' : 'ショーダウンのオープン演出 — ディーラーなし', 'start', '0.02em'))
  out.push(
    text(
      GAP,
      80,
      13,
      400,
      FG64,
      dealer
        ? '390 × 844。ボードはディーラーの画面にあるので、ここには描かない。そのぶん手を 168 に大きくし、364 に置く（上 68 / 下 72）。'
        : '390 × 844。ボード 306 / 手 419（間 24）/ 押す 678 / マック 772。退出するは演出中は出さない。',
      'start',
    ),
  )
  names.forEach((name, k) => {
    const s = states[name]
    const x = GAP + (k % COLS) * (W + GAP)
    const y = 120 + Math.floor(k / COLS) * (H + CAP + GAP)
    out.push(`<g transform="translate(${x} ${y})"><rect width="${W}" height="${H}" fill="${BG}" stroke="${HAIR}"/>${s.body.join('')}</g>`)
    out.push(text(x, y + H + 26, 14, 500, FACE, s.title, 'start'))
    out.push(text(x, y + H + 46, 11, 400, MUTED, s.note, 'start'))
  })
  writeFileSync(new URL(`./v3-sheet-${tag}.svg`, import.meta.url), svg(SW, SH, out))
}

console.log('wrote v3 states + parts + 2 sheets')
