/* ================= screens v3 (the screen is a seat at the table) ================= */

const LINE_Y = 430

/** The hairline at the table edge (LiveEdge): accent on your turn, a quarter of it otherwise. */
function liveEdge(on) {
  let s = `<defs>
    <linearGradient id="edge" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="${C.accent}" stop-opacity="0"/>
      <stop offset="0.16" stop-color="${C.accent}" stop-opacity="${on ? 1 : 0.35}"/>
      <stop offset="0.84" stop-color="${C.accent}" stop-opacity="${on ? 1 : 0.35}"/>
      <stop offset="1" stop-color="${C.accent}" stop-opacity="0"/>
    </linearGradient>`
  if (on) {
    s += `<linearGradient id="edgeglow" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${C.ink}" stop-opacity="0.10"/>
      <stop offset="1" stop-color="${C.ink}" stop-opacity="0"/>
    </linearGradient>`
  }
  s += `</defs>` + rect(0, 0, 390, 2, 'url(#edge)')
  if (on) s += rect(0, 2, 390, 44, 'url(#edgeglow)')
  return s
}

function topRow({ dim = false } = {}) {
  return (
    text({ x: 24, y: 44, size: 11.5, weight: 600, tracking: '0.18em', fill: dim ? C.faint : C.muted, text: '7QF2' }) +
    text({ x: 366, y: 44, size: 10.5, weight: 500, fill: C.faint, anchor: 'end', text: '3番' })
  )
}

function stateWord({ label, on }) {
  return text({
    x: 195, y: 88, size: 12.5, weight: 600, tracking: '0.18em',
    fill: on ? C.accent : C.faint, anchor: 'middle', text: label,
  })
}

/** The line the chips meet: release at it to call, past it to raise. */
function callLine({ dim = false }) {
  const f = dim ? 0.45 : 1
  let s = line(24, LINE_Y, 366, LINE_Y, C.ink, 1, 0.13 * f, '4 6')
  s += line(354, LINE_Y, 366, LINE_Y, C.ink, 2, 0.4 * f)
  s += text({ x: 366, y: LINE_Y - 12, size: 11.5, weight: 500, fill: dim ? C.faint : C.muted, anchor: 'end', text: 'コール 250' })
  return s
}

/** What the held hand is likely to become, at the front beside the cards (OddsPanel). */
const ODDS = [
  ['フラッシュ', '2%'],
  ['ストレート', '8%'],
  ['スリーカード', '2%'],
  ['ツーペア', '5%'],
]
function oddsPanel() {
  return ODDS.map(([name, pct], i) =>
    text({ x: 322, y: 176 + i * 22, size: 10.5, weight: 400, fill: C.faint, anchor: 'end', text: name }) +
    text({ x: 366, y: 176 + i * 22, size: 10.5, weight: 500, fill: C.ink, anchor: 'end', text: pct })
  ).join('')
}

/**
 * 05–08. The screen's height is the table's depth: the hand at the front (the
 * side that faces the middle of the table), the action in the middle, and what
 * the seat owns — stack, bet, button — at the back under the thumb.
 */
function tableScreen({
  status = 'あなたの番', live = true, dim = false, chipsY = 656,
  carry = null, bet = null, btn = false, peek = false,
}) {
  let s = head(390, 844)
  s += liveEdge(live)
  s += topRow({ dim })
  if (!peek) s += stateWord({ label: status, on: live })

  // the front: the two cards, face down until pressed
  if (!peek) {
    s += backCardClipped({ x: 24, y: 118, w: 96, rot: -5, id: 'h1' })
    s += backCardClipped({ x: 88, y: 110, w: 96, rot: 4, id: 'h2' })
  }

  // the middle: the call line and, while chips are carried, the amount above them
  s += callLine({ dim })
  if (carry) {
    s += text({ x: 195, y: 322, size: 32, weight: 300, tracking: '-0.03em', anchor: 'middle', text: carry.amount })
    s += text({ x: 195, y: 350, size: 10, weight: 500, fill: C.faint, anchor: 'middle', text: carry.multiple })
  }
  s += `<g opacity="${dim || carry ? 0.35 : 1}">${chipStack({ x: 195, y: chipsY, w: 66, count: 3 })}</g>`

  // the back: what the seat owns
  if (bet) {
    const o = carry ? 0.45 : dim ? 0.6 : 1
    s += `<g opacity="${o}">`
    s += text({ x: 24, y: 662, size: 9.5, weight: 600, tracking: '0.14em', fill: C.faint, text: 'ベット' })
    s += text({ x: 62, y: 662, size: 18, weight: 400, text: bet })
    s += `</g>`
  }
  if (btn) {
    s += rect(330, 646, 36, 19, C.paper, 9.5)
    s += text({ x: 348, y: 659, size: 9, weight: 700, tracking: '0.08em', fill: C.ground, anchor: 'middle', text: 'BTN' })
  }
  s += text({ x: 195, y: 778, size: 92, weight: 300, tracking: '-0.04em', anchor: 'middle', text: '1,250' })

  if (peek) {
    s += rect(0, 0, 390, 844, '#08080A', 0, 'fill-opacity="0.26"')
    s += faceCard({ x: 20, y: 132, w: 112, rank: 'A', suit: 's', rot: -8 })
    s += faceCard({ x: 92, y: 126, w: 112, rank: 'K', suit: 'h', rot: 6 })
    s += oddsPanel()
  }
  return s
}

write('palm-table.svg', tableScreen({ bet: '250', btn: true }))
write('palm-table-raise.svg', tableScreen({
  chipsY: 400, carry: { amount: '750', multiple: 'ポットの 1.5 倍' }, bet: '250',
}))
write('palm-table-peek.svg', tableScreen({ bet: '250', btn: true, peek: true }))
write('palm-table-wait.svg', tableScreen({ status: '2番の番', live: false, dim: true, bet: '250' }))

/* ---------------- 02 join ---------------- */
{
  let s = head(390, 844)
  s += `<defs>
    <linearGradient id="scan" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${C.ink}" stop-opacity="0"/>
      <stop offset="0.5" stop-color="${C.ink}" stop-opacity="0.10"/>
      <stop offset="1" stop-color="${C.ink}" stop-opacity="0"/>
    </linearGradient>
  </defs>`
  s += text({ x: 195, y: 128, size: 13, weight: 500, fill: C.muted, anchor: 'middle', text: '友達の卓の QR を枠に入れる' })
  const fx = 74, fy = 224, fs = 242
  const corner = (x, y, sx, sy) =>
    `<path d="M${x} ${y + sy * 26} V${y} H${x + sx * 26}" fill="none" stroke="${C.paper}" stroke-opacity="0.55" stroke-width="2.5"/>`
  s += rect(fx, fy, fs, fs, 'none', 20, `stroke="${C.ink}" stroke-opacity="0.10"`)
  s += corner(fx, fy, 1, 1) + corner(fx + fs, fy, -1, 1) + corner(fx, fy + fs, 1, -1) + corner(fx + fs, fy + fs, -1, -1)
  s += rect(fx + 8, 316, fs - 16, 56, 'url(#scan)')
  s += line(fx + 8, 344, fx + fs - 8, 344, C.ink, 1.5, 0.85)
  s += rect(95, 664, 200, 48, 'none', 24, `stroke="${C.ink}" stroke-opacity="0.28"`)
  s += text({ x: 195, y: 694, size: 13, weight: 500, anchor: 'middle', text: 'コードを手入力' })
  s += `<g stroke="${C.ink}" stroke-opacity="0.6" stroke-width="1.8" stroke-linecap="round">
    <path d="M340 70 l14 14"/><path d="M354 70 l-14 14"/>
  </g>`
  write('palm-join.svg', s)
}

/* ---------------- 04 seated: the seat ring, no deal button ---------------- */
{
  let s = head(390, 844)
  s += liveEdge(false)
  s += topRow({})
  const cx = 195, cy = 340, r = 118
  s += `<circle cx="${cx}" cy="${cy}" r="58" fill="${C.surf}" stroke="${C.ink}" stroke-opacity="0.05"/>`
  const angleOf = { 3: 90, 4: 150, 5: 210, 6: 270, 1: 330, 2: 30 }
  const taken = { 1: true, 3: true }
  for (const seat of [1, 2, 3, 4, 5, 6]) {
    const a = (angleOf[seat] * Math.PI) / 180
    const x = cx + r * Math.cos(a), y = cy + r * Math.sin(a)
    const you = seat === 3
    if (taken[seat]) {
      s += `<circle cx="${x}" cy="${y}" r="${you ? 15 : 13}" fill="${C.paper}"${you ? ` stroke="${C.accent}" stroke-width="2"` : ''}/>`
      s += text({ x, y: y + 4, size: 10.5, weight: 700, fill: C.cardInk, anchor: 'middle', text: String(seat) })
    } else {
      s += `<circle cx="${x}" cy="${y}" r="13" fill="none" stroke="${C.ink}" stroke-opacity="0.18"/>`
      s += text({ x, y: y + 4, size: 10.5, weight: 500, fill: C.faint, anchor: 'middle', text: String(seat) })
    }
  }
  s += text({ x: 195, y: 540, size: 15, weight: 500, anchor: 'middle', text: '3番に着席しました' })
  s += text({ x: 195, y: 576, size: 12, weight: 400, fill: C.muted, anchor: 'middle', text: 'ディーラーがはじめるのを待っています' })
  s += text({ x: 195, y: 610, size: 11, weight: 500, fill: C.faint, anchor: 'middle', text: '2人が着席' })
  s += text({ x: 24, y: 800, size: 12, weight: 500, fill: C.muted, text: '退出する' })
  write('palm-wait.svg', s)
}

/* ---------------- 09 showdown ---------------- */
{
  let s = head(390, 844)
  s += liveEdge(false)
  s += topRow({})
  s += faceCard({ x: 94, y: 132, w: 112, rank: 'A', suit: 'h', rot: -7 })
  s += faceCard({ x: 184, y: 126, w: 112, rank: 'K', suit: 'h', rot: 6 })
  s += text({ x: 195, y: 366, size: 16, weight: 500, anchor: 'middle', text: 'フラッシュ' })
  s += text({ x: 195, y: 438, size: 56, weight: 300, tracking: '-0.03em', fill: C.accent, anchor: 'middle', text: '+375' })
  s += chipStack({ x: 195, y: 640, w: 62, count: 3 })
  s += text({ x: 195, y: 748, size: 64, weight: 300, tracking: '-0.04em', anchor: 'middle', text: '1,875' })
  s += text({ x: 195, y: 806, size: 12, weight: 500, fill: C.muted, anchor: 'middle', text: '退室する' })
  write('palm-showdown.svg', s)
}

/* ---------------- 10–11 dealer: the table's centre, landscape ---------------- */
const DW = 844, DH = 390

function dealerWait() {
  let s = head(DW, DH)
  s += text({ x: 32, y: 44, size: 9.5, weight: 600, tracking: '0.2em', fill: C.faint, text: '参加コード' })
  s += text({ x: 30, y: 102, size: 52, weight: 300, tracking: '0.18em', text: '7QF2' })
  s += text({ x: 32, y: 138, size: 11, weight: 400, fill: C.muted, text: 'QR か、この4文字で参加' })
  s += rect(596, 64, 150, 150, C.paper, 18)
  s += qrGlyph({ x: 610, y: 78, s: 122, fg: C.cardInk, bg: C.paper })
  s += text({ x: 671, y: 242, size: 10, weight: 500, fill: C.faint, anchor: 'middle', text: 'QR で参加' })
  s += text({ x: 812, y: 44, size: 12, weight: 500, fill: C.muted, anchor: 'end', text: '解散' })
  s += pill({ x: 322, y: 306, w: 200, h: 50, label: '配る', kind: 'primary', size: 15, weight: 600 })
  return s
}

function dealerHand() {
  let s = head(DW, DH)
  s += text({ x: 32, y: 44, size: 12, weight: 600, tracking: '0.18em', fill: C.ink, text: '7QF2' })
  s += rect(756, 24, 56, 56, C.paper, 7)
  s += qrGlyph({ x: 762, y: 30, s: 44, fg: C.cardInk, bg: C.paper })
  s += text({ x: 812, y: 366, size: 12, weight: 500, fill: C.muted, anchor: 'end', text: '解散' })

  s += text({ x: 422, y: 62, size: 10, weight: 600, tracking: '0.18em', fill: C.faint, anchor: 'middle', text: 'ポット' })
  s += text({ x: 422, y: 118, size: 48, weight: 300, tracking: '-0.03em', fill: C.accent, anchor: 'middle', text: '1,250' })

  const cw = 86, gap = 8, x0 = 422 - (5 * cw + 4 * gap) / 2, by = 150
  const board = [['Q', 'h'], ['9', 'h'], ['3', 'h'], null, null]
  board.forEach((c, i) => {
    const x = x0 + i * (cw + gap)
    if (c) s += faceCard({ x, y: by, w: cw, rank: c[0], suit: c[1] })
    else s += rect(x, by, cw, cw * 1.44, 'none', 8, `stroke="${C.ink}" stroke-opacity="0.10"`)
  })
  return s
}

write('palm-dealer-wait.svg', dealerWait())
write('palm-dealer.svg', dealerHand())
