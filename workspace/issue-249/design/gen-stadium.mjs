// v2: the quiet direction. No felt slab, no big discs: hairlines and numerals.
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

const RING = { cx: 195, cy: 412, rx: 148, ry: 105 }
const seatPoint = (i, n) => {
  const turn = -((i - 2) / n) * Math.PI * 2
  return { x: RING.cx + RING.rx * Math.sin(turn), y: RING.cy + RING.ry * Math.cos(turn) }
}

const seat = (i, n, kind, label) => {
  const p = seatPoint(i, n)
  const x = p.x.toFixed(2)
  const y = p.y.toFixed(2)
  if (kind === 'chosen')
    return [
      `<circle cx="${x}" cy="${y}" r="28" fill="none" stroke="${acc(0.16)}"/>`,
      `<circle cx="${x}" cy="${y}" r="22" fill="${BG}" stroke="${ACC}" stroke-width="2"/>`,
      text(p.x, p.y + 7, label, { size: 20, fill: ACC, weight: 500 }),
    ].join('\n    ')
  if (kind === 'taken')
    return [
      `<circle cx="${x}" cy="${y}" r="22" fill="#17171a" stroke="${fg(0.26)}"/>`,
      text(p.x, p.y + 7, label, { size: 20, fill: FG, weight: 400 }),
    ].join('\n    ')
  if (kind === 'mine')
    return [
      `<circle cx="${x}" cy="${y}" r="22" fill="${FG}"/>`,
      text(p.x, p.y + 6, label, { size: 18, fill: INK, weight: 700 }),
    ].join('\n    ')
  return [
    `<circle cx="${x}" cy="${y}" r="22" fill="none" stroke="${fg(0.12)}"/>`,
    text(p.x, p.y + 7, label, { size: 20, fill: fg(0.45), weight: 300 }),
  ].join('\n    ')
}

const seats = (state) =>
  Array.from({ length: 10 }, (_, i) => seat(i, 10, state[i] ?? 'empty', String(i + 1))).join(
    '\n    ',
  )

const tableLine = (on) =>
  on
    ? [
        `<rect x="55" y="322" width="280" height="180" rx="90" fill="none" stroke="${fg(0.07)}"/>`,
        `<rect x="66" y="333" width="258" height="158" rx="79" fill="none" stroke="${fg(0.04)}"/>`,
      ].join('\n  ')
    : ''

const header = ({ left = '', right = '' }) =>
  [
    left ? text(24, 40, left, { anchor: 'start', size: 15, fill: fg(0.78), weight: 500, track: '0.1em' }) : '',
    right ? text(W - 24, 40, right, { anchor: 'end', size: 13, fill: MUTED }) : '',
  ]
    .filter(Boolean)
    .join('\n  ')

const exits = (two) =>
  two
    ? [
        text(24, 806, '退出する', { anchor: 'start', size: 13, fill: fg(0.5) }),
        text(W - 24, 806, 'お開きにする', { anchor: 'end', size: 13, fill: fg(0.5) }),
      ].join('\n  ')
    : text(W / 2, 806, '退出する', { size: 13, fill: fg(0.5) })

const invite = (top) => {
  const ink = 104
  const band = 12
  const plate = ink + band * 2
  const px = (W - plate) / 2
  return [
    `<rect x="${px}" y="${top}" width="${plate}" height="${plate}" rx="18" fill="${FG}"/>`,
    qrInk(px + band, top + band, ink),
    text(W / 2 + 3.3, top + plate + 42, '7QF2', {
      size: 28,
      fill: FG,
      weight: 500,
      track: '0.22em',
    }),
  ].join('\n  ')
}

const svg = (body, h = H) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${h}" role="img">\n  <rect width="${W}" height="${h}" fill="${BG}"/>\n  ${body}\n</svg>\n`

const select = (line) =>
  svg(
    [
      header({ left: '7QF2', right: '2/5 ・ アンティ 5' }),
      text(W / 2, 96, '席を選ぶ', { size: 17, fill: fg(0.64), track: '0.06em' }),
      tableLine(line),
      seats({ 1: 'taken', 2: 'chosen', 8: 'taken' }),
      `<rect x="24" y="672" width="342" height="58" rx="29" fill="${FG}"/>`,
      text(W / 2, 707, '3番に座る', { size: 17, fill: INK, track: '0.02em' }),
      exits(false),
    ].join('\n  '),
  )

const waitOne = (line) =>
  svg(
    [
      header({ right: '2/5 ・ アンティ 5' }),
      invite(72),
      tableLine(line),
      seats({ 3: 'mine' }),
      text(W / 2, 566, 'あと 1 人で始められます', { size: 15, fill: fg(0.64) }),
      exits(false),
    ].join('\n  '),
  )

const wait = svg(
  [
    header({ right: '2/5 ・ アンティ 5' }),
    invite(72),
    tableLine(true),
    seats({ 2: 'mine', 6: 'taken', 8: 'taken' }),
    `<rect x="24" y="660" width="342" height="58" rx="29" fill="${FG}"/>`,
    text(W / 2, 695, '配る', { size: 17, fill: INK, track: '0.02em' }),
    exits(true),
  ].join('\n  '),
)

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
    text(24, 254, '直径 44 ・ タップ領域 44×44（現行 44 ・ 数字 11px）', {
      anchor: 'start',
      size: 12,
      fill: fg(0.5),
    }),
    text(24, 278, '数字は 20px。選択中だけが朱で、リングは 2px。', {
      anchor: 'start',
      size: 12,
      fill: fg(0.5),
    }),
  ].join('\n  '),
  320,
)

const out = process.argv[2]
writeFileSync(`${out}/seat-select.svg`, select(true))
writeFileSync(`${out}/seat-wait-one.svg`, waitOne(true))
writeFileSync(`${out}/seat-wait.svg`, wait)
writeFileSync(`${out}/seat-states.svg`, states)
console.log('ok')
