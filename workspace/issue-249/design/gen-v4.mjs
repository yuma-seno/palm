// #249 v4 — the seat chooser and the waiting rooms.
//
// The table is a racetrack (a capsule: straight long sides, round ends) with the
// dealer's place left empty in the middle of the top edge. Ten seats sit on the
// rail OUTSIDE the rim, laid out by arc length over eleven equal slots, one slot
// being the dealer's; numbering runs 1..10 clockwise from it, so seat 1 is the
// first seat to the right of the empty place.
//
// Composition: the state's group (invite / table / status) is centred between the
// meta line and the action zone by two equal spacers. Fixed gaps inside the group
// are 40 (invite -> table) and 24 (table -> status). Sizes vary by state (the QR
// is 120 alone, 96 when the table is filling, absent on the chooser) and the
// spacers absorb the difference, so the balance holds at any screen height.
import QRCode from '/home/runner/work/palm/palm/node_modules/qrcode/lib/index.js'
import { writeFileSync } from 'node:fs'

const W = 390
const H = 844
const BG = '#070708'
const FG = '#f6f4ee'
const MUTED = '#9a999e'
const ACC = '#ee5a3c'
const INK = '#161618'
const fg = (a) => `rgba(246,244,238,${a})`
const acc = (a) => `rgba(238,90,60,${a})`
const FONT = "'Noto Sans CJK JP','Noto Sans JP',sans-serif"
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')

const text = (x, y, s, { size = 13, fill = MUTED, weight = 400, anchor = 'middle', track = 0 } = {}) =>
  `<text x="${x}" y="${y}" font-family="${FONT}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}"${track ? ` letter-spacing="${track}"` : ''}>${esc(s)}</text>`

const qr = QRCode.create('https://palm-poker.example/r/7QF2', { errorCorrectionLevel: 'M' })
const QN = qr.modules.size
const QDATA = qr.modules.data
const qrInk = (x, y, px) => {
  const m = px / QN
  let d = ''
  for (let r = 0; r < QN; r++) {
    let c = 0
    while (c < QN) {
      if (QDATA[r * QN + c]) {
        let e = c
        while (e < QN && QDATA[r * QN + e]) e++
        const run = (e - c) * m
        d += `M${(x + c * m).toFixed(2)} ${(y + r * m).toFixed(2)}h${run.toFixed(2)}v${m.toFixed(2)}h${(-run).toFixed(2)}z`
        c = e
      } else c++
    }
  }
  return `<path d="${d}" fill="${INK}"/>`
}

// --- the table --------------------------------------------------------------
const CAP = { w: 260, h: 184 }
const RAIL = 28 // the rim to a seat's centre
const SEAT_R = 22
const RING = { w: CAP.w + RAIL * 2, h: CAP.h + RAIL * 2 }
const BLOCK = { w: RING.w + SEAT_R * 2, h: RING.h + SEAT_R * 2 } // what the layout centres
const SLOTS = 11 // ten seats and the dealer's place

const ringPoint = (k, cy) => {
  const r = RING.h / 2
  const L = RING.w - RING.h
  const P = 2 * L + 2 * Math.PI * r
  const cx = W / 2
  let d = ((((k % SLOTS) + SLOTS) % SLOTS) / SLOTS) * P
  const s1 = L / 2
  const s2 = Math.PI * r
  if (d < s1) return { x: cx + d, y: cy - r }
  d -= s1
  if (d < s2) {
    const a = -Math.PI / 2 + d / r
    return { x: cx + L / 2 + r * Math.cos(a), y: cy + r * Math.sin(a) }
  }
  d -= s2
  if (d < L) return { x: cx + L / 2 - d, y: cy + r }
  d -= L
  if (d < s2) {
    const a = Math.PI / 2 + d / r
    return { x: cx - L / 2 + r * Math.cos(a), y: cy + r * Math.sin(a) }
  }
  d -= s2
  return { x: cx - L / 2 + d, y: cy - r }
}

const chip = (cx, cy, kind, label) => {
  if (kind === 'chosen')
    return [
      `<circle cx="${cx}" cy="${cy}" r="28" fill="none" stroke="${acc(0.16)}"/>`,
      `<circle cx="${cx}" cy="${cy}" r="${SEAT_R}" fill="${BG}" stroke="${ACC}" stroke-width="2"/>`,
      text(cx, cy + 7, label, { size: 20, fill: ACC, weight: 500 }),
    ].join('\n    ')
  if (kind === 'taken')
    return [
      `<circle cx="${cx}" cy="${cy}" r="${SEAT_R}" fill="#17171a" stroke="${fg(0.26)}"/>`,
      text(cx, cy + 7, label, { size: 20, fill: FG, weight: 400 }),
    ].join('\n    ')
  if (kind === 'mine')
    return [
      `<circle cx="${cx}" cy="${cy}" r="${SEAT_R}" fill="${FG}"/>`,
      text(cx, cy + 6, label, { size: 18, fill: INK, weight: 700 }),
    ].join('\n    ')
  return [
    `<circle cx="${cx}" cy="${cy}" r="${SEAT_R}" fill="none" stroke="${fg(0.12)}"/>`,
    text(cx, cy + 7, label, { size: 20, fill: fg(0.45), weight: 300 }),
  ].join('\n    ')
}

const table = (cy, state = {}) => {
  const parts = [
    `<rect x="${W / 2 - CAP.w / 2}" y="${cy - CAP.h / 2}" width="${CAP.w}" height="${CAP.h}" rx="${CAP.h / 2}" fill="none" stroke="${fg(0.13)}"/>`,
  ]
  for (let i = 1; i <= 10; i++) {
    const p = ringPoint(i, cy)
    parts.push(chip(p.x, p.y, state[i] ?? 'empty', String(i)))
  }
  return parts.join('\n  ')
}

// --- the invite -------------------------------------------------------------
const INVITE = { one: 120, many: 96 }
const inviteH = (plate) => plate + 40 + Math.round(plate * 0.22)
const invite = (top, plate) => {
  const band = Math.round(plate * 0.094)
  const ink = plate - band * 2
  const px = (W - plate) / 2
  return [
    `<rect x="${px}" y="${top}" width="${plate}" height="${plate}" rx="${Math.round(plate * 0.14)}" fill="${FG}"/>`,
    qrInk(px + band, top + band, ink),
    text(W / 2 + (plate / 56) * 0.9, top + plate + 40, '7QF2', {
      size: Math.round(plate * 0.22),
      fill: FG,
      weight: 500,
      track: '0.22em',
    }),
  ].join('\n  ')
}

// --- the frame --------------------------------------------------------------
const M = 24
const HEAD = 40
const PILL = { top: 706, h: 58 }
const EXIT_TOP = H - 16 - 44
const GAP_GROUP = 40
const GAP_STATUS = 24
const STATUS = 20

const header = (left = '', right = '') =>
  [
    left ? text(M, HEAD, left, { anchor: 'start', size: 15, fill: fg(0.78), weight: 500, track: '0.04em' }) : '',
    right ? text(W - M, HEAD, right, { anchor: 'end', size: 13, fill: MUTED }) : '',
  ]
    .filter(Boolean)
    .join('\n  ')

const exit = (two, baseline = 812) =>
  two
    ? [
        text(M, baseline, '退出する', { anchor: 'start', size: 13, fill: fg(0.5) }),
        text(W - M, baseline, 'お開きにする', { anchor: 'end', size: 13, fill: fg(0.5) }),
      ].join('\n  ')
    : text(W / 2, baseline, '退出する', { size: 13, fill: fg(0.5) })

const pill = (label, top) =>
  [
    `<rect x="${M}" y="${top}" width="${W - M * 2}" height="${PILL.h}" rx="${PILL.h / 2}" fill="${FG}"/>`,
    text(W / 2, top + 35, label, { size: 17, fill: INK, track: '0.02em' }),
  ].join('\n  ')

const svg = (body, h = H) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${h}" role="img">\n  <rect width="${W}" height="${h}" fill="${BG}"/>\n  ${body}\n</svg>\n`

const centreTop = (top, bottom, heights, gaps) => {
  const g = heights.reduce((a, b) => a + b, 0) + gaps.reduce((a, b) => a + b, 0)
  return top + (bottom - top - g) / 2
}

// --- 04a: choosing a seat ---------------------------------------------------
const TITLE_Y = 100
const selectTop = TITLE_Y + 28
const selectCy = (selectTop + PILL.top) / 2
const selectBody = [
  header('7QF2', '2/5 ・ アンティ 5'),
  text(M, TITLE_Y, '席を選ぶ', { anchor: 'start', size: 28, fill: FG, weight: 300, track: '0.04em' }),
  table(selectCy, { 2: 'taken', 3: 'chosen', 9: 'taken' }),
  pill('3番に座る', PILL.top),
  exit(false),
].join('\n  ')
const select = svg(selectBody)

// --- 04f: one seat, waiting -------------------------------------------------
const oneTop = centreTop(HEAD + 24, EXIT_TOP, [inviteH(INVITE.one), BLOCK.h, STATUS], [GAP_GROUP, GAP_STATUS])
const oneTableCy = oneTop + inviteH(INVITE.one) + GAP_GROUP + BLOCK.h / 2
const waitOne = svg(
  [
    header('', '2/5 ・ アンティ 5'),
    invite(oneTop, INVITE.one),
    table(oneTableCy, { 4: 'mine' }),
    text(W / 2, oneTop + inviteH(INVITE.one) + GAP_GROUP + BLOCK.h + GAP_STATUS + 15, 'あと 1 人で始められます', {
      size: 15,
      fill: fg(0.64),
    }),
    exit(false),
  ].join('\n  '),
)

// --- 04: the table filling up -------------------------------------------------
const manyTop = centreTop(HEAD + 24, PILL.top, [inviteH(INVITE.many), BLOCK.h], [GAP_GROUP])
const manyTableCy = manyTop + inviteH(INVITE.many) + GAP_GROUP + BLOCK.h / 2
const wait = svg(
  [
    header('', '2/5 ・ アンティ 5'),
    invite(manyTop, INVITE.many),
    table(manyTableCy, { 3: 'mine', 7: 'taken', 9: 'taken' }),
    pill('配る', PILL.top),
    exit(true),
  ].join('\n  '),
)

// --- the seat, four states ---------------------------------------------------
const states = svg(
  [
    text(24, 44, '席の四つの状態', { anchor: 'start', size: 15, fill: fg(0.64) }),
    ...[
      ['empty', '7', '空席', '20px / 300'],
      ['taken', '9', '着席済み', '20px / 400'],
      ['chosen', '3', '選択中', '20px / 500・朱'],
      ['mine', '4', '自分', '18px / 700・紙'],
    ].flatMap(([kind, n, name, spec], i) => {
      const cx = 78 + i * 78
      return [chip(cx, 120, kind, n), text(cx, 182, name, { size: 12, fill: MUTED }), text(cx, 200, spec, { size: 10, fill: fg(0.4) })]
    }),
    text(24, 254, '席は 44。数字は 20px。選択中だけが朱で、リングは 2px。', { anchor: 'start', size: 12, fill: fg(0.5) }),
    text(24, 278, '11 の等分から 1 つをディーラーに空け、1 番から時計回り。', { anchor: 'start', size: 12, fill: fg(0.5) }),
    text(24, 302, '席は枠の外。枠とのあいだは 24。', { anchor: 'start', size: 12, fill: fg(0.5) }),
  ].join('\n  '),
  330,
)

// --- the composition sheet ---------------------------------------------------
const SW = 780
const SH = 1120
const FX = 24
const FY = 240
const AX = 452
const band = (y, label, sub) =>
  [
    `<line x1="${AX - 16}" y1="${y}" x2="${AX + 6}" y2="${y}" stroke="${fg(0.28)}"/>`,
    text(AX + 14, y + 4, label, { anchor: 'start', size: 12, fill: fg(0.78) }),
    sub ? text(AX + 14, y + 22, sub, { anchor: 'start', size: 10, fill: fg(0.4) }) : '',
  ]
    .filter(Boolean)
    .join('\n  ')

const bracket = (y1, y2, label, note) => {
  const mid = (y1 + y2) / 2
  return [
    `<path d="M${AX - 8} ${y1}v${y2 - y1}" stroke="${acc(0.5)}"/>`,
    `<path d="M${AX - 14} ${y1}h12M${AX - 14} ${y2}h12" stroke="${acc(0.5)}"/>`,
    text(AX + 14, mid - 2, label, { anchor: 'start', size: 12, fill: ACC }),
    text(AX + 14, mid + 16, note, { anchor: 'start', size: 10, fill: fg(0.45) }),
  ].join('\n  ')
}

const spec = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SW} ${SH}">\n  <rect width="${SW}" height="${SH}" fill="${BG}"/>\n  ${[
  text(FX, 56, '余白のルール', { anchor: 'start', size: 17, fill: fg(0.78) }),
  text(FX, 82, '要素の外は等分、中は 40 と 24。', { anchor: 'start', size: 12, fill: fg(0.45) }),
  text(FX, 122, 'A と B は同じ高さ。画面の高さが変わっても、上下は同じだけ空く（縦の flex に等分の余白を 2 つ）。', { anchor: 'start', size: 11, fill: fg(0.55) }),
  text(FX, 142, '中身が増えると、A と B が同じだけ縮む。QR 120 → 96 → なし は、そのための伸縮。', { anchor: 'start', size: 11, fill: fg(0.55) }),
  text(FX, 162, '中身の間は 40（QR → 卓）、24（卓 → 状態）。外周は 24、上は 40。', { anchor: 'start', size: 11, fill: fg(0.55) }),
  text(FX, 182, '状態が変わるときは、位置と大きさを 240ms で動かす（ease-out）。', { anchor: 'start', size: 11, fill: fg(0.55) }),
  `<g transform="translate(${FX} ${FY})">${selectBody}</g>`,
  band(FY + HEAD, 'メタ 13', 'コード / ブラインド'),
  band(FY + TITLE_Y, 'タイトル 28 / 300', '左 24 から'),
  bracket(FY + selectTop, FY + selectCy - BLOCK.h / 2, 'A', `${Math.round(selectCy - BLOCK.h / 2 - selectTop)}`),
  band(FY + selectCy - BLOCK.h / 2, '卓 260 × 184', '席 44 / 数字 20 / 枠の外 28'),
  bracket(FY + selectCy + BLOCK.h / 2, FY + PILL.top, 'B', `${Math.round(PILL.top - selectCy - BLOCK.h / 2)}`),
  band(FY + PILL.top, '主ボタン 58', ''),
  band(FY + 812, '退出 13', ''),
].join('\n  ')
}\n</svg>\n`

const out = process.argv[2]
writeFileSync(`${out}/seat-select.svg`, select)
writeFileSync(`${out}/seat-wait-one.svg`, waitOne)
writeFileSync(`${out}/seat-wait.svg`, wait)
writeFileSync(`${out}/seat-states.svg`, states)
writeFileSync(`${out}/composition.svg`, spec)
console.log({ selectCy, oneTop, oneTableCy, manyTop, manyTableCy, BLOCK })
