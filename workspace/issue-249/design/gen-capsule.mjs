// Screen mocks for issue #249 (seat select / seat wait), 390x844 design frame.
// The SVG is the deliverable; the PNG is rendered from it with sharp.
import QRCode from '/home/runner/work/palm/palm/node_modules/qrcode/lib/index.js'
import { writeFileSync } from 'node:fs'

const W = 390
const H = 844
const BG = '#070708'
const FELT = '#0d0d10'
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
// The seat ring is the app's own (src/table/seats.ts): unchanged, so the seats
// stay where the code already puts them. Only the surface they ring changed.
const RING = { cx: 195, cy: 412, rx: 148, ry: 105 }
const seatPoint = (i, n) => {
  const turn = -((i - 2) / n) * Math.PI * 2
  return { x: RING.cx + RING.rx * Math.sin(turn), y: RING.cy + RING.ry * Math.cos(turn) }
}

// The felt: an ellipse inset 26 from the seat ring, so the chips sit on its edge.
const TABLE = { x: 55, y: 327, w: 280, h: 170, r: 85 }

const table = () => {
  const { cx, cy } = RING
  return [
    `<rect x="${TABLE.x}" y="${TABLE.y}" width="${TABLE.w}" height="${TABLE.h}" rx="${TABLE.r}" fill="${FELT}"/>`,
    `<rect x="${TABLE.x + 0.5}" y="${TABLE.y + 0.5}" width="${TABLE.w - 1}" height="${TABLE.h - 1}" rx="${TABLE.r}" fill="none" stroke="${fg(0.14)}"/>`,
  ].join('\n  ')
}

// --- a seat ----------------------------------------------------------------
const CHIP = 56
const seat = (i, n, kind, label) => {
  const p = seatPoint(i, n)
  const x = p.x.toFixed(2)
  const y = p.y.toFixed(2)
  if (kind === 'chosen') {
    return [
      `<circle cx="${x}" cy="${y}" r="${CHIP / 2 + 6}" fill="none" stroke="${acc(0.18)}"/>`,
      `<circle cx="${x}" cy="${y}" r="${CHIP / 2}" fill="${FELT}" stroke="${ACC}" stroke-width="2.5"/>`,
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
  Array.from({ length: 10 }, (_, i) => {
    const kind = state[i] ?? 'empty'
    return seat(i, 10, kind, String(i + 1))
  }).join('\n    ')

// --- the invite: QR, then the four characters under it, nothing else --------
const INVITE = { ink: 104, band: 12 }
const invite = (top) => {
  const plate = INVITE.ink + INVITE.band * 2
  const px = (W - plate) / 2
  return [
    `<rect x="${px}" y="${top}" width="${plate}" height="${plate}" rx="18" fill="${FG}"/>`,
    qrInk(px + INVITE.band, top + INVITE.band, INVITE.ink),
    text(W / 2 + 3.3, top + plate + 46, '7QF2', {
      size: 30,
      fill: FG,
      weight: 500,
      track: '0.22em',
    }),
  ].join('\n  ')
}

const header = ({ left = '', right = '' }) => {
  const out = []
  if (left) out.push(text(24, 40, left, { anchor: 'start', size: 13, fill: MUTED }))
  if (right) out.push(text(W - 24, 40, right, { anchor: 'end', size: 13, fill: MUTED }))
  return out.join('\n  ')
}

const exits = ({ two }) =>
  two
    ? [
        text(24, 806, '退出する', { anchor: 'start', size: 13, fill: fg(0.5) }),
        text(W - 24, 806, 'お開きにする', { anchor: 'end', size: 13, fill: fg(0.5) }),
      ].join('\n  ')
    : text(W / 2, 806, '退出する', { size: 13, fill: fg(0.5) })

const svg = (body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img">\n  <rect width="${W}" height="${H}" fill="${BG}"/>\n  ${body}\n</svg>\n`

// --- 04a: choosing a seat ---------------------------------------------------
const select = svg(
  [
    header({ left: '7QF2', right: '2/5 ・ アンティ 5' }),
    text(W / 2, 96, '席を選ぶ', { size: 17, fill: fg(0.64), track: '0.06em' }),
    table(),
    seats({ 1: 'taken', 2: 'chosen', 8: 'taken' }),
    // the one commit action
    `<rect x="24" y="672" width="342" height="58" rx="29" fill="${FG}"/>`,
    text(W / 2, 672 + 29 + 6, '3番に座る', { size: 17, fill: INK, weight: 400, track: '0.02em' }),
    exits({ two: false }),
  ].join('\n  '),
)

// --- 04f: seated, waiting, the only seat ------------------------------------
const waitOne = svg(
  [
    header({ left: '', right: '2/5 ・ アンティ 5' }),
    invite(72),
    table(),
    seats({ 3: 'mine' }),
    text(W / 2, 566, 'あと 1 人で始められます', { size: 15, fill: fg(0.64) }),
    exits({ two: false }),
  ].join('\n  '),
)

// --- 04: seated, waiting, three seats (the two ways out differ) -------------
const wait = svg(
  [
    header({ left: '', right: '2/5 ・ アンティ 5' }),
    invite(72),
    table(),
    seats({ 2: 'mine', 6: 'taken', 8: 'taken' }),
    `<rect x="24" y="660" width="342" height="58" rx="29" fill="${FG}"/>`,
    text(W / 2, 660 + 29 + 6, '配る', { size: 17, fill: INK, weight: 400, track: '0.02em' }),
    exits({ two: true }),
  ].join('\n  '),
)

// --- the seat, four states, for the handover --------------------------------
const states = svg(
  [
    text(24, 44, '席の四つの状態', { anchor: 'start', size: 15, fill: fg(0.64) }),
    // four chips on one row, drawn directly rather than from the ring
    ...[0, 1, 2, 3].map((i) => {
      const cx = 78 + i * 78
      const cy = 120
      if (i === 0)
        return [
          `<circle cx="${cx}" cy="${cy}" r="28" fill="none" stroke="${fg(0.22)}" stroke-width="1.5"/>`,
          text(cx, cy + 6, '7', { size: 18, fill: fg(0.62), weight: 500 }),
        ].join('\n    ')
      if (i === 1)
        return [
          `<circle cx="${cx}" cy="${cy}" r="28" fill="${TAKEN}"/>`,
          text(cx, cy + 6, '9', { size: 18, fill: FG, weight: 600 }),
        ].join('\n    ')
      if (i === 2)
        return [
          `<circle cx="${cx}" cy="${cy}" r="34" fill="none" stroke="${acc(0.18)}"/>`,
          `<circle cx="${cx}" cy="${cy}" r="28" fill="${FELT}" stroke="${ACC}" stroke-width="2.5"/>`,
          text(cx, cy + 7, '3', { size: 20, fill: ACC, weight: 700 }),
        ].join('\n    ')
      return [
        `<circle cx="${cx}" cy="${cy}" r="28" fill="${FG}"/>`,
        text(cx, cy + 6, '4', { size: 18, fill: INK, weight: 700 }),
      ].join('\n    ')
    }),
    ...[['空席', '18px / 500'], ['着席済み', '18px / 600'], ['選択中', '20px / 700'], ['自分', '18px / 700']].map(
      ([name, spec], i) => {
        const cx = 78 + i * 78
        return [
          text(cx, 178, name, { size: 12, fill: MUTED }),
          text(cx, 196, spec, { size: 10, fill: fg(0.4) }),
        ].join('\n    ')
      },
    ),
    text(24, 250, '直径 56・タップ領域 56×56（現行 44・数字 11px）', {
      anchor: 'start',
      size: 12,
      fill: fg(0.5),
    }),
    text(24, 274, '選んだ席だけが朱。空席の輪郭は 1.5px。', { anchor: 'start', size: 12, fill: fg(0.5) }),
  ].join('\n  '),
)

const out = process.argv[2] ?? '/tmp/atomaton-workspace/design'
writeFileSync(`${out}/cap-seat-select.svg`, select)
writeFileSync(`${out}/cap-seat-wait-one.svg`, waitOne)
writeFileSync(`${out}/cap-seat-wait.svg`, wait)
writeFileSync(`${out}/seat-states.svg`, states)
console.log('written', ['seat-select', 'seat-wait-one', 'seat-wait', 'seat-states'])
