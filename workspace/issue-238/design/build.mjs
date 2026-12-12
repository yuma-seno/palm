// Builds the dealer-board mock-ups for yuma-seno/palm#238.
//
// The numbers are the app's own: DW/DH 844x390 (screens/Dealer.tsx), the ink and
// paper of app.css, and a real QR for a room address. Every line of type is
// placed by the baseline its CSS `top` puts it on — `top + 0.88 x size`, the
// ascent the design's font reports — so the file draws the same in every
// renderer rather than depending on one's reading of `dominant-baseline`.
import QRCode from '/home/runner/work/palm/palm/node_modules/qrcode/lib/index.js'
import { writeFileSync } from 'node:fs'

const DW = 844
const DH = 390

const INK = '#070708' // --bg-950 墨
const PAPER = '#f6f4ee' // --fg 紙
const MUTED = '#9a999e' // --muted 灰
const ON_PAPER = '#161618' // --ink-on-paper
const QUIET_FILL = 'rgba(246,244,238,0.05)'
const QUIET_EDGE = 'rgba(246,244,238,0.12)'
const FG64 = 'rgba(246,244,238,0.64)'
const FG50 = 'rgba(246,244,238,0.50)'

const FONT = "'Noto Sans CJK JP','Noto Sans JP',sans-serif"
/** The em box's top to the baseline, for the font the design is set in. */
const ASCENT = 0.88

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const n = (v) => (Math.round(v * 100) / 100).toString()

/** A line of type placed by its em-box top, the way a CSS `top` places it. */
const text = (x, top, body, { size, weight = 400, fill = PAPER, track = '0', anchor = 'start' } = {}) =>
  `<text x="${x}" y="${n(top + ASCENT * size)}" font-family="${FONT}" font-size="${size}" font-weight="${weight}" letter-spacing="${track}" fill="${fill}"${anchor === 'start' ? '' : ` text-anchor="${anchor}"`}>${esc(body)}</text>`

/** A button's label: centred on the pill, its cap carried on the middle line. */
const label = (x, centreY, body, { size, weight = 600, fill = PAPER, track = '0.04em' } = {}) =>
  `<text x="${x}" y="${n(centreY + 0.36 * size)}" font-family="${FONT}" font-size="${size}" font-weight="${weight}" letter-spacing="${track}" fill="${fill}" text-anchor="middle">${esc(body)}</text>`

/** The plate a room code is drawn on: white card, ink code, as `ui/Qr.tsx` draws it. */
function qr(x, y, code) {
  const matrix = QRCode.create('https://palm.poker/r/7QF2', { errorCorrectionLevel: 'M' })
  const m = matrix.modules.size
  const s = code / m
  const runs = []
  for (let row = 0; row < m; row += 1) {
    let start = null
    for (let col = 0; col <= m; col += 1) {
      const on = col < m && matrix.modules.data[row * m + col] === 1
      if (on && start === null) start = col
      if (!on && start !== null) {
        runs.push(
          `<rect x="${n(start * s)}" y="${n(row * s)}" width="${n((col - start) * s)}" height="${n(s)}"/>`,
        )
        start = null
      }
    }
  }
  return `  <g transform="translate(${x} ${y})" fill="${ON_PAPER}">\n${runs.map((r) => `    ${r}`).join('\n')}\n  </g>`
}

const svg = (title, note, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${DW} ${DH}" role="img" aria-label="${esc(title)}">
<title>${esc(title)}</title>
<!--
${note}
-->
<rect width="${DW}" height="${DH}" fill="${INK}"/>
${body}
</svg>
`

/* ------------------------------------------------------------------ state A --
   The wait, back from a hand the room could not deal again. Everything the
   shipped wait draws stays where it was — 参加コード, the four characters, the
   QR, the quiet 配る — and the one line of instruction under the code becomes
   the two lines the phone's wait carries: how many are seated, and what it takes
   to deal. The two strings are `screens/SeatWait.tsx`'s own. */

const WAIT_CODE = 122
const WAIT_BAND = 14
const PLATE = WAIT_CODE + WAIT_BAND * 2 // 150, as `qrCard` reads

const waitOne = `  <!-- 参加コード: the app's top 70, size 9.5, 600, tracking 0.2em, grey 50 -->
${text(120, 70, '参加コード', { size: 9.5, weight: 600, track: '0.2em', fill: FG50 })}
  <!-- the room's code: top 110, size 64, weight 300, tracking 0.18em, paper -->
${text(118, 110, '7QF2', { size: 64, weight: 300, track: '0.18em' })}
  <!-- the board's reason for being here, and the phone's own words for it -->
${text(120, 190, '1人が着席', { size: 15, weight: 500, fill: FG64 })}
${text(120, 214, '2 人からはじめられます', { size: 11, fill: MUTED })}
  <!-- the QR plate: 574,112, 150 square, radius 18, 14 of band round 122 of code -->
<rect x="574" y="112" width="${PLATE}" height="${PLATE}" rx="18" fill="${PAPER}"/>
${qr(574 + WAIT_BAND, 112 + WAIT_BAND, WAIT_CODE)}
  <!-- 配る in its quiet state: the same pill, with nothing to deal yet -->
<rect x="120" y="246" width="200" height="50" rx="25" fill="${QUIET_FILL}" stroke="${QUIET_EDGE}"/>
${label(220, 271, '配る', { size: 15, fill: FG50 })}
  <!-- 解散: the board's way out, in the top corner it already sits in -->
${text(824, 14, '解散', { size: 13, fill: FG50, anchor: 'end' })}
`

/* ------------------------------------------------------------------ state B --
   The table is gone: closed by the dealer, or closed under the dealer by the
   room's own clock. Nothing is drawn that belongs to a hand, a code or a seat —
   one line says what happened, one says where a table comes from next, and the
   only press left is home. */

const closed = `  <!-- the player's own words for this (screens/RoomClosed.tsx), at board size -->
${text(422, 118, '卓がお開きになりました', { size: 30, weight: 500, track: '0.04em', anchor: 'middle' })}
${text(422, 168, '新しい卓はホームから立てられます', { size: 12, fill: MUTED, anchor: 'middle' })}
  <!-- the one press left: paper, because nothing else on the board is lit -->
<rect x="302" y="226" width="240" height="52" rx="26" fill="${PAPER}"/>
${label(422, 252, 'ホームへ', { size: 17, fill: ON_PAPER })}
`

writeFileSync(
  '/tmp/atomaton-workspace/design/dealer-wait-one-player.svg',
  svg(
    'ディーラーの盤面が待ち受けに戻った状態（プレイヤーが1人）',
    `        dealer-wait-one-player — yuma-seno/palm#238, state A
        The board a room with a dealer shows once fewer than two players can be
        dealt to. Drawn at the app's own 844x390 board box; the type is the
        app's own sizes, weights and colours, so every number here is the number
        screens/Dealer.tsx would carry.`,
    waitOne,
  ),
)
writeFileSync(
  '/tmp/atomaton-workspace/design/dealer-closed.svg',
  svg(
    '卓がお開きになったディーラーの盤面',
    `        dealer-closed — yuma-seno/palm#238, state B
        The board a room with a dealer shows once the table is gone. Same box,
        same type scale; no code and no hand, because neither is true any more.`,
    closed,
  ),
)
console.log('written')
