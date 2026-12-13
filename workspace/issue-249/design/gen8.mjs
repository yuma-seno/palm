// v3 (#249): a poker-table shape with a dealer gap, and a composition rule that
// centres the state's group between the header and the action.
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

const text = (
  x,
  y,
  s,
  { size = 13, fill = MUTED, weight = 400, anchor = 'middle', track = 0 } = {},
) =>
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

// --- the table: a capsule, with the dealer's place left empty at the top -----
const CAP = { w: 342, h: 252 }
const RIM = 23 // seats sit inside the rim
const SEAT_R = 22
const RING = { w: CAP.w - RIM * 2, h: CAP.h - RIM * 2 }
const SLOTS = 11 // ten seats and the dealer

const ringPoint = (k, cy) => {
  const r = RING.h / 2
  const L = RING.w - RING.h
  const P = 2 * L + 2 * Math.PI * r
  const cx = W / 2
  const cyc = cy
  let d = ((((k % SLOTS) + SLOTS) % SLOTS) / SLOTS) * P
  const s1 = L / 2
  const s2 = Math.PI * r
  if (d < s1) return { x: cx + d, y: cyc - r }
  d -= s1
  if (d < s2) {
    const a = -Math.PI / 2 + d / r
    return { x: cx + L / 2 + r * Math.cos(a), y: cyc + r * Math.sin(a) }
  }
  d -= s2
  if (d < L) return { x: cx + L / 2 - d, y: cyc + r }
  d -= L
  if (d < s2) {
    const a = Math.PI / 2 + d / r
    return { x: cx - L / 2 + r * Math.cos(a), y: cyc + r * Math.sin(a) }
  }
  d -= s2
  return { x: cx - L / 2 + d, y: cyc - r }
}

const seat = (k, kind, label, cy) => {
  const p = ringPoint(k, cy)
  const x = p.x.toFixed(2)
  const y = p.y.toFixed(2)
  if (kind === 'chosen')
    return [
      `<circle cx="${x}" cy="${y}" r="28" fill="none" stroke="${acc(0.16)}"/>`,
      `<circle cx="${x}" cy="${y}" r="${SEAT_R}" fill="${BG}" stroke="${ACC}" stroke-width="2"/>`,
      text(p.x, p.y + 7, label, { size: 20, fill: ACC, weight: 500 }),
    ].join('\n    ')
  if (kind === 'taken')
    return [
      `<circle cx="${x}" cy="${y}" r="${SEAT_R}" fill="#17171a" stroke="${fg(0.26)}"/>`,
      text(p.x, p.y + 7, label, { size: 20, fill: FG, weight: 400 }),
    ].join('\n    ')
  if (kind === 'mine')
    return [
      `<circle cx="${x}" cy="${y}" r="${SEAT_R}" fill="${FG}"/>`,
      text(p.x, p.y + 6, label, { size: 18, fill: INK, weight: 700 }),
    ].join('\n    ')
  return [
    `<circle cx="${x}" cy="${y}" r="${SEAT_R}" fill="none" stroke="${fg(0.12)}"/>`,
    text(p.x, p.y + 7, label, { size: 20, fill: fg(0.45), weight: 300 }),
  ].join('\n    ')
}

const seats = (state, cy) =>
  Array.from({ length: 10 }, (_, i) => seat(i + 1, state[i + 1] ?? 'empty', String(i + 1), cy)).join(
    '\n    ',
  )

const table = (cy, line = true) =>
  [
    line
      ? `<rect x="${W / 2 - CAP.w / 2}" y="${cy - CAP.h / 2}" width="${CAP.w}" height="${CAP.h}" rx="${CAP.h / 2}" fill="none" stroke="${fg(0.13)}"/>`
      : '',
    seats({}, cy),
  ]
    .filter(Boolean)
    .join('\n  ')

// the ring, seated — the same table with chips on it
const tableWith = (cy, state, line = true) =>
  [
    line
      ? `<rect x="${W / 2 - CAP.w / 2}" y="${cy - CAP.h / 2}" width="${CAP.w}" height="${CAP.h}" rx="${CAP.h / 2}" fill="none" stroke="${fg(0.13)}"/>`
      : '',
    seats(state, cy),
  ]
    .filter(Boolean)
    .join('\n  ')

// --- the felt: the room's code, and the inner rail ---------------------------
const felt = (cy) =>
  [
    `<rect x="${W / 2 - (CAP.w - 28) / 2}" y="${cy - (CAP.h - 28) / 2}" width="${CAP.w - 28}" height="${CAP.h - 28}" rx="${(CAP.h - 28) / 2}" fill="none" stroke="${fg(0.045)}"/>`,
    text(W / 2, cy + 9, '7QF2', { size: 26, fill: fg(0.22), weight: 400, track: '0.26em' }),
  ].join('\n  ')

// --- the invite -------------------------------------------------------------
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

// --- the frame: header, the group centred between header and action ----------
const M = 24
const HEAD = 40
const EXIT_TOP = H - 16 - 44
const PILL = { top: 706, h: 58 }
const GAP_GROUP = 40
const GAP_STATUS = 24

const header = ({ left = '', right = '' }) =>
  [
    left ? text(M, HEAD, left, { anchor: 'start', size: 15, fill: fg(0.78), weight: 500, track: '0.1em' }) : '',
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

const pill = (label, top) => [
  `<rect x="${M}" y="${top}" width="${W - M * 2}" height="${PILL.h}" rx="${PILL.h / 2}" fill="${FG}"/>`,
  text(W / 2, top + 35, label, { size: 17, fill: INK, track: '0.02em' }),
].join('\n  ')

const svg = (body, h = H) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${h}" role="img">\n  <rect width="${W}" height="${h}" fill="${BG}"/>\n  ${body}\n</svg>\n`

// --- 04a: choosing a seat ---------------------------------------------------
const selectTop = HEAD + 12
const selectCyFinal = (selectTop + PILL.top) / 2 // the table block is centred

const select = svg(
  [
    header({ left: '席を選ぶ', right: '2/5 ・ アンティ 5' }),
    tableWith(selectCyFinal, { 2: 'taken', 3: 'chosen', 9: 'taken' }),
    felt(selectCyFinal),
    pill('3番に座る', PILL.top),
    exit(false),
  ].join('\n  '),
)

// --- 04f: one seat, waiting -------------------------------------------------
const INVITE = { one: 120, many: 96 }
const inviteBlock = (plate) => plate + 40 + Math.round(plate * 0.22) // plate + gap + code line
const TABLE_BLOCK = CAP.h

const groupTop = (freeTop, freeBottom, parts) => {
  const g = parts.reduce((a, b) => a + b, 0)
  return freeTop + (freeBottom - freeTop - g) / 2
}

const waitOneParts = [inviteBlock(INVITE.one), GAP_GROUP, TABLE_BLOCK, GAP_STATUS, 20]
const waitOneTop = groupTop(HEAD + 20, EXIT_TOP - 20, waitOneParts)
const waitOneCy = waitOneTop + inviteBlock(INVITE.one) + GAP_GROUP + TABLE_BLOCK / 2

const waitOne = svg(
  [
    header({ right: '2/5 ・ アンティ 5' }),
    invite(waitOneTop, INVITE.one),
    tableWith(waitOneCy, { 4: 'mine' }),
    text(W / 2, waitOneTop + waitOneParts[0] + GAP_GROUP + TABLE_BLOCK + GAP_STATUS + 15, 'あと 1 人で始められます', { size: 15, fill: fg(0.64) }),
    exit(false),
  ].join('\n  '),
)

// --- 04: three seats, waiting ------------------------------------------------
const waitParts = [inviteBlock(INVITE.many), GAP_GROUP, TABLE_BLOCK]
const waitTop = groupTop(HEAD + 20, PILL.top, waitParts)
const waitCy = waitTop + inviteBlock(INVITE.many) + GAP_GROUP + TABLE_BLOCK / 2

const wait = svg(
  [
    header({ right: '2/5 ・ アンティ 5' }),
    invite(waitTop, INVITE.many),
    tableWith(waitCy, { 3: 'mine', 7: 'taken', 9: 'taken' }),
    pill('配る', PILL.top),
    exit(true),
  ].join('\n  '),
)

// --- the seat, four states ---------------------------------------------------
const chip = (cx, cy, kind, label) => {
  if (kind === 'chosen')
    return [
      `<circle cx="${cx}" cy="${cy}" r="28" fill="none" stroke="${acc(0.16)}"/>`,
      `<circle cx="${cx}" cy="${cy}" r="22" fill="${BG}" stroke="${ACC}" stroke-width="2"/>`,
      text(cx, cy + 7, label, { size: 20, fill: ACC, weight: 500 }),
    ].join('\n    ')
  if (kind === 'taken')
    return [
      `<circle cx="${cx}" cy="${cy}" r="22" fill="#17171a" stroke="${fg(0.26)}"/>`,
      text(cx, cy + 7, label, { size: 20, fill: FG, weight: 400 }),
    ].join('\n    ')
  if (kind === 'mine')
    return [
      `<circle cx="${cx}" cy="${cy}" r="22" fill="${FG}"/>`,
      text(cx, cy + 6, label, { size: 18, fill: INK, weight: 700 }),
    ].join('\n    ')
  return [
    `<circle cx="${cx}" cy="${cy}" r="22" fill="none" stroke="${fg(0.12)}"/>`,
    text(cx, cy + 7, label, { size: 20, fill: fg(0.45), weight: 300 }),
  ].join('\n    ')
}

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
      return [
        chip(cx, 120, kind, n),
        text(cx, 182, name, { size: 12, fill: MUTED }),
        text(cx, 200, spec, { size: 10, fill: fg(0.4) }),
      ]
    }),
    text(24, 254, '席は 44。数字は 20px。選択中だけが朱で、リングは 2px。', {
      anchor: 'start',
      size: 12,
      fill: fg(0.5),
    }),
    text(24, 278, '席は 11 の等分から 1 つをディーラーに空け、1 番から時計回り。', {
      anchor: 'start',
      size: 12,
      fill: fg(0.5),
    }),
  ].join('\n  '),
  320,
)

const out = process.argv[2]
writeFileSync(`${out}/seat-select.svg`, select)
writeFileSync(`${out}/seat-wait-one.svg`, waitOne)
writeFileSync(`${out}/seat-wait.svg`, wait)
writeFileSync(`${out}/seat-states.svg`, states)
console.log('ok', {
  selectCy: selectCyFinal,
  waitOneTop,
  waitOneCy,
  waitTop,
  waitCy,
})
