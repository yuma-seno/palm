// Screen mocks for issue #249 (seat select / seat wait), 390x844 design frame.
// The SVG is the deliverable; the PNG is rendered from it with sharp.
import QRCode from '/home/runner/work/palm/palm/node_modules/qrcode/lib/index.js'
import { writeFileSync } from 'node:fs'

const W = 390
const H = 844
const BG = '#070708'
const FELT = '#121214'
const FG = '#f6f4ee'
const MUTED = '#9a999e'
const ACC = '#ee5a3c'
const INK = '#161618'
const TAKEN = '#2a2a2e'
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

// --- the room's QR, drawn from a real encode so the mock scans like the app ---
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

// --- the table -------------------------------------------------------------
// The seat ring is the app's own (src/table/seats.ts) and does not move. The
// felt is an ellipse inset 26 from it, so every chip sits on the rail, plus one
// hairline 16 inside it: a rail band. The surface is 面 (--bg-800) rather than
// the ground, because an outline on the ground is the oval nobody could see.
const RING = { cx: 195, cy: 412, rx: 148, ry: 105 }
const seatPoint = (i, n) => {
  const turn = -((i - 2) / n) * Math.PI * 2
  return { x: RING.cx + RING.rx * Math.sin(turn), y: RING.cy + RING.ry * Math.cos(turn) }
}

const FELT_R = { rx: 122, ry: 79 }
const table = ({ line = true } = {}) =>
  [
    `<ellipse cx="${RING.cx}" cy="${RING.cy}" rx="${FELT_R.rx}" ry="${FELT_R.ry}" fill="${FELT}"/>`,
    `<ellipse cx="${RING.cx}" cy="${RING.cy}" rx="${FELT_R.rx}" ry="${FELT_R.ry}" fill="none" stroke="${fg(0.14)}"/>`,
    ...(line ? [`<ellipse cx="${RING.cx}" cy="${RING.cy}" rx="96" ry="56" fill="none" stroke="${fg(0.06)}"/>`] : []),
  ].join('\n  ')

// --- a seat ----------------------------------------------------------------
const CHIP = 56
const seat = (i, n, kind, label) => {
  const p = seatPoint(i, n)
  const x = p.x.toFixed(2)
  const y = p.y.toFixed(2)
  if (kind === 'chosen') {
    return [
      `<circle cx="${x}" cy="${y}" r="${CHIP / 2 + 6}" fill="none" stroke="${acc(0.18)}"/>`,
      `<circle cx="${x}" cy="${y}" r="${CHIP / 2}" fill="${BG}" stroke="${ACC}" stroke-width="2.5"/>`,
      text(p.x, p.y + 7, label, { size: 20, fill: ACC, weight: 700 }),
    ].join('\n    ')
  }
  if (kind === 'taken')
    return [
      `<circle cx="${x}" cy="${y}" r="${CHIP / 2}" fill="${TAKEN}"/>`,
      text(p.x, p.y + 6, label, { size: 18, fill: FG, weight: 600 }),
    ].join('\n    ')
  if (kind === 'mine')
    return [
      `<circle cx="${x}" cy="${y}" r="${CHIP / 2}" fill="${FG}"/>`,
      text(p.x, p.y + 6, label, { size: 18, fill: INK, weight: 700 }),
    ].join('\n    ')
  return [
    `<circle cx="${x}" cy="${y}" r="${CHIP / 2}" fill="${BG}" stroke="${fg(0.22)}" stroke-width="1.5"/>`,
    text(p.x, p.y + 6, label, { size: 18, fill: fg(0.62), weight: 500 }),
  ].join('\n    ')
}

const seats = (state) =>
  Array.from({ length: 10 }, (_, i) => seat(i, 10, state[i] ?? 'empty', String(i + 1))).join(
    '\n    ',
  )

// --- the invite: the QR on the felt, where the table can show it ------------
const invite = (ink = 96, band = 12) => {
  const plate = ink + band * 2
  const px = RING.cx - plate / 2
  const py = RING.cy - plate / 2
  return [
    `<rect x="${px}" y="${py}" width="${plate}" height="${plate}" rx="16" fill="${FG}"/>`,
    qrInk(px + band, py + band, ink),
  ].join('\n  ')
}

const header = ({ left = '', right = '' }) =>
  [
    left ? text(24, 40, left, { anchor: 'start', size: 15, fill: fg(0.78), weight: 500, track: '0.1em' }) : '',
    right ? text(W - 24, 40, right, { anchor: 'end', size: 13, fill: MUTED }) : '',
  ]
    .filter(Boolean)
    .join('\n  ')

const exits = ({ two }) =>
  two
    ? [
        text(24, 806, '退出する', { anchor: 'start', size: 13, fill: fg(0.5) }),
        text(W - 24, 806, 'お開きにする', { anchor: 'end', size: 13, fill: fg(0.5) }),
      ].join('\n  ')
    : text(W / 2, 806, '退出する', { size: 13, fill: fg(0.5) })

const svg = (body, h = H) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${h}" role="img">\n  <rect width="${W}" height="${h}" fill="${BG}"/>\n  ${body}\n</svg>\n`

// --- 04a: choosing a seat ---------------------------------------------------
const select = svg(
  [
    header({ left: '7QF2', right: '2/5 ・ アンティ 5' }),
    text(W / 2, 96, '席を選ぶ', { size: 17, fill: fg(0.64), track: '0.06em' }),
    table(),
    seats({ 1: 'taken', 2: 'chosen', 8: 'taken' }),
    `<rect x="24" y="672" width="342" height="58" rx="29" fill="${FG}"/>`,
    text(W / 2, 672 + 29 + 6, '3番に座る', { size: 17, fill: INK, weight: 400, track: '0.02em' }),
    exits({ two: false }),
  ].join('\n  '),
)

// --- 04f: seated, waiting, the only seat ------------------------------------
const waitOne = svg(
  [
    header({ left: '7QF2', right: '2/5 ・ アンティ 5' }),
    text(W / 2, 96, 'あと 1 人で始められます', { size: 15, fill: fg(0.64) }),
    table({ line: false }),
    seats({ 3: 'mine' }),
    invite(),
    exits({ two: false }),
  ].join('\n  '),
)

// --- 04: seated, waiting, three seats (the two ways out differ) -------------
const wait = svg(
  [
    header({ left: '7QF2', right: '2/5 ・ アンティ 5' }),
    table({ line: false }),
    seats({ 2: 'mine', 6: 'taken', 8: 'taken' }),
    invite(),
    `<rect x="24" y="660" width="342" height="58" rx="29" fill="${FG}"/>`,
    text(W / 2, 660 + 29 + 6, '配る', { size: 17, fill: INK, weight: 400, track: '0.02em' }),
    exits({ two: true }),
  ].join('\n  '),
)

// --- the seat, four states, for the handover --------------------------------
const chip = (cx, cy, kind, label) => {
  if (kind === 'chosen')
    return [
      `<circle cx="${cx}" cy="${cy}" r="34" fill="none" stroke="${acc(0.18)}"/>`,
      `<circle cx="${cx}" cy="${cy}" r="28" fill="${BG}" stroke="${ACC}" stroke-width="2.5"/>`,
      text(cx, cy + 7, label, { size: 20, fill: ACC, weight: 700 }),
    ].join('\n    ')
  if (kind === 'taken')
    return [
      `<circle cx="${cx}" cy="${cy}" r="28" fill="${TAKEN}"/>`,
      text(cx, cy + 6, label, { size: 18, fill: FG, weight: 600 }),
    ].join('\n    ')
  if (kind === 'mine')
    return [
      `<circle cx="${cx}" cy="${cy}" r="28" fill="${FG}"/>`,
      text(cx, cy + 6, label, { size: 18, fill: INK, weight: 700 }),
    ].join('\n    ')
  return [
    `<circle cx="${cx}" cy="${cy}" r="28" fill="${BG}" stroke="${fg(0.22)}" stroke-width="1.5"/>`,
    text(cx, cy + 6, label, { size: 18, fill: fg(0.62), weight: 500 }),
  ].join('\n    ')
}

const states = svg(
  [
    text(24, 44, '席の四つの状態', { anchor: 'start', size: 15, fill: fg(0.64) }),
    ...[
      ['empty', '7', '空席', '18px / 500'],
      ['taken', '9', '着席済み', '18px / 600'],
      ['chosen', '3', '選択中', '20px / 700'],
      ['mine', '4', '自分', '18px / 700'],
    ].flatMap(([kind, n, name, spec], i) => {
      const cx = 78 + i * 78
      return [
        chip(cx, 120, kind, n),
        text(cx, 182, name, { size: 12, fill: MUTED }),
        text(cx, 200, spec, { size: 10, fill: fg(0.4) }),
      ]
    }),
    text(24, 254, '直径 56 ・ タップ領域 56×56（現行 44 ・ 数字 11px）', {
      anchor: 'start',
      size: 12,
      fill: fg(0.5),
    }),
    text(24, 278, '選択中だけが朱。空席の輪郭は 1.5px。', {
      anchor: 'start',
      size: 12,
      fill: fg(0.5),
    }),
  ].join('\n  '),
  320,
)

const out = process.argv[2] ?? '/tmp/atomaton-workspace/design'
writeFileSync(`${out}/seat-select.svg`, select)
writeFileSync(`${out}/seat-wait-one.svg`, waitOne)
writeFileSync(`${out}/seat-wait.svg`, wait)
writeFileSync(`${out}/seat-states.svg`, states)
console.log('written')
