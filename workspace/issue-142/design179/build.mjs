/**
 * Builds the mocks for #179 — the room code tapped open into a sheet carrying the
 * QR, the join URL and a copy action, on the two screens that show the code before
 * a hand (SeatSelect 04a, SeatWait 04).
 *
 * Every number is design px on a 390x844 canvas, taken from the code the screens are
 * drawn with:
 *
 *   src/ui/design.ts       x()/y() — a share of 390 x 844
 *   src/table/seats.ts     SEAT_RING {cx195 cy412 rx148 ry105}; seat 3 at bottom centre
 *   src/table/SeatMap.tsx  TABLE oval {cx195 cy405 rx126 ry76}; seat discs 44px (r22);
 *                          the chosen seat's 2px ring and its 7px halo
 *   src/ui/Qr.tsx          the matrix is `qrcode`'s at ECC M, drawn module by module on
 *                          --fg paper; QrGlyph is the 21-module mark
 *   src/ui/PasskeySheet.tsx the sheet — grabber 40x4, 22px title 1.32, 56px pill, 44px cancel
 *   src/ui/LiveEdge.tsx    the 2px hairline at --safe-top
 *   src/app.css            the six colours
 *
 * The frame is the one the dev gallery reproduces (src/dev/Gallery.tsx): a phone whose
 * --safe-top is 59 and --safe-bottom is 34. Text baselines were measured off the running
 * screens at 2x, not guessed: for `line-height: normal` the baseline sits 1.16em below the
 * element's top (Noto Sans JP's ascent), and in a centred box it is
 * `top + (box - 1.448em)/2 + 1.16em`.
 *
 *   node build.mjs
 */
import { writeFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'

const repo = createRequire('/home/runner/work/palm/palm/package.json')
const QRCode = repo('qrcode')

const OUT = '/tmp/atomaton-workspace/design179/out'

const C = {
  ink: '#070708', // --bg-950
  plate: '#0d0d10', // --bg-900
  face: '#121214', // --bg-800 (the sheet)
  raised: '#1c1c1f', // --bg-700
  seated: '#2a2a2e', // --bg-600
  fg: '#f6f4ee', // --fg (paper)
  inkPaper: '#161618', // --ink-on-paper
  muted: '#9a999e', // --muted
  acc: '#ee5a3c', // --acc
}

const W = 390
const H = 844

/* ── primitives ──────────────────────────────────────────────────────────── */

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const round = (n, d = 2) => Number(n.toFixed(d))

/** A line box's baseline, from its top: ascent for `normal`, half-leading otherwise. */
const baseline = (top, size, lineHeight = 1.448) => top + (size * (lineHeight - 1.448)) / 2 + size * 1.16

/** A line of text, positioned by the top of its line box. */
function txt(x, top, s, o = {}) {
  const {
    size = 13,
    weight = 400,
    fill = C.fg,
    anchor = 'start',
    tracking = null,
    lineHeight = 1.448,
    opacity = null,
  } = o
  const y = round(baseline(top, size, lineHeight))
  const attrs = [
    `x="${x}"`,
    `y="${y}"`,
    `font-size="${size}"`,
    weight === 400 ? '' : `font-weight="${weight}"`,
    `fill="${fill}"`,
    anchor === 'start' ? '' : `text-anchor="${anchor}"`,
    tracking === null ? '' : `letter-spacing="${tracking}"`,
    opacity === null ? '' : `opacity="${opacity}"`,
  ]
    .filter(Boolean)
    .join(' ')
  return `<text ${attrs}>${esc(s)}</text>`
}

/** Text centred in a box of `height`, by its own line box. */
function txtCentred(cx, top, height, s, o = {}) {
  const size = o.size ?? 13
  const lineHeight = o.lineHeight ?? 1.448
  return txt(cx, top + (height - size * lineHeight) / 2, s, { ...o, lineHeight, anchor: 'middle' })
}

function rect(x, y, w, h, o = {}) {
  const { r = 0, fill = 'none', stroke = null, width = 1, dash = null, opacity = null } = o
  return `<rect x="${round(x)}" y="${round(y)}" width="${round(w)}" height="${round(h)}"${
    r ? ` rx="${r}"` : ''
  } fill="${fill}"${stroke === null ? '' : ` stroke="${stroke}" stroke-width="${width}"`}${
    dash === null ? '' : ` stroke-dasharray="${dash}"`
  }${opacity === null ? '' : ` opacity="${opacity}"`}/>`
}

function circle(cx, cy, r, o = {}) {
  const { fill = 'none', stroke = null, width = 1 } = o
  return `<circle cx="${round(cx)}" cy="${round(cy)}" r="${round(r)}" fill="${fill}"${
    stroke === null ? '' : ` stroke="${stroke}" stroke-width="${width}"`
  }/>`
}

/* ── the QR, drawn the way src/ui/Qr.tsx draws it ────────────────────────── */

function qr(x, y, size, text) {
  const code = QRCode.create(text, { errorCorrectionLevel: 'M' })
  const modules = code.modules
  const scale = size / modules.size
  const runs = []
  for (let row = 0; row < modules.size; row += 1) {
    let start = null
    for (let col = 0; col <= modules.size; col += 1) {
      const on = col < modules.size && modules.data[row * modules.size + col] === 1
      if (on && start === null) start = col
      if (!on && start !== null) {
        runs.push(
          rect(x + start * scale, y + row * scale, (col - start) * scale, scale, { fill: C.inkPaper }),
        )
        start = null
      }
    }
  }
  return { modules: modules.size, svg: [rect(x, y, size, size, { fill: C.fg }), ...runs].join('\n  ') }
}

/** QrGlyph: the 21-module grid, its three finders and its scattered modules. */
const GLYPH_MODULES = [
  [9, 2], [11, 4], [9, 6], [2, 9], [4, 11], [6, 9], [9, 9], [11, 11],
  [13, 9], [15, 11], [17, 13], [13, 13], [17, 17], [11, 15], [15, 15],
  [9, 17], [19, 3], [12, 18], [18, 9], [7, 13], [13, 6],
]

function qrGlyph(x, y, size, colour, hole) {
  const u = size / 21
  const finder = (col, row) =>
    [
      rect(x + col * u, y + row * u, u * 7, u * 7, { r: u * 0.8, fill: colour }),
      rect(x + (col + 1) * u, y + (row + 1) * u, u * 5, u * 5, { fill: hole }),
      rect(x + (col + 2) * u, y + (row + 2) * u, u * 3, u * 3, { fill: colour }),
    ].join('')
  return [
    finder(1, 1),
    finder(13, 1),
    finder(1, 13),
    ...GLYPH_MODULES.map(([col, row]) => rect(x + col * u, y + row * u, u, u, { fill: colour })),
  ].join('\n  ')
}

/* ── the two screens (designs/111, palm-seat) ───────────────────────────── */

const SAFE_TOP = 59
const SAFE_BOTTOM = 34

const TABLE = { cx: 195, cy: 405, rx: 126, ry: 76 }
const RING = { cx: 195, cy: 412, rx: 148, ry: 105 }

const seatPoint = (index, seats) => {
  const turn = -((index - 2) / seats) * Math.PI * 2
  return { x: RING.cx + RING.rx * Math.sin(turn), y: RING.cy + RING.ry * Math.cos(turn) }
}

function tableOval() {
  return [
    `<ellipse cx="${TABLE.cx}" cy="${TABLE.cy}" rx="${TABLE.rx}" ry="${TABLE.ry}" fill="none" stroke="rgba(246,244,238,0.12)" stroke-width="1"/>`,
    `<ellipse cx="${TABLE.cx}" cy="${TABLE.cy}" rx="${TABLE.rx - 8}" ry="${TABLE.ry - 6}" fill="none" stroke="rgba(246,244,238,0.05)" stroke-width="1"/>`,
  ].join('\n  ')
}

/** The one looping thing on a screen: a hairline at the table edge. */
function liveEdge(on = false) {
  const stops = on
    ? 'transparent 0%, #ee5a3c 18%, #ee5a3c 82%, transparent 100%'
    : 'transparent 0%, rgba(238,90,60,0.3) 22%, rgba(238,90,60,0.3) 78%, transparent 100%'
  return `<rect x="0" y="${SAFE_TOP}" width="${W}" height="2" fill="url(#edge)"/>
  <defs><linearGradient id="edge" x1="0" x2="1">${stops
    .split(', ')
    .map((s) => {
      const [colour, offset] = s.split(' ')
      return `<stop offset="${offset}" stop-color="${colour}"/>`
    })
    .join('')}</linearGradient></defs>`
}

/** A seat disc: empty outline, a taken face, this device's paper, the chosen ring. */
function seat(index, seats, state) {
  const p = seatPoint(index, seats)
  const label = (fill, size, weight) =>
    `<text x="${round(p.x)}" y="${round(p.y + size * 0.36)}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="middle">${index + 1}</text>`
  if (state === 'mine') return [circle(p.x, p.y, 22, { fill: C.fg }), label(C.inkPaper, 13, 700)].join('\n  ')
  if (state === 'chosen')
    return [
      circle(p.x, p.y, 29, { stroke: 'rgba(238,90,60,0.28)', width: 1 }),
      circle(p.x, p.y, 22, { stroke: C.acc, width: 2 }),
      label(C.acc, 13, 700),
    ].join('\n  ')
  if (state === 'taken') return [circle(p.x, p.y, 22, { fill: C.seated }), label(C.fg, 11, 600)].join('\n  ')
  return [
    circle(p.x, p.y, 22, { stroke: 'rgba(246,244,238,0.22)', width: 1 }),
    label(C.muted, 11, 500),
  ].join('\n  ')
}

/* The code, and the mark beside it: a 26px paper chip holding QrGlyph at 18.
   The chip is not decoration. QrGlyph paints its finder holes in var(--fg), which
   is what makes it right on Home's paper cassette and wrong on the dark ground:
   on --bg-950 the dark rings vanish into the page and only two light blocks are
   left (looked at, and it is what the first build of this did). On paper the mark
   reads as a QR sticker, which is the whole job of the cue. */
const GLYPH = 18
const CHIP = 26
const CODE_W = 32 // "7QF2" at 13px, 0.06em — measured off the running screen
const BAR_TOP = 30
const CUE_X = 24 + CODE_W + 6
const CAP_MID = BAR_TOP + 13 * 1.16 - (13 * 1.16 - 13 * 0.81) / 2

function topBar(kind) {
  return [
    txt(24, BAR_TOP, '7QF2', { size: 13, fill: C.muted, tracking: '0.06em' }),
    ...(kind === 'wait'
      ? [
          rect(CUE_X, round(CAP_MID - CHIP / 2), CHIP, CHIP, { r: 6, fill: C.fg }),
          qrGlyph(CUE_X + (CHIP - GLYPH) / 2, round(CAP_MID - GLYPH / 2), GLYPH, C.ink, C.fg),
        ]
      : []),
    txt(195, BAR_TOP, '2/5 ・ アンティ 5', { size: 13, fill: C.muted, anchor: 'middle' }),
    kind === 'wait' ? txt(366, BAR_TOP, '3番', { size: 13, fill: C.muted, anchor: 'end' }) : '',
  ]
    .filter(Boolean)
    .join('\n  ')
}

/** LeaveConfirm: 44 tall, its bottom edge at --safe-bottom. */
function leave() {
  return txtCentred(195, H - SAFE_BOTTOM - 44, 44, '退出する', {
    size: 13,
    fill: 'rgba(246,244,238,0.5)',
  })
}

const SEATS = 6
/** Seat 3 is this device's; 1 and 2 are already taken. */
const SEAT_STATE = ['taken', 'taken', 'mine', 'empty', 'empty', 'empty']

function screen(kind) {
  const parts = [
    rect(0, 0, W, H, { fill: C.ink }),
    liveEdge(false),
    tableOval(),
    ...SEAT_STATE.map((s, i) => seat(i, SEATS, kind === 'select' && i === 2 ? 'chosen' : s)),
    topBar(kind),
    leave(),
  ]
  if (kind === 'wait') {
    parts.push(
      txt(195, 556, '3番に着席しました', { size: 17, anchor: 'middle' }),
      txt(195, 590, '全員そろうと自動ではじまります', {
        size: 13,
        fill: 'rgba(246,244,238,0.64)',
        anchor: 'middle',
      }),
      txt(195, 624, '3人が着席', { size: 12, fill: C.muted, anchor: 'middle' }),
    )
  } else {
    parts.push(
      txt(195, 134, '席を選ぶ', {
        size: 17,
        fill: 'rgba(246,244,238,0.64)',
        anchor: 'middle',
        tracking: '0.02em',
      }),
      rect(24, 675, 342, 57, { r: 29, fill: C.fg }),
      txtCentred(195, 675, 57, '3番に座る', {
        size: 17,
        fill: C.inkPaper,
        tracking: '0.02em',
      }),
    )
  }
  return parts.join('\n  ')
}

/* ── the sheet ───────────────────────────────────────────────────────────── */

const HOST = 'palm-poker.workers.dev'
const CODE = '7QF2'
const URL = `https://${HOST}/r/${CODE}`

const PAD = 24
const CONTENT = W - PAD * 2 // 342
const PLATE = 216
const QR_SIZE = 168 // 24px of paper on every side: the quiet zone src/ui/Qr.tsx has none of
const PILL_H = 56
const CANCEL_H = 44

const STEP = {
  top: 16, // the sheet's own top padding
  grabber: 4,
  gapHead: 38, // grabber -> title (PasskeySheet)
  title: 22 * 1.32,
  gapPlate: 22,
  plate: PLATE,
  gapCode: 18,
  code: 34 * 1.2,
  gapUrl: 10,
  url: 12 * 1.5,
  gapPill: 24,
  pill: PILL_H,
  gapCopy: 8,
  copy: PILL_H,
  gapCancel: 8,
  cancel: CANCEL_H,
  bottom: 8 + SAFE_BOTTOM, // calc(var(--safe-bottom) + 8px), as PasskeySheet pads it
}

const SHEET_H = Object.values(STEP).reduce((a, b) => a + b, 0)
const S = H - SHEET_H

function sheet({ copied = false } = {}) {
  let t = S + STEP.top
  const grabber = rect(W / 2 - 20, t, 40, 4, { r: 2, fill: C.fg, opacity: 0.16 })
  t += STEP.grabber + STEP.gapHead
  const title = txt(PAD, t, '友達を呼ぶ', { size: 22, weight: 600, lineHeight: 1.32 })
  t += STEP.title + STEP.gapPlate
  const plate = [
    rect((W - PLATE) / 2, t, PLATE, PLATE, { r: 20, fill: C.fg }),
    qr((W - QR_SIZE) / 2, t + (PLATE - QR_SIZE) / 2, QR_SIZE, URL).svg,
  ].join('\n  ')
  t += STEP.plate + STEP.gapCode
  const code = txt(W / 2, t, CODE, {
    size: 34,
    weight: 300,
    anchor: 'middle',
    tracking: '0.18em',
    lineHeight: 1.2,
  })
  t += STEP.code + STEP.gapUrl
  const url = txt(W / 2, t, URL.replace('https://', ''), {
    size: 12,
    fill: C.muted,
    anchor: 'middle',
    lineHeight: 1.5,
  })
  t += STEP.url + STEP.gapPill
  const shareTop = t
  const share = [
    rect(PAD, shareTop, CONTENT, PILL_H, { r: PILL_H / 2, fill: C.fg }),
    txtCentred(W / 2, shareTop, PILL_H, 'リンクを共有', { size: 17, weight: 600, fill: C.inkPaper }),
  ].join('\n  ')

  // The copy stays available under the share, in the app's secondary pill: the
  // share sheet is the phone's own and may not exist (a desktop browser), and a
  // link that cannot be copied at all is worse than one that is shared by hand.
  t += STEP.pill + STEP.gapCopy
  const copyTop = t
  const copy = rect(PAD, copyTop, CONTENT, PILL_H, {
    r: PILL_H / 2,
    fill: C.raised,
    stroke: 'rgba(246,244,238,0.45)',
    width: 1,
  })
  // 朱 is a bet, a turn and the dealer button, so "copied" says so in words and a
  // paper tick rather than in colour, and it stays until the sheet is closed.
  const label = copied ? 'コピーしました' : 'リンクをコピー'
  const labelW = copied ? 7 * 17 : 8 * 17
  const tickW = 15
  const groupW = copied ? tickW + 8 + labelW : labelW
  const gx = W / 2 - groupW / 2
  const copyText = txt(copied ? gx + tickW + 8 : W / 2, copyTop + (PILL_H - 17 * 1.448) / 2, label, {
    size: copied ? 17 : 17,
    weight: copied ? 600 : 400,
    fill: C.fg,
    anchor: copied ? 'start' : 'middle',
  })
  const tick = copied
    ? `<path d="M${round(gx + 1)} ${round(copyTop + (PILL_H - 15) / 2 + 8)} l4 4 l9 -10" fill="none" stroke="${C.fg}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`
    : ''
  t += STEP.copy + STEP.gapCancel
  const cancel = txtCentred(W / 2, t, CANCEL_H, '閉じる', { size: 14, fill: C.muted })

  return [
    `<path d="M0 ${round(S + 28)} A28 28 0 0 1 28 ${round(S)} H${W - 28} A28 28 0 0 1 ${W} ${round(S + 28)} Z" fill="${C.face}"/>`,
    `<path d="M0 ${round(S + 28)} A28 28 0 0 1 28 ${round(S)} H${W - 28} A28 28 0 0 1 ${W} ${round(S + 28)}" fill="none" stroke="rgba(246,244,238,0.06)" stroke-width="1"/>`,
    rect(0, S + 28, W, H - S - 28, { fill: C.face }),
    grabber,
    title,
    plate,
    code,
    url,
    share,
    copy,
    copyText,
    tick,
    cancel,
  ]
    .filter(Boolean)
    .join('\n  ')
}

/* ── the five mocks ──────────────────────────────────────────────────────── */

function doc(parts, w = W, h = H) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="Noto Sans JP">
  ${parts.join('\n  ')}
</svg>
`
}

function build() {
  mkdirSync(OUT, { recursive: true })
  const files = {}

  // The top bar alone, to be looked at 4x: is the mark beside the code readable?
  files['palm-code-cue'] = doc(
    [rect(0, 0, W, 90, { fill: C.ink }), liveEdge(false), topBar('wait')],
    W,
    90,
  )
  files['palm-room-code-wait'] = doc([screen('wait')])
  // The same code on the screen a newcomer lands on, with the mark in place.
  files['palm-room-code-select'] = doc([screen('select')])
  files['palm-room-code-sheet'] = doc([
    screen('wait'),
    rect(0, 0, W, H, { fill: C.ink, opacity: 0.62 }),
    sheet(),
  ])
  files['palm-room-code-copied'] = doc([
    screen('wait'),
    rect(0, 0, W, H, { fill: C.ink, opacity: 0.62 }),
    sheet({ copied: true }),
  ])

  for (const [name, svg] of Object.entries(files)) writeFileSync(`${OUT}/${name}.svg`, svg)
  const modules = QRCode.create(URL, { errorCorrectionLevel: 'M' }).modules.size
  console.log(Object.keys(files).join(' '))
  console.log(`sheet: top ${round(S)} / height ${round(SHEET_H)}; QR ${URL} = ${modules} modules, ${round(QR_SIZE / modules, 2)}px each, quiet zone ${round((PLATE - QR_SIZE) / 2 / (QR_SIZE / modules), 1)} modules`)
}

build()
