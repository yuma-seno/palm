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

/* ── the two screens (designs/111, palm-seat) ───────────────────────────── */

const SAFE_TOP = 59
const SAFE_BOTTOM = 34

const TABLE = { cx: 195, cy: 405, rx: 126, ry: 76 }
const RING = { cx: 195, cy: 412, rx: 148, ry: 105 }

const seatPoint = (index, seats) => {
  const turn = -((index - 2) / seats) * Math.PI * 2
  return {
    x: RING.cx + RING.rx * Math.sin(turn),
    y: SAFE_TOP + ((RING.cy + RING.ry * Math.cos(turn)) * (H - SAFE_TOP)) / H,
  }
}

/** TABLE: a fixed ellipse inside a box the screen places with y(). */
function tableOval({ cy = TABLE.cy } = {}) {
  return [
    `<ellipse cx="${TABLE.cx}" cy="${round(cy)}" rx="${TABLE.rx}" ry="${TABLE.ry}" fill="none" stroke="rgba(246,244,238,0.12)" stroke-width="1"/>`,
    `<ellipse cx="${TABLE.cx}" cy="${round(cy)}" rx="${TABLE.rx - 8}" ry="${TABLE.ry - 6}" fill="none" stroke="rgba(246,244,238,0.05)" stroke-width="1"/>`,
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

/* The code, and nothing beside it: v3 took the mark off every screen. What
   "pressable" rests on is the code's own hit area — 44 or more, grown with an
   absolutely-positioned child rather than minHeight, because the top bar is a
   flex on `alignItems: 'baseline'` and a tall button would drop the baseline of
   the two labels beside it. palm-code-cue draws the box that is not visible. */
const CODE_W = 32 // "7QF2" at 13px, 0.06em — measured off the running screen
const BAR_TOP = 30
const HIT_X = 8
const HIT_Y = 13

function topBar(kind, w = W, top = BAR_TOP) {
  return [
    txt(24, top, '7QF2', { size: 13, fill: C.muted, tracking: '0.06em' }),
    txt(w / 2, top, '2/5 ・ アンティ 5', { size: 13, fill: C.muted, anchor: 'middle' }),
    kind === 'wait' ? txt(w - 24, top, '3番', { size: 13, fill: C.muted, anchor: 'end' }) : '',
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

/** A screen on a frame whose safe area is 59 tall. y() is a share of the height
 * the screen has, so the implementation compresses the same numbers into the
 * remaining 785 and then shifts them down by the inset; `sy` does that to the
 * drawing, so the mock and the screen agree. Sizes do not compress: seat discs
 * stay 44, text stays its size.
 */
const SAFE_H = H - SAFE_TOP
const sy = (n) => SAFE_TOP + (n * SAFE_H) / H

const SEATS = 6
/** Seat 3 is this device's; 1 and 2 are already taken. */
const SEAT_STATE = ['taken', 'taken', 'mine', 'empty', 'empty', 'empty']

function screen(kind) {
  const inner = [
    // The oval keeps its radii — the component draws a fixed ellipse inside a
    // box that is placed by y() — and its centre moves with the share of height.
    tableOval({ cy: sy(TABLE.cy) }),
    ...SEAT_STATE.map((s, i) => seat(i, SEATS, kind === 'select' && i === 2 ? 'chosen' : s)),
    topBar(kind, W, sy(BAR_TOP)),
  ]
  if (kind === 'wait') {
    inner.push(
      txt(195, sy(556), '3番に着席しました', { size: 17, anchor: 'middle' }),
      txt(195, sy(590), '全員そろうと自動ではじまります', {
        size: 13,
        fill: 'rgba(246,244,238,0.64)',
        anchor: 'middle',
      }),
      txt(195, sy(624), '3人が着席', { size: 12, fill: C.muted, anchor: 'middle' }),
    )
  } else {
    inner.push(
      txt(195, sy(134), '席を選ぶ', {
        size: 17,
        fill: 'rgba(246,244,238,0.64)',
        anchor: 'middle',
        tracking: '0.02em',
      }),
      rect(24, sy(675), 342, 57, { r: 29, fill: C.fg }),
      txtCentred(195, sy(675), 57, '3番に座る', {
        size: 17,
        fill: C.inkPaper,
        tracking: '0.02em',
      }),
    )
  }
  return [
    rect(0, 0, W, H, { fill: C.ink }),
    liveEdge(false),
    ...inner,
    leave(),
  ].join('\n  ')
}

/* ── the sheet ───────────────────────────────────────────────────────────── */

const HOST = 'palm-poker.workers.dev'
const CODE = '7QF2'
const URL = `https://${HOST}/r/${CODE}`

const PILL_H = 56
const CANCEL_H = 44

/**
 * The sheet, on a frame of `w` x `h` whose bottom inset is `safeBottom`.
 *
 * `plate` and `qrSize` are one decision, not two: the plate is paper and
 * src/ui/Qr.tsx draws no quiet zone, so the margin (plate-qrSize)/2 *is* the
 * quiet zone. 216/168 leaves 24 a side — 4.1 modules at 29 modules. 184/144
 * leaves 20 — 4.03 modules — and is what lets the three rows fit 360x640.
 *
 * What should not shrink with the screen stays px: the pills, the title, the
 * code, the URL line.
 */
function sheet({
  w = W,
  h = H,
  plate = 216,
  qrSize = 168,
  copied = false,
  safeBottom = SAFE_BOTTOM,
} = {}) {
  const pad = 24
  const content = w - pad * 2
  const STEP = {
    top: 16,
    grabber: 4,
    gapHead: 38,
    title: 22 * 1.32,
    gapPlate: 22,
    plate,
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
    bottom: 8 + safeBottom, // calc(var(--safe-bottom) + 8px), as PasskeySheet pads it
  }
  const height = Object.values(STEP).reduce((a, b) => a + b, 0)
  const S = h - height

  let t = S + STEP.top
  const grabber = rect(w / 2 - 20, t, 40, 4, { r: 2, fill: C.fg, opacity: 0.16 })
  t += STEP.grabber + STEP.gapHead
  const title = txt(pad, t, '友達を呼ぶ', { size: 22, weight: 600, lineHeight: 1.32 })
  t += STEP.title + STEP.gapPlate
  const plateEl = [
    rect((w - plate) / 2, t, plate, plate, { r: 20, fill: C.fg }),
    qr((w - qrSize) / 2, t + (plate - qrSize) / 2, qrSize, URL).svg,
  ].join('\n  ')
  t += STEP.plate + STEP.gapCode
  const code = txt(w / 2, t, CODE, {
    size: 34,
    weight: 300,
    anchor: 'middle',
    tracking: '0.18em',
    lineHeight: 1.2,
  })
  t += STEP.code + STEP.gapUrl
  const url = txt(w / 2, t, URL.replace('https://', ''), {
    size: 12,
    fill: C.muted,
    anchor: 'middle',
    lineHeight: 1.5,
  })
  t += STEP.url + STEP.gapPill

  const shareTop = t
  const share = [
    rect(pad, shareTop, content, PILL_H, { r: PILL_H / 2, fill: C.fg }),
    txtCentred(w / 2, shareTop, PILL_H, 'リンクを共有', { size: 17, weight: 600, fill: C.inkPaper }),
  ].join('\n  ')

  // The copy stays under the share: the share sheet is the phone's own and may
  // not exist (a desktop browser), and a link that cannot be copied at all is
  // worse than one that has to be shared by hand.
  t += STEP.pill + STEP.gapCopy
  const copyTop = t
  const copy = rect(pad, copyTop, content, PILL_H, {
    r: PILL_H / 2,
    fill: C.raised,
    stroke: 'rgba(246,244,238,0.45)',
    width: 1,
  })
  // 朱 is a bet, a turn and the dealer button, so "copied" says so in words and a
  // paper tick rather than in colour, and it stays until the sheet is closed.
  const label = copied ? 'コピーしました' : 'リンクをコピー'
  const labelW = 17 * (copied ? 7 : 8)
  const tickW = 15
  const groupW = copied ? tickW + 8 + labelW : labelW
  const gx = w / 2 - groupW / 2
  const copyText = txt(copied ? gx + tickW + 8 : w / 2, copyTop + (PILL_H - 17 * 1.448) / 2, label, {
    size: 17,
    weight: copied ? 600 : 400,
    fill: C.fg,
    anchor: copied ? 'start' : 'middle',
  })
  const tick = copied
    ? `<path d="M${round(gx + 1)} ${round(copyTop + (PILL_H - 15) / 2 + 8)} l4 4 l9 -10" fill="none" stroke="${C.fg}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`
    : ''
  t += STEP.copy + STEP.gapCancel
  const cancel = txtCentred(w / 2, t, CANCEL_H, '閉じる', { size: 14, fill: C.muted })

  return {
    top: S,
    height,
    svg: [
      `<path d="M0 ${round(S + 28)} A28 28 0 0 1 28 ${round(S)} H${w - 28} A28 28 0 0 1 ${w} ${round(S + 28)} Z" fill="${C.face}"/>`,
      `<path d="M0 ${round(S + 28)} A28 28 0 0 1 28 ${round(S)} H${w - 28} A28 28 0 0 1 ${w} ${round(S + 28)}" fill="none" stroke="rgba(246,244,238,0.06)" stroke-width="1"/>`,
      rect(0, S + 28, w, h - S - 28, { fill: C.face }),
      grabber,
      title,
      plateEl,
      code,
      url,
      share,
      copy,
      copyText,
      tick,
      cancel,
    ]
      .filter(Boolean)
      .join('\n  '),
  }
}

/* ── the mocks ───────────────────────────────────────────────────────────── */

function doc(parts, w = W, h = H) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="Noto Sans JP">
  ${parts.join('\n  ')}
</svg>
`
}

const dim = (w = W, h = H) => rect(0, 0, w, h, { fill: C.ink, opacity: 0.62 })

/** The band the notch and the status bar take, and the hairline just under it. */
function notchBand(x0, w) {
  return [
    rect(x0, 0, w, SAFE_TOP, { fill: 'rgba(246,244,238,0.09)' }),
    rect(x0, SAFE_TOP, w, 2, { fill: 'rgba(238,90,60,0.3)' }),
    txt(x0 + 12, 8, 'ノッチ／ステータスバー 0–59', {
      size: 11,
      fill: 'rgba(246,244,238,0.45)',
    }),
  ].join('\n  ')
}

function build() {
  mkdirSync(OUT, { recursive: true })
  const files = {}

  const big = sheet()
  files['palm-room-code-sheet'] = doc([screen('wait'), dim(), big.svg])
  files['palm-room-code-copied'] = doc([screen('wait'), dim(), sheet({ copied: true }).svg])
  files['palm-room-code-wait'] = doc([screen('wait')])
  files['palm-room-code-select'] = doc([screen('select')])

  // 360x640: a step down in the plate and the QR, and no bottom inset (this is
  // the small-Android frame, not the notched one).
  const small = sheet({ w: 360, h: 640, plate: 184, qrSize: 144, safeBottom: 0 })
  files['palm-room-code-sheet-360'] = doc(
    [
      rect(0, 0, 360, 640, { fill: C.ink }),
      topBar('wait', 360),
      dim(360, 640),
      small.svg,
    ],
    360,
    640,
  )

  // The one thing about the code that cannot be seen: its hit area, at 4x.
  files['palm-code-cue'] = doc(
    [
      rect(0, 0, W, 170, { fill: C.ink }),
      `<g transform="translate(0,${SAFE_TOP})">`,
      topBar('wait'),
      rect(24 - HIT_X, BAR_TOP - HIT_Y, CODE_W + HIT_X * 2, 13 * 1.448 + HIT_Y * 2, {
        r: 4,
        fill: 'none',
        stroke: 'rgba(238,90,60,0.55)',
        width: 1,
        dash: '3 3',
      }),
      '</g>',
      txt(24, SAFE_TOP + BAR_TOP + 26 + 13 * 1.448 + 8, 'タップ領域 48×44（見えない）', {
        size: 11,
        fill: 'rgba(246,244,238,0.5)',
      }),
    ],
    W,
    170,
  )

  // The notch: what the top of every screen does today, and what it should do.
  files['palm-safe-top'] = doc(
    [
      rect(0, 0, 780, 300, { fill: C.ink }),
      notchBand(0, 390),
      notchBand(390, 390),
      topBar('wait'),
      `<g transform="translate(390,0)">`,
      topBar('wait', 390, sy(BAR_TOP)),
      '</g>',
      rect(389, 0, 1, 200, { fill: 'rgba(246,244,238,0.12)' }),
      txt(24, 210, 'いま', { size: 12, fill: 'rgba(246,244,238,0.85)' }),
      txt(24, 230, '上段 y30 がノッチの帯 0–59 にかかる', { size: 11, fill: C.muted }),
      txt(414, 210, '案', { size: 12, fill: 'rgba(246,244,238,0.85)' }),
      txt(414, 230, `上段 y${round(sy(BAR_TOP))} — 帯 59 の 30 下`, { size: 11, fill: C.muted }),
      txt(390, 268, '--safe-top = env(safe-area-inset-top, 0px) ／ ノッチのない端末は 0 で、いまと同じ', {
        size: 11,
        fill: 'rgba(246,244,238,0.45)',
        anchor: 'middle',
      }),
    ],
    780,
    300,
  )

  for (const [name, svg] of Object.entries(files)) writeFileSync(`${OUT}/${name}.svg`, svg)
  const modules = QRCode.create(URL, { errorCorrectionLevel: 'M' }).modules.size
  console.log(Object.keys(files).join(' '))
  for (const [name, s] of [
    ['390x844', big],
    ['360x640', small],
  ]) {
    const q = name === '360x640' ? 144 : 168
    const p = name === '360x640' ? 184 : 216
    console.log(
      `${name}: sheet top ${round(s.top)} / height ${round(s.height)}; quiet zone ${round((p - q) / 2 / (q / modules), 2)} modules (${round(q / modules, 2)}px each)`,
    )
  }
}

build()
