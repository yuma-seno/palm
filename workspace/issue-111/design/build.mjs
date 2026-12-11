// Design direction for Palm Poker (issue #111).
// Generates the SVG deliverables; the SVGs are the work, the PNGs are rendered from them.
import fs from 'node:fs'
import path from 'node:path'

const OUT = '/tmp/atomaton-workspace/design/out'
fs.mkdirSync(OUT, { recursive: true })

const C = {
  ground: '#070708',
  surf: '#121214',
  surf2: '#1C1C1F',
  paper: '#F6F4EE',
  ink: '#F2F0EA',
  muted: '#9A999E',
  faint: '#7A7A80',
  accent: '#EE5A3C',
  cardInk: '#161618',
  subOnPaper: '#55545A',
}
const FONT = 'Palm'

// The advance the font really gives each character of the names that carry an i,
// measured from NotoSansJP-VF.otf: an i placed by eye lands off the name.
const ADV = {"3":0.521,"V":0.532,"P":0.598,"I":0.257,"F":0.518,"R":0.589,"勝":1,"率":1,"A":0.574,"T":0.573,"S":0.569,"-":0.324,"B":0.632,"E":0.562,"W":0.842,"D":0.661,"ア":1,"グ":1,"レ":1,"ッ":1,"シ":1,"ョ":1,"ン":1,"ス":1,"ト":1,"リ":1,"ー":1,"別":1,"フ":1,"ォ":1,"ル":1,"ド":1}
const WM = (str, size) => [...str].reduce((n, ch) => n + (ADV[ch] ?? 1) * size, 0)

// The card shadow, the only shadow in the system (rule 3), and the one filter.
const defsHatch = `<defs>
  <filter id="cardshadow" x="-20%" y="-20%" width="140%" height="140%">
    <feDropShadow dx="0" dy="2" stdDeviation="5" flood-color="#000000" flood-opacity="0.55"/>
  </filter>
</defs>`

/** The one filled button shape: paper for the action that commits, surface for the rest. */
function pill({ x, y, w, h, label, kind = 'quiet', size = 14, weight = 500 }) {
  const half = h / 2
  if (kind === 'primary') {
    return rect(x, y, w, h, C.paper, half) +
      text({ x: x + w / 2, y: y + half + size * 0.36, size, weight, fill: C.cardInk, anchor: 'middle', text: label })
  }
  return rect(x, y, w, h, C.surf, half, `stroke="${C.ink}" stroke-opacity="0.14" stroke-width="1"`) +
    text({ x: x + w / 2, y: y + half + size * 0.36, size, weight, fill: C.ink, anchor: 'middle', text: label })
}

// The mark: the app's own card, folded corner in the accent, spade in the middle.
const WORDMARK = `<path d="M12 22 a12 12 0 0 1 12 -12 h32 l24 24 v54 a12 12 0 0 1 -12 12 h-44 a12 12 0 0 1 -12 -12 Z" fill="#F6F4EE"/>
    <path d="M56 10 l24 24 h-14 a10 10 0 0 1 -10 -10 Z" fill="#EE5A3C"/>
    <g transform="translate(31 46) scale(0.34)"><path d="M50 8 C46 34 17 47 17 64 c0 11 8 19 18 19 3 0 6-1 8-3 l-5 16 h24 l-5-16 c2 2 5 3 8 3 10 0 18-8 18-19 0-17-29-30-33-56Z" fill="#161618"/></g>`
function mark({ x = 24, y = 38, s = 0.28 }) {
  return `<g transform="translate(${x} ${y}) scale(${s})">${WORDMARK}</g>`
}

// The QR glyph, drawn once on an 88 box and scaled.
const QR = `<rect x="0" y="0" width="88" height="88" rx="8.8" fill="#F6F4EE" /><rect x="4.190476190476191" y="4.190476190476191" width="29.333333333333336" height="29.333333333333336" rx="3.352380952380953" fill="#161618"/><rect x="8.380952380952381" y="8.380952380952381" width="20.952380952380953" height="20.952380952380953" fill="#F6F4EE"/><rect x="12.571428571428573" y="12.571428571428573" width="12.571428571428573" height="12.571428571428573" fill="#161618"/><rect x="54.47619047619048" y="4.190476190476191" width="29.333333333333336" height="29.333333333333336" rx="3.352380952380953" fill="#161618"/><rect x="58.66666666666667" y="8.380952380952381" width="20.952380952380953" height="20.952380952380953" fill="#F6F4EE"/><rect x="62.85714285714286" y="12.571428571428573" width="12.571428571428573" height="12.571428571428573" fill="#161618"/><rect x="4.190476190476191" y="54.47619047619048" width="29.333333333333336" height="29.333333333333336" rx="3.352380952380953" fill="#161618"/><rect x="8.380952380952381" y="58.66666666666667" width="20.952380952380953" height="20.952380952380953" fill="#F6F4EE"/><rect x="12.571428571428573" y="62.85714285714286" width="12.571428571428573" height="12.571428571428573" fill="#161618"/><rect x="37.714285714285715" y="8.380952380952381" width="4.190476190476191" height="4.190476190476191" fill="#161618"/><rect x="46.095238095238095" y="16.761904761904763" width="4.190476190476191" height="4.190476190476191" fill="#161618"/><rect x="37.714285714285715" y="25.142857142857146" width="4.190476190476191" height="4.190476190476191" fill="#161618"/><rect x="8.380952380952381" y="37.714285714285715" width="4.190476190476191" height="4.190476190476191" fill="#161618"/><rect x="16.761904761904763" y="46.095238095238095" width="4.190476190476191" height="4.190476190476191" fill="#161618"/><rect x="25.142857142857146" y="37.714285714285715" width="4.190476190476191" height="4.190476190476191" fill="#161618"/><rect x="37.714285714285715" y="37.714285714285715" width="4.190476190476191" height="4.190476190476191" fill="#161618"/><rect x="46.095238095238095" y="46.095238095238095" width="4.190476190476191" height="4.190476190476191" fill="#161618"/><rect x="54.47619047619048" y="37.714285714285715" width="4.190476190476191" height="4.190476190476191" fill="#161618"/><rect x="62.85714285714286" y="46.095238095238095" width="4.190476190476191" height="4.190476190476191" fill="#161618"/><rect x="71.23809523809524" y="54.47619047619048" width="4.190476190476191" height="4.190476190476191" fill="#161618"/><rect x="54.47619047619048" y="54.47619047619048" width="4.190476190476191" height="4.190476190476191" fill="#161618"/><rect x="71.23809523809524" y="71.23809523809524" width="4.190476190476191" height="4.190476190476191" fill="#161618"/><rect x="46.095238095238095" y="62.85714285714286" width="4.190476190476191" height="4.190476190476191" fill="#161618"/><rect x="62.85714285714286" y="62.85714285714286" width="4.190476190476191" height="4.190476190476191" fill="#161618"/><rect x="37.714285714285715" y="71.23809523809524" width="4.190476190476191" height="4.190476190476191" fill="#161618"/><rect x="79.61904761904762" y="12.571428571428573" width="4.190476190476191" height="4.190476190476191" fill="#161618"/><rect x="50.28571428571429" y="75.42857142857143" width="4.190476190476191" height="4.190476190476191" fill="#161618"/><rect x="75.42857142857143" y="37.714285714285715" width="4.190476190476191" height="4.190476190476191" fill="#161618"/><rect x="29.333333333333336" y="54.47619047619048" width="4.190476190476191" height="4.190476190476191" fill="#161618"/><rect x="54.47619047619048" y="25.142857142857146" width="4.190476190476191" height="4.190476190476191" fill="#161618"/>`
function qrGlyph({ x, y, s = 88 }) {
  return `<g transform="translate(${x} ${y}) scale(${s / 88})">${QR}</g>`
}

const head = (w, h) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><style>__FONT__</style>${defsHatch}${rect(0, 0, w, h, C.ground)}`

function write(name, body) {
  fs.writeFileSync(path.join(OUT, name), body + '</svg>\n')
}

const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function text(o) {
  const {
    x, y, size = 13, weight = 400, fill = C.ink, anchor = 'start',
    tracking, text: t, opacity,
  } = o
  return `<text x="${x}" y="${y}" font-family="${FONT}, 'Noto Sans JP', sans-serif" font-size="${size}" font-weight="${weight}" fill="${fill}"${anchor !== 'start' ? ` text-anchor="${anchor}"` : ''}${tracking !== undefined ? ` letter-spacing="${tracking}"` : ''}${opacity !== undefined ? ` fill-opacity="${opacity}"` : ''}>${esc(t)}</text>`
}

const rect = (x, y, w, h, fill, r = 0, extra = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}"${r ? ` rx="${r}"` : ''} fill="${fill}" ${extra}/>`

const line = (x1, y1, x2, y2, stroke, w = 1, opacity = 1, dash) =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${w}" stroke-opacity="${opacity}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`

// The suit pips, from the repo's own geometry (src/ui/Card.tsx, drawn in a 100 box).
const SUIT = {
  s: 'M50 8 C46 34 17 47 17 64 c0 11 8 19 18 19 3 0 6-1 8-3 l-5 16 h24 l-5-16 c2 2 5 3 8 3 10 0 18-8 18-19 0-17-29-30-33-56Z',
  h: 'M50 92 C20 69 8 53 8 35 8 20 19 9 32 9 c9 0 15 4 18 11 3-7 9-11 18-11 13 0 24 11 24 26 0 18-12 34-42 57Z',
  d: 'M50 6 L87 50 L50 94 L13 50Z',
}
function pip(suit, x, y, size, fill) {
  const s = size / 100
  if (suit === 'c') {
    return `<g transform="translate(${x} ${y}) scale(${s})" fill="${fill}"><circle cx="50" cy="31" r="17"/><circle cx="27" cy="60" r="17"/><circle cx="73" cy="60" r="17"/><path d="M42 62 l-6 32 h28 l-6-32 z"/></g>`
  }
  return `<path d="${SUIT[suit]}" transform="translate(${x} ${y}) scale(${s})" fill="${fill}"/>`
}
const RED = ['h', 'd']

function faceCard({ x, y, w, rank, suit, scaleX = 1 }) {
  const h = w * 1.44
  // The index sits at the bottom-right: the card is turned up from the top edge,
  // so the corner that clears the table first is that one, and it is the corner
  // the thumb does not cover.
  const c = RED.includes(suit) ? C.accent : C.cardInk
  const bx = x + w * 0.85
  const by = y + h - w * 0.50
  const face = `${text({ x: bx, y: by, size: w * 0.30, weight: 700, fill: c, anchor: 'end', text: rank, tracking: '-0.03em' })}
    ${pip(suit, x + w * 0.65, by + w * 0.07, w * 0.22, c)}`
  const card = rect(x, y, w, h, C.paper, w * 0.115, 'filter="url(#cardshadow)"')
  if (scaleX === 1) return card + face
  // Mid-turn: the card narrows toward its spine and shows a lit edge where the
  // face has come up off the table.
  const cx = x + w / 2
  return `<g transform="translate(${cx} 0) scale(${scaleX} 1) translate(${-cx} 0)">
    ${card}${face}
    ${rect(x, y, w * 0.04, h, C.ink, w * 0.02, 'fill-opacity="0.55"')}
  </g>`
}

// clip is per file; define in defs with the card rect coords via a symbol is awkward,
// so a card back simply clips with its own rect.
function backCardClipped({ x, y, w, id }) {
  const h = w * 1.44
  return `<g>
    <defs><clipPath id="${id}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${w * 0.115}"/></clipPath></defs>
    ${rect(x, y, w, h, C.paper, w * 0.115, 'filter="url(#cardshadow)"')}
    ${rect(x + w * 0.075, y + w * 0.075, w * 0.85, h - w * 0.15, 'none', w * 0.055, `stroke="${C.ground}" stroke-opacity="0.20" stroke-width="1.2"`)}
    <g transform="translate(${x + w * 0.5 - w * 0.15} ${y + h * 0.5 - w * 0.18}) scale(${(w * 0.3) / 100})"><path d="${SUIT.s}" fill="${C.ground}" fill-opacity="0.20"/></g>
  </g>`
}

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
  s += `</defs>` + rect(0, 0, 390, 3, 'url(#edge)')
  if (on) s += rect(0, 3, 390, 46, 'url(#edgeglow)')
  return s
}

function topRow({ dim = false, seat = '3番' } = {}) {
  return (
    text({ x: 24, y: 48, size: 14, weight: 600, tracking: '0.16em', fill: dim ? C.faint : C.muted, text: '7QF2' }) +
    text({ x: 195, y: 48, size: 13, weight: 500, fill: C.faint, anchor: 'middle', text: '2 / 5 · アンティ 5' }) +
    text({ x: 366, y: 48, size: 14, weight: 500, fill: C.faint, anchor: 'end', text: seat })
  )
}

/** Whose turn it is: the whole table reads it, so it sits in the far band. */
function stateWord({ label, on }) {
  return text({
    x: 195, y: 100, size: 20, weight: 600, tracking: '0.14em',
    fill: on ? C.accent : C.faint, anchor: 'middle', text: label,
  })
}

/** Your seat's position. The button is the one mark on the felt that is filled. */
function badge({ x = 24, y = 66, w = 92, h = 48, label, btn = false }) {
  if (btn) {
    return rect(x, y, w, h, C.accent, h / 2) +
      text({ x: x + w / 2, y: y + h / 2 + 7.5, size: 20, weight: 700, tracking: '0.04em', fill: C.ground, anchor: 'middle', text: label })
  }
  return rect(x, y, w, h, 'none', h / 2, `stroke="${C.ink}" stroke-opacity="0.24" stroke-width="2"`) +
    text({ x: x + w / 2, y: y + h / 2 + 7.5, size: 20, weight: 600, fill: C.muted, anchor: 'middle', text: label })
}

// Numbers grow; the band does not. Above a hundred thousand a figure is written
// in 万 so that it stays four or five characters (125,000 -> 12.5万).
const fmt = (n) =>
  n >= 100000 ? `${(n / 10000).toFixed(n % 10000 === 0 ? 0 : 1)}万` : n.toLocaleString('en-US')

// Width in em: a digit is 0.5, a separator 0.26, a full-width character 1.0.
const W = (str, size) =>
  [...str].reduce((n, ch) => n + (/[０-９]/.test(ch) || /[^\x00-\x7F]/.test(ch) ? 1 : ch === ',' || ch === '.' ? 0.26 : /[A-Za-z]/.test(ch) ? 0.62 : 0.5) * size, 0)

// The bet and the stack share one line, so they step down together until the pair
// fits the 342px band with 20px between them. 132/60 is the full size.
const SCALE = [[132, 60], [112, 52], [96, 44], [82, 38], [70, 32], [60, 28]]
function numSizes(bet, stack) {
  for (const [b, s] of SCALE) if (W(bet, b) + W(stack, s) <= 322) return [b, s]
  return [56, 26]
}

/**
 * Ten seats around the table, numbered from the near one. The ring is read the
 * way you sit at it, so seat 3 is the bottom: the seat the table screens call
 * "3番" is the one nearest the bottom edge on every screen.
 */
/**
 * Seats around a table. The table is a stadium — straight sides, round ends — so the
 * seats follow a stadium outside it at an even distance, one at every tenth of the
 * perimeter. 3 is the near centre (the seat the table screens call 3番) and the
 * numbers run clockwise, the way a table's are numbered.
 */
function seatRing({ cx, cy, a, b, gap, r, taken = [], chosen = null, label = 11 }) {
  const A = a + gap, B = b + gap, L = A - B, arc = Math.PI * B
  const P = 4 * L + 2 * arc
  const at = (s) => {
    s = ((s % P) + P) % P
    if (s <= L) return [cx - s, cy + B]
    s -= L
    if (s <= arc) { const t = s / B; return [cx - L + B * Math.cos(Math.PI / 2 + t), cy + B * Math.sin(Math.PI / 2 + t)] }
    s -= arc
    if (s <= 2 * L) return [cx - L + s, cy - B]
    s -= 2 * L
    if (s <= arc) { const t = s / B; return [cx + L + B * Math.cos(-Math.PI / 2 + t), cy + B * Math.sin(-Math.PI / 2 + t)] }
    s -= arc
    return [cx + L - s, cy + B]
  }
  let out = ''
  for (let i = 0; i < 10; i++) {
    const n = ((2 + i) % 10) + 1
    const [x, y] = at((i * P) / 10)
    if (n === chosen) {
      out += `<circle cx="${x}" cy="${y}" r="${r + 8}" fill="none" stroke="${C.accent}" stroke-opacity="0.28"/>`
      out += `<circle cx="${x}" cy="${y}" r="${r}" fill="${C.accent}" fill-opacity="0.14" stroke="${C.accent}" stroke-width="${r >= 18 ? 2 : 1.5}"/>`
      out += text({ x, y: y + label * 0.4, size: label + (r >= 18 ? 2 : 0), weight: 700, fill: C.accent, anchor: 'middle', text: String(n) })
    } else if (taken.includes(n)) {
      out += `<circle cx="${x}" cy="${y}" r="${r}" fill="${C.surf2}"/>`
      out += text({ x, y: y + label * 0.36, size: label, weight: 600, fill: C.faint, anchor: 'middle', text: String(n) })
    } else {
      out += `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${C.ink}" stroke-opacity="0.20"/>`
      out += text({ x, y: y + label * 0.36, size: label, weight: 500, fill: C.muted, anchor: 'middle', text: String(n) })
    }
  }
  return out
}

/**
 * A rate, read against the band a good one sits in: the track is the whole
 * circle, the value is the arc from twelve o'clock, and the band's two edges are
 * white ticks crossing the ring and running past it.
 */
function ring({ cx, cy, r, w, value, band = null }) {
  const arc = (from, to, colour, opacity) => {
    const a0 = -Math.PI / 2 + from * 2 * Math.PI, a1 = -Math.PI / 2 + to * 2 * Math.PI
    const large = to - from > 0.5 ? 1 : 0
    return `<path d="M${cx + r * Math.cos(a0)} ${cy + r * Math.sin(a0)} A${r} ${r} 0 ${large} 1 ${cx + r * Math.cos(a1)} ${cy + r * Math.sin(a1)}" fill="none" stroke="${colour}" stroke-opacity="${opacity}" stroke-width="${w}" stroke-linecap="butt"/>`
  }
  let s = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${C.ink}" stroke-opacity="0.07" stroke-width="${w}"/>`
  if (value > 0.01) s += arc(0, value, C.ink, 1)
  if (band) {
    for (const b of band) {
      const a = -Math.PI / 2 + b * 2 * Math.PI
      const at = (rr) => [cx + rr * Math.cos(a), cy + rr * Math.sin(a)]
      const [ox, oy] = at(r + w / 2 + 2), [px, py] = at(r + w / 2 + 8)
      s += line(ox, oy, px, py, C.ink, 2, 0.9)
    }
  }
  return s
}

/**
 * One rate on a line: the bar is the value, and the ideal is marked with two white
 * ticks that run a little past the bar — the range is a fact about the scale, so
 * it is drawn on the scale rather than as a grey field under the value.
 */
function statBar({ x0, x1, y, value, band, colour = C.ink, h = 5 }) {
  let s = `<rect x="${x0}" y="${y}" width="${x1 - x0}" height="${h}" rx="${h / 2}" fill="${C.ink}" fill-opacity="0.07"/>`
  s += `<rect x="${x0}" y="${y}" width="${(x1 - x0) * value}" height="${h}" rx="${h / 2}" fill="${colour}"/>`
  if (band) {
    const filled = x0 + (x1 - x0) * value
    for (const b of band) {
      const x = x0 + (x1 - x0) * b
      s += line(x, y - 4, x, y + h + 4, C.ink, 2, 0.9)
      // over the value the paper line would vanish, so the tick cuts the bar instead
      if (x <= filled) s += line(x, y - 0.5, x, y + h + 0.5, C.ground, 2, 1)
    }
  }
  return s
}

/** The i beside a name: pressing it opens what the value counts and what a good one is. */
function info({ x, y, r = 7 }) {
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${C.ink}" stroke-opacity="0.34" stroke-width="1"/>`
    + text({ x, y: y + 3.2, size: 9.5, weight: 600, fill: C.muted, anchor: 'middle', text: 'i' })
}

/** The table from above: a rail, and the felt inside it. */
function tableTop({ cx, cy, w, h, r }) {
  const x = cx - w / 2, y = cy - h / 2
  return rect(x, y, w, h, '#0D0D10', r, `stroke="${C.ink}" stroke-opacity="0.12"`)
    + rect(x + 8, y + 8, w - 16, h - 16, 'none', Math.max(r - 8, 6), `stroke="${C.ink}" stroke-opacity="0.06"`)
}

/** Not installed yet: the one thing that earns the bottom edge of the home screen. */
function installBar({ y = 740 }) {
  return rect(24, y, 342, 68, C.surf, 22, `stroke="${C.ink}" stroke-opacity="0.10" stroke-width="1"`)
    + mark({ x: 38, y: y + 20, s: 0.27 })
    + text({ x: 78, y: y + 40, size: 14, weight: 500, text: 'ホーム画面に追加' })
    + pill({ x: 248, y: y + 15, w: 62, h: 38, label: '追加', kind: 'primary', size: 14, weight: 600 })
    + line(334, y + 29, 344, y + 39, C.faint, 1.5)
    + line(344, y + 29, 334, y + 39, C.faint, 1.5)
}

/**
 * The far band, at the top of the screen: the end of the table you sit opposite,
 * so every other seat reads it from across a big table. The bet is the largest
 * number on the screen for that reason; the stack sits beside it, still large.
 * Both step down together when the figures get long — see SCALE.
 */
function farBand({ bet, stack = fmt(1250), pos = null, dim = false }) {
  const o = dim ? 0.5 : 1
  const [bs, ss] = numSizes(bet, stack)
  let s = `<g opacity="${o}">`
  if (pos) s += badge(pos)
  s += text({ x: 24, y: 158, size: 15, weight: 600, tracking: '0.12em', fill: C.faint, text: 'ベット' })
  s += text({ x: 366, y: 158, size: 15, weight: 600, tracking: '0.12em', fill: C.faint, anchor: 'end', text: 'スタック' })
  s += text({ x: 26, y: 272, size: bs, weight: 300, fill: C.accent, text: bet })
  s += text({ x: 366, y: 272, size: ss, weight: 300, tracking: '-0.01em', anchor: 'end', text: stack })
  s += `</g>`
  return s
}

/** The action row at the thumb: fold, call, raise. Pressed, never dragged. */
function actionRow({ call = 'コール 5' } = {}) {
  const y = 470, h = 58, w = 108
  return pill({ x: 24, y, w, h, label: 'フォールド', kind: 'quiet', size: 15, weight: 500 })
    + pill({ x: 141, y, w, h, label: call, kind: 'primary', size: 17, weight: 600 })
    + pill({ x: 258, y, w, h, label: 'レイズ', kind: 'quiet', size: 16, weight: 500 })
}

/** The two hole cards, side by side at the thumb — never fanned, never overlapping. */
function hand({ y = 600, w = 150, face = false, shift = 0, cards = [['A', 'h'], ['K', 'h']] }) {
  // A hand, not a fan: two cards lying on each other with the left one on top,
  // so both bottom-right indices stay readable. Normally centred; the press that
  // lifts them slides the pair right, which is what makes room for the odds.
  const step = w - 44
  const x0 = (390 - (w + step)) / 2 + shift
  return cards
    .map(([rank, suit], i) => ({ rank, suit, x: x0 + i * step, i }))
    .reverse()
    .map(({ rank, suit, x, i }) =>
      face
        ? faceCard({ x, y, w, rank, suit })
        : backCardClipped({ x, y, w, id: `h${i}` }),
    )
    .join('')
}

/**
 * The hand's chance of ending at least this good, from a pair up. Cumulative, so
 * the list reads down: every row is "or better", and the last is the rarest.
 */
const RANKS = [
  ['ワンペア', '83%'], ['ツーペア', '39%'], ['スリーカード', '15%'], ['ストレート', '10%'],
  ['フラッシュ', '5.8%'], ['フルハウス', '2.8%'], ['フォーカード', '0.2%'],
]
function rankTable() {
  return RANKS.map(([name, p], i) =>
    text({ x: 24, y: 640 + i * 19, size: 10, weight: 400, fill: C.faint, text: name }) +
    text({ x: 114, y: 640 + i * 19, size: 10, weight: 500, fill: C.ink, anchor: 'end', text: p }),
  ).join('')
}

/**
 * The amount is chosen on a sheet that comes up over the near end of the table:
 * it carries its own surface, so the felt and the cards stay behind it and the
 * far end — the bet it is measured against — stays in view.
 */
function raiseSheet({ amount = '15', multiple = 'ベットの 3 倍', base = '15', label = 'レイズ' }) {
  let s = rect(0, 0, 390, 440, '#050506', 0, 'fill-opacity="0.42"')
  s += `<path d="M0 468 Q0 440 28 440 H362 Q390 440 390 468 V844 H0 Z" fill="${C.surf}"/>`
  s += line(28, 440.5, 362, 440.5, C.ink, 1, 0.10)
  s += rect(171, 458, 48, 5, C.ink, 2.5, 'fill-opacity="0.16"')

  const sy = 500, sh = 44, sw = 50
  ;[['−5', 24], ['−1', 82], ['+1', 258], ['+5', 316]].forEach(([l, x]) => {
    s += pill({ x, y: sy, w: sw, h: sh, label: l, kind: 'quiet', size: 15, weight: 500 })
  })
  s += text({ x: 195, y: 600, size: 82, weight: 300, tracking: '-0.03em', anchor: 'middle', text: amount })
  s += text({ x: 195, y: 636, size: 13, weight: 500, fill: C.faint, anchor: 'middle', text: `基準 ${base} · ${multiple}` })

  // The scale the amount is read on: 2x is the smallest raise, 3x is the reference
  // a raise starts at, 5x sits six tenths along, and the last tick is all-in.
  const ty = 676, x0 = 24, x1 = 366, knee = x0 + (x1 - x0) * 0.6, steps = 6, at = 2
  s += line(x0, ty, x1, ty, C.ink, 2, 0.10)
  for (let i = 0; i <= steps; i++) {
    const x = x0 + (i * (knee - x0)) / steps
    s += line(x, ty - 7, x, ty + 7, C.ink, 1, i === at ? 0.5 : 0.24)
  }
  s += line(x1, ty - 8, x1, ty + 8, C.ink, 1, 0.24)
  const thumb = x0 + (at * (knee - x0)) / steps
  s += `<circle cx="${thumb}" cy="${ty}" r="14" fill="${C.surf}"/>`
  s += `<circle cx="${thumb}" cy="${ty}" r="10" fill="${C.accent}"/>`
  ;[['2', x0, 'start'], ['3', thumb, 'middle'], ['4', x0 + (4 * (knee - x0)) / steps, 'middle'],
    ['5', knee, 'middle'], ['オールイン', x1, 'end']].forEach(([l, x, anchor]) => {
    s += text({ x, y: 704, size: 11, weight: l === '3' ? 600 : 500, fill: l === '3' ? C.ink : C.faint, anchor, text: l })
  })

  s += pill({ x: 24, y: 730, w: 252, h: 56, label: `${label} ${amount}`, kind: 'primary', size: 17, weight: 600 })
  s += pill({ x: 286, y: 730, w: 80, h: 56, label: '戻る', kind: 'quiet', size: 14, weight: 500 })
  return s
}

/**
 * 05–08. The screen's height is the table's depth, read from your seat: the top
 * is the far end, toward the middle of the table, where what the other seats
 * read sits — whose turn, the bet, the stack, the button. The middle is what you
 * can do. The bottom is your own end: the two cards, and every rank they can end in.
 */
function tableScreen({
  status = 'あなたの番', live = true, dim = false, bet = '5',
  pos = { label: 'BTN', w: 92, btn: true }, peek = false, sheet = null,
}) {
  let s = head(390, 844)
  s += liveEdge(live)
  s += topRow({ dim })
  if (!peek) s += stateWord({ label: status, on: live })
  s += farBand({ bet, pos, dim })
  s += actionRow()
  if (peek) {
    s += rect(0, 0, 390, 844, '#08080A', 0, 'fill-opacity="0.26"')
    s += rankTable()
  }
  s += hand({ face: peek, shift: peek ? 55 : 0 })
  if (sheet) s += raiseSheet(sheet)
  return s
}

/* ---------------- 01 home ---------------- */
function homeScreen({ signedIn }) {
  let s = head(390, 844)
  s += mark({})
  s += text({ x: 84, y: 66, size: 13, weight: 700, tracking: '0.22em', text: 'PALM POKER' })
  if (!signedIn) s += text({ x: 366, y: 66, size: 15, weight: 500, fill: C.muted, anchor: 'end', text: 'ログイン' })

  const qrCard = (title, sub, y, h) =>
    rect(24, y, 342, h, C.paper, 30) +
    text({ x: 48, y: y + 96, size: 38, weight: 600, tracking: '-0.01em', fill: C.cardInk, text: title }) +
    text({ x: 48, y: y + 132, size: 15, weight: 400, fill: C.subOnPaper, text: sub }) +
    qrGlyph({ x: 252, y: y + 62, s: 88 })

  const darkCard = (title, sub, y, h) =>
    rect(24, y, 342, h, C.surf, 26) +
    text({ x: 48, y: y + 54, size: 26, weight: 600, text: title }) +
    text({ x: 48, y: y + 88, size: 14, weight: 400, fill: C.muted, text: sub })

  if (signedIn) {
    s += qrCard('卓を開く', '友達に QR を見せる', 226, 184)
    s += darkCard('卓に入る', 'QR か 4 文字のコード', 430, 118)
    s += rect(24, 554, 342, 148, C.surf, 26)
    s += text({ x: 48, y: 590, size: 11, weight: 600, tracking: '0.14em', fill: C.faint, text: '成績' })
    // a count has no band; the two rates get the bar and band the stats screen uses
    s += text({ x: 48, y: 648, size: 36, weight: 300, tracking: '-0.02em', text: '128' })
    s += text({ x: 48, y: 674, size: 11, weight: 500, fill: C.muted, text: 'ハンド' })
    ;[['24%', 'VPIP', 158, 0.24, [0.20, 0.30]], ['20%', 'PFR', 262, 0.20, [0.16, 0.24]]].forEach(([v, l, x, r, band]) => {
      s += text({ x, y: 640, size: 24, weight: 500, text: v })
      // 80px cannot hold two band marks and a bar, so the strip keeps the bar and the
      // band lives on the stats screen it opens.
      s += statBar({ x0: x, x1: x + 96, y: 654, value: r, h: 5 })
      s += text({ x, y: 674, size: 11, weight: 500, fill: C.muted, text: l })
    })
  } else {
    const t = 226
    s += qrCard('卓に入る', 'QR か 4 文字のコード', t, 184)
    s += rect(24, t + 204, 342, 118, C.surf, 26)
    s += text({ x: 48, y: t + 258, size: 26, weight: 600, text: '卓を開く' })
    s += text({ x: 48, y: t + 292, size: 14, weight: 400, fill: C.muted, text: '友達に QR を見せる' })
    s += rect(272, t + 238, 66, 34, C.surf2, 17)
    s += text({ x: 305, y: t + 260, size: 12, weight: 500, fill: C.muted, anchor: 'middle', text: 'パスキー' })
  }
  s += installBar({})
  return s
}

write('palm-home.svg', homeScreen({ signedIn: false }))
write('palm-home-me.svg', homeScreen({ signedIn: true }))

write('palm-table.svg', tableScreen({}))
write('palm-table-raise.svg', tableScreen({ sheet: { amount: '15', base: '15', multiple: 'ベットの 3 倍' } }))
write('palm-table-peek.svg', tableScreen({ peek: true }))
write('palm-table-wait.svg', tableScreen({
  status: '2番の番', live: false, dim: true,
  pos: { label: 'BB 5', w: 108, btn: false },
}))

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

/* ---------------- 03b seat: choose a place at the table ---------------- */
{
  let s = head(390, 844)
  s += liveEdge(false)
  s += topRow({ seat: '' })
  s += text({ x: 195, y: 148, size: 20, weight: 600, tracking: '0.14em', fill: C.muted, anchor: 'middle', text: '席を選ぶ' })

  s += tableTop({ cx: 195, cy: 412, w: 256, h: 156, r: 78 })
  s += seatRing({ cx: 195, cy: 412, a: 128, b: 78, gap: 26, r: 22, taken: [1, 6, 8], chosen: 3 })

  s += pill({ x: 24, y: 672, w: 342, h: 62, label: '3番に座る', kind: 'primary', size: 18, weight: 600 })
  s += text({ x: 195, y: 786, size: 14, weight: 500, fill: C.faint, anchor: 'middle', text: '退出する' })
  write('palm-seat.svg', s)
}

/* ---------------- 04 seated: the seat ring, no deal button ---------------- */
{
  let s = head(390, 844)
  s += liveEdge(false)
  s += topRow({})
  s += tableTop({ cx: 195, cy: 350, w: 230, h: 140, r: 70 })
  s += seatRing({ cx: 195, cy: 350, a: 115, b: 70, gap: 22, r: 16, taken: [1, 6], chosen: 3 })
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
  s += text({ x: 195, y: 152, size: 18, weight: 500, fill: C.muted, anchor: 'middle', text: 'フラッシュ' })
  s += text({ x: 195, y: 258, size: 96, weight: 300, tracking: '-0.04em', fill: C.accent, anchor: 'middle', text: '+37' })
  s += text({ x: 195, y: 306, size: 15, weight: 400, fill: C.faint, anchor: 'middle', text: 'スタック 1,272' })
  s += hand({ y: 400, face: true })
  s += pill({ x: 24, y: 680, w: 342, h: 62, label: '次の手を配る', kind: 'primary', size: 18, weight: 600 })
  s += text({ x: 195, y: 800, size: 14, weight: 500, fill: C.muted, anchor: 'middle', text: '退室する' })
  write('palm-showdown.svg', s)
}

/* ---------------- 10–11 dealer: the table's centre, landscape ---------------- */
const DW = 844, DH = 390

function dealerWait() {
  let s = head(DW, DH)
  s += text({ x: 120, y: 78, size: 9.5, weight: 600, tracking: '0.2em', fill: C.faint, text: '参加コード' })
  s += text({ x: 118, y: 166, size: 64, weight: 300, tracking: '0.18em', text: '7QF2' })
  s += text({ x: 120, y: 206, size: 11, weight: 400, fill: C.muted, text: 'QR か、4文字のコードで参加' })
  s += rect(574, 112, 150, 150, C.paper, 18)
  s += qrGlyph({ x: 588, y: 126, s: 122, fg: C.cardInk, bg: C.paper })
  s += text({ x: 812, y: 44, size: 12, weight: 500, fill: C.muted, anchor: 'end', text: '解散' })
  s += pill({ x: 120, y: 246, w: 200, h: 50, label: '配る', kind: 'primary', size: 15, weight: 600 })
  return s
}

function dealerHand() {
  let s = head(DW, DH)
  s += text({ x: 32, y: 44, size: 12, weight: 600, tracking: '0.18em', fill: C.ink, text: '7QF2' })
  s += rect(756, 24, 56, 56, C.paper, 7)
  s += qrGlyph({ x: 762, y: 30, s: 44, fg: C.cardInk, bg: C.paper })
  s += text({ x: 812, y: 372, size: 12, weight: 500, fill: C.muted, anchor: 'end', text: '解散' })

  s += text({ x: 422, y: 72, size: 10, weight: 600, tracking: '0.18em', fill: C.faint, anchor: 'middle', text: 'ポット' })
  s += text({ x: 422, y: 134, size: 58, weight: 300, tracking: '-0.03em', fill: C.accent, anchor: 'middle', text: '37' })

  const cw = 118, gap = 12, x0 = 422 - (5 * cw + 4 * gap) / 2, by = 160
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

/* ---------------- numbers: how far a figure can grow ---------------- */
{
  const w = 1200, h = 1240
  let s = head(w, h)
  s += text({ x: 64, y: 92, size: 12, weight: 700, tracking: '0.2em', fill: C.muted, text: 'PALM POKER / NUMBERS' })
  s += text({ x: 60, y: 196, size: 76, weight: 300, tracking: '-0.02em', text: '数字の伸び' })
  s += text({ x: 64, y: 250, size: 20, weight: 400, fill: C.muted, text: '桁が増えても、帯の高さは変えない。二つが収まる段まで、数字を下げる。' })
  const rows = [[5, 1250], [480, 12500], [4800, 125000], [120000, 1250000]]
  rows.forEach(([bn, sn], i) => {
    const bet = fmt(bn), stack = fmt(sn)
    const x = 64 + (i % 2) * 520, y = 320 + Math.floor(i / 2) * 400
    const [bs, ss] = numSizes(bet, stack)
    s += rect(x, y, 390, 300, C.ground, 14, `stroke="${C.ink}" stroke-opacity="0.08"`)
    s += `<g transform="translate(${x} ${y})">${farBand({ bet, stack, pos: { label: 'BTN', btn: true } })}</g>`
    s += text({ x, y: y + 340, size: 13, weight: 500, fill: C.muted, text: `${bn.toLocaleString('en-US')} / ${sn.toLocaleString('en-US')}` })
    s += text({ x: x + 390, y: y + 340, size: 13, weight: 600, fill: C.ink, anchor: 'end', text: `${bet} · ${stack} — ${bs}/${ss}px` })
  })
  s += text({ x: 64, y: 1120, size: 15, weight: 400, fill: C.muted, text: '① 二つを合わせて 342px に収まる段を選ぶ。132/60 → 112/52 → 96/44 → 82/38 → 70/32。' })
  s += text({ x: 64, y: 1150, size: 15, weight: 400, fill: C.muted, text: '② 6 桁以上は万で丸める。125,000 → 12.5万、1,250,000 → 125万。' })
  s += text({ x: 64, y: 1180, size: 15, weight: 400, fill: C.muted, text: '③ 帯の高さとベースラインは動かさない。数字が下がっても、位置は同じ。' })
  write('palm-numbers.svg', s)
}

/* ---------------- 11 stats: every rate against the band a good one sits in ---------------- */
// What each rate counts is the app's own wording (src/screens/Stats.tsx); the ideal
// is the band the same screen already prints. Pressing the i opens it.
const RINGED = [
  ['VPIP', '24%', 0.24, [0.20, 0.30], '31 / 128', 96],
  ['PFR', '20%', 0.20, [0.16, 0.24], '26 / 128', 195],
  ['勝率', '48%', 0.48, null, '614 勝', 294],
]
const ROWED = [
  ['ATS', '42%', 0.42, [0.35, 0.50]],
  ['3-BET', '7%', 0.07, [0.05, 0.08]],
  ['WTSD', '27%', 0.27, [0.25, 0.30]],
  ['WSD', '54%', 0.54, [0.50, 0.60]],
  ['WWSF', '33%', 0.33, [0.30, 0.35]],
  ['アグレッション', '55%', 0.55, [0.50, 0.60]],
]
// The i of every name: what it counts, and the band a good one sits in.
const DEFS = {
  VPIP: [['ブラインド以外でチップを出して', 'フロップを見たハンドの割合'], '理想 20〜30%'],
  PFR: [['プリフロップでレイズした', 'ハンドの割合'], '理想 16〜24%'],
  勝率: [['参加したハンドのうち', '勝ったハンドの割合'], '目安なし'],
  ATS: [['自分の前に全員フォールドした状態で', 'CO・BTN・SB からレイズした割合'], '理想 35〜50%'],
  '3-BET': [['相手のレイズに対して', 'さらにレイズした割合'], '理想 5〜8%'],
  WTSD: [['フロップを見たハンドのうち', 'ショーダウンまで行った割合'], '理想 25〜30%'],
  WSD: [['ショーダウンまで行ったハンドのうち', '勝った割合'], '理想 50〜60%'],
  WWSF: [['フロップを見たハンドのうち', '勝った割合'], '理想 30〜35%'],
  アグレッション: [['フォールド以外のアクションのうち', 'ベットとオールインの割合'], '理想 50〜60%'],
  ストリート別フォールド: [['フロップ・ターン・リバーのそれぞれで', 'フォールドした割合'], '理想 フロップ 10〜20% · リバー 5〜10%'],
}
const STREETS = { name: 'ストリート別フォールド' }

/** A name with the i that opens its definition, centred on x. */
const nameInfo = ({ x, y, name, size = 15, weight = 500, fill = C.ink, centre = true }) => {
  const nw = WM(name, size)
  const x0 = centre ? x - (nw + 26) / 2 : x
  return text({ x: x0, y, size, weight, fill, text: name }) + info({ x: x0 + nw + 17, y: y - size * 0.34 })
}

function statsScreen({ open = null } = {}) {
  let s = head(390, 844)
  s += liveEdge(false)
  s += text({ x: 24, y: 74, size: 30, weight: 500, tracking: '-0.01em', text: '成績' })
  s += text({ x: 366, y: 72, size: 13, weight: 500, fill: C.faint, anchor: 'end', text: '1,284 ハンド' })

  // The three numbers you check first: the arc against the two ticks is the reading.
  for (const [name, v, ratio, band, count, x] of RINGED) {
    s += ring({ cx: x, cy: 200, r: 44, w: 7, value: ratio, band })
    s += text({ x, y: 208, size: 22, weight: 600, anchor: 'middle', text: v })
    s += nameInfo({ x, y: 280, name })
    s += text({ x, y: 300, size: 11, weight: 400, fill: C.faint, anchor: 'middle', text: count })
  }
  s += line(24, 336, 366, 336, C.ink, 1, 0.07)

  // The rest: one line each, the bar showing where the number sits between the ticks.
  ROWED.forEach(([name, v, ratio, band], i) => {
    const y = 378 + i * 50
    s += nameInfo({ x: 24, y, name, weight: 400, centre: false })
    s += text({ x: 366, y, size: 17, weight: 500, anchor: 'end', text: v })
    s += statBar({ x0: 24, x1: 366, y: y + 12, value: ratio, band })
  })

  // Three values of the same measure in a row: the shape is the point.
  s += nameInfo({ x: 24, y: 686, name: STREETS.name, size: 13, fill: C.muted, weight: 500, centre: false })
  ;[['フロップ', '14%', 0.14], ['ターン', '11%', 0.11], ['リバー', '7%', 0.07]].forEach(([n, v, r], i) => {
    const x = 24 + i * 118, base = 800, hgt = (r / 0.15) * 78
    s += rect(x, base - hgt, 64, hgt, C.ink, 3)
    s += text({ x: x + 64, y: base - hgt - 10, size: 13, weight: 500, fill: C.muted, anchor: 'end', text: v })
    s += text({ x, y: base + 20, size: 12, weight: 400, fill: C.faint, text: n })
  })

  // What the i opens: the sheet the app already uses, with the name, the value,
  // what it counts, and the band a good one sits in.
  if (open) {
    const value = [...RINGED, ...ROWED].find((r) => r[0] === open) ?? [open, '']
    const [name, v] = value
    const [def, ideal] = DEFS[open]
    s += rect(0, 0, 390, 844, '#000000', 0, 'fill-opacity="0.58"')
    s += `<path d="M0 844 V524 a24 24 0 0 1 24 -24 h342 a24 24 0 0 1 24 24 V844 Z" fill="${C.surf2}"/>`
    s += rect(177, 514, 36, 4, C.ink, 2, 'fill-opacity="0.18"')
    s += text({ x: 32, y: 570, size: 24, weight: 600, text: name })
    s += text({ x: 358, y: 570, size: 24, weight: 500, anchor: 'end', fill: C.muted, text: v })
    def.forEach((l, i) => { s += text({ x: 32, y: 622 + i * 26, size: 14, weight: 400, text: l }) })
    s += text({ x: 32, y: 698, size: 12, weight: 500, fill: C.faint, text: ideal })
    s += pill({ x: 32, y: 736, w: 326, h: 56, label: '閉じる', kind: 'primary', size: 16, weight: 600 })
  }
  return s
}

write('palm-stats.svg', statsScreen())
write('palm-stats-info.svg', statsScreen({ open: 'WTSD' }))

/* ---------------- 13 direction board: what the screens are held to ---------------- */
{
  const w = 1200, h = 1800
  let s = head(w, h)
  s += text({ x: 64, y: 92, size: 12, weight: 700, tracking: '0.2em', fill: C.muted, text: 'PALM POKER / DESIGN DIRECTION' })
  s += text({ x: 60, y: 196, size: 76, weight: 300, tracking: '-0.02em', text: '墨と朱' })
  s += text({ x: 64, y: 250, size: 20, weight: 400, fill: C.muted, text: '面は黒、文字は紙、色は朱ひとつ。数字は大きく細く、区切りは線ではなく余白で。' })

  s += text({ x: 64, y: 330, size: 11, weight: 600, tracking: '0.18em', fill: C.faint, text: 'PALETTE' })
  ;[['墨', C.ground, '#070708', 'GROUND', C.ink, C.faint],
    ['面', C.surf, '#121214', 'SURFACE', C.ink, C.faint],
    ['面 2', C.surf2, '#1C1C1F', 'SURFACE 2', C.ink, C.faint],
    ['紙', C.paper, '#F6F4EE', 'PAPER', C.cardInk, C.subOnPaper],
    ['朱', C.accent, '#EE5A3C', 'ACCENT', C.cardInk, '#4A1F14'],
    ['灰', C.muted, '#9A999E', 'MUTED', C.cardInk, '#4A494E'],
  ].forEach(([ja, hex, code, en, ink, sub], i) => {
    const x = 64 + i * 178
    s += rect(x, 352, 158, 158, hex)
    s += text({ x: x + 14, y: 392, size: 13, weight: 500, fill: ink, text: ja })
    s += text({ x: x + 14, y: 486, size: 10, weight: 400, fill: sub, text: code })
    s += text({ x: x - 14, y: 538, size: 10, weight: 500, tracking: '0.14em', fill: C.faint, text: en })
  })
  s += text({ x: 64, y: 576, size: 13, weight: 400, fill: C.muted, text: '朱は「賭け金」「自分の番」「ディーラーボタン」にだけ使う。カードの赤と同じ色なので、卓の上の赤がひとつの意味になる。' })

  s += text({ x: 64, y: 650, size: 11, weight: 600, tracking: '0.18em', fill: C.faint, text: 'TYPE / Noto Sans JP' })
  s += text({ x: 56, y: 770, size: 96, weight: 300, tracking: '-0.035em', text: '125,000' })
  s += text({ x: 64, y: 836, size: 32, weight: 500, tracking: '-0.01em', text: '卓に入る' })
  s += text({ x: 64, y: 876, size: 13, weight: 400, fill: C.muted, text: 'ポット・ベット・レイズ・ショーダウン' })
  ;[['数字', '300 / -0.035em'], ['見出し', '500 / -0.01em'], ['本文', '400 / 0'], ['ラベル', '600 / 0.12em']].forEach(([k, v], i) => {
    s += text({ x: 900, y: 770 + i * 42, size: 12, weight: 500, fill: C.muted, text: k })
    s += text({ x: 1000, y: 770 + i * 42, size: 12, weight: 400, fill: C.faint, text: v })
  })

  s += text({ x: 64, y: 950, size: 11, weight: 600, tracking: '0.18em', fill: C.faint, text: 'MATERIAL' })
  s += pill({ x: 64, y: 976, w: 230, h: 58, label: 'コール 5', kind: 'primary', size: 17, weight: 600 })
  s += pill({ x: 312, y: 976, w: 230, h: 58, label: 'レイズ', kind: 'quiet', size: 16, weight: 500 })
  s += backCardClipped({ x: 652, y: 960, w: 96, id: 'dir' })
  s += faceCard({ x: 584, y: 960, w: 96, rank: 'A', suit: 'h' })
  for (let i = 0; i < 4; i++) {
    s += rect(842, 1036 - i * 13, 84, 14, i % 2 ? C.paper : '#3C3C43', 7,
      i % 2 ? '' : `stroke="${C.ink}" stroke-opacity="0.35" stroke-width="1"`)
  }
  s += text({ x: 884, y: 1112, size: 14, weight: 400, fill: C.muted, anchor: 'middle', text: '1,250' })
  s += rect(988, 992, 162, 48, 'none', 24, `stroke="${C.accent}" stroke-opacity="0.7" stroke-width="1.5"`)
  s += text({ x: 1069, y: 1023, size: 20, weight: 600, tracking: '0.14em', fill: C.accent, anchor: 'middle', text: 'あなたの番' })

  s += badge({ x: 64, y: 1132, w: 92, h: 48, label: 'BTN', btn: true })
  s += badge({ x: 172, y: 1132, w: 92, h: 48, label: 'SB 2' })
  s += badge({ x: 280, y: 1132, w: 92, h: 48, label: 'BB 5' })
  s += text({ x: 64, y: 1230, size: 10, weight: 500, tracking: '0.14em', fill: C.faint, text: 'ボタンとブラインド' })

  // the track at its real proportions: 2 at the left, 3 under the thumb, 5 at six tenths, all-in at the end
  const tx0 = 460, tx1 = 640, knee = tx0 + (tx1 - tx0) * 0.6
  s += line(tx0, 1156, tx1, 1156, C.ink, 2, 0.10)
  for (let i = 0; i <= 6; i++) s += line(tx0 + (i * (knee - tx0)) / 6, 1149, tx0 + (i * (knee - tx0)) / 6, 1163, C.ink, 1, i === 2 ? 0.5 : 0.24)
  s += line(tx1, 1148, tx1, 1164, C.ink, 1, 0.24)
  s += `<circle cx="${tx0 + ((knee - tx0) * 2) / 6}" cy="1156" r="14" fill="${C.ground}"/>`
  s += `<circle cx="${tx0 + ((knee - tx0) * 2) / 6}" cy="1156" r="10" fill="${C.accent}"/>`
  ;[['2', tx0, 'start'], ['3', tx0 + ((knee - tx0) * 2) / 6, 'middle'], ['5', knee, 'middle'], ['オールイン', tx1, 'end']].forEach(([l, x, anchor]) => {
    s += text({ x, y: 1184, size: 11, weight: 500, fill: C.faint, anchor, text: l })
  })
  s += text({ x: 460, y: 1230, size: 10, weight: 500, tracking: '0.14em', fill: C.faint, text: '額のトラック' })

  s += text({ x: 64, y: 1290, size: 11, weight: 600, tracking: '0.18em', fill: C.faint, text: 'RULES' })
  const rules = [
    '地はフラットな黒。グラデーションも、織り目も、ビネットも置かない。',
    '強弱は文字の大きさと太さでつくる。色数と線の数ではつくらない。',
    '影は「手に持つもの」だけ。カードと、運んでいるチップ。',
    '朱は賭け金、自分の番、ディーラーボタン。それ以外の場所では使わない。',
    '文言は行動だけ。説明と、言い換えの重複を置かない。',
    '画面の縦は卓の前後。手前（下）は手札と役、中はアクション、奥（上）はベット・スタック・ボタン。',
    '奥は、ベット額を一番大きく、スタックをその次に。離れた席のスマホでも読める大きさにする。',
    '額を決めるのは手前のシート。背景を持たせて卓の上に重ねる。目盛りは 2 倍が最小、3 倍が基準、5 倍が 6 割、右端がオールイン。',
    'ディーラー画面は卓の中央。ボードとポット、コードとQR、解散だけ。',
    'カードは横に並べ、少しだけ重ねる。普段は中央、押している間だけ右にずれる。数字とマークは右下。',
    '役の確率は「それ以上の役ができる確率」。ワンペアから上まで、いつも全部出す。',
    '配る・めくる・アンティは動きで見せる。同時に二つ動かさない。',
    '数字は幅で決める。ベットとスタックを合わせて帯に収まる段まで下げ、6 桁以上は万で丸める（125,000 → 12.5万）。',
    '率は、理想の幅を白い線で添えて見せる。回数は数字だけ。並んだ三つは、棒の高さで形を見る。名前の右の i で、意味と理想を開く。',
  ]
  rules.forEach((r, i) => {
    s += text({ x: 64, y: 1324 + i * 34, size: 15, weight: 500, fill: C.faint, text: String(i + 1) })
    s += text({ x: 104, y: 1324 + i * 34, size: 15, weight: 400, text: r })
  })
  write('palm-direction.svg', s)
}

/* ---------------- icon: the wordmark's card, at app-icon size ---------------- */
{
  const glyph = ({ x, y, w }) => {
    const h = w * 1.44, r = w * 0.12, f = w * 0.2
    return `<path d="M${x + r} ${y} H${x + w - f} L${x + w} ${y + f} V${y + h - r} A${r} ${r} 0 0 1 ${x + w - r} ${y + h} H${x + r} A${r} ${r} 0 0 1 ${x} ${y + h - r} V${y + r} A${r} ${r} 0 0 1 ${x + r} ${y} Z" fill="${C.paper}"/>`
      + `<path d="M${x + w - f} ${y} L${x + w} ${y + f} L${x + w - f} ${y + f} Z" fill="${C.accent}"/>`
      + `<g transform="translate(${x + w * 0.3} ${y + h * 0.367}) scale(${w * 0.004})"><path d="${SUIT.s}" fill="${C.cardInk}"/></g>`
  }
  const icon = ({ cw, r = 0 }) =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">`
    + rect(0, 0, 96, 96, C.ground, r)
    + glyph({ x: (96 - cw) / 2, y: (96 - cw * 1.44) / 2, w: cw })
    + '</svg>\n'
  fs.writeFileSync(path.join(OUT, 'palm-icon.svg'), icon({ cw: 60, r: 22 }))
  fs.writeFileSync(path.join(OUT, 'palm-icon-maskable.svg'), icon({ cw: 44 }))
}

/* ---------------- 12 motion: how the table moves ---------------- */
{
  const w = 1200, h = 1240
  let s = head(w, h)
  s += text({ x: 64, y: 92, size: 12, weight: 700, tracking: '0.2em', fill: C.muted, text: 'PALM POKER / MOTION' })
  s += text({ x: 60, y: 196, size: 76, weight: 300, tracking: '-0.02em', text: '動き' })
  s += text({ x: 64, y: 250, size: 20, weight: 400, fill: C.muted, text: '配る・めくる・アンティ。人は待つより、何が起きたかを見たい。' })

  const frame = (x, y, fw, fh) => rect(x, y, fw, fh, C.surf, 14, `stroke="${C.ink}" stroke-opacity="0.06"`)

  // A. ante and blinds
  s += text({ x: 64, y: 330, size: 11, weight: 600, tracking: '0.16em', fill: C.faint, text: 'A / アンティとブラインド' })
  const aFrames = [
    { bet: '0', badge: null, cap: '0ms' },
    { bet: '2', badge: ['SB 2', false], cap: '80ms' },
    { bet: '5', badge: ['BB 5', false], cap: '160ms — アンティ 5 も', ante: true },
  ]
  aFrames.forEach((f, i) => {
    const x = 64 + i * 268
    s += frame(x, 356, 252, 168)
    s += text({ x: x + 18, y: 392, size: 9.5, weight: 600, tracking: '0.14em', fill: C.faint, text: 'ベット' })
    if (f.badge) s += badge({ x: x + 170, y: 376, w: f.badge[0].length > 3 ? 58 : 46, label: f.badge[0] })
    s += text({ x: x + 16, y: 470, size: 56, weight: 300, tracking: '-0.04em', fill: f.bet === '0' ? C.faint : C.accent, text: f.bet })
    if (f.ante) s += text({ x: x + 18, y: 492, size: 9.5, weight: 500, fill: C.faint, text: 'アンティ 5 はポットへ' })
    s += text({ x: x + 18, y: 512, size: 9.5, weight: 500, fill: C.faint, text: f.cap })
  })
  s += text({ x: 892, y: 380, size: 12, weight: 500, fill: C.ink, text: '240ms / ease-out' })
  s += text({ x: 892, y: 406, size: 11, weight: 400, fill: C.muted, text: 'SB → BB → アンティの順に、' })
  s += text({ x: 892, y: 426, size: 11, weight: 400, fill: C.muted, text: 'チップが前へ出て数字が上がる。' })
  s += text({ x: 892, y: 446, size: 11, weight: 400, fill: C.muted, text: 'アンティは BB の数字に足さない。' })

  // B. dealing
  s += text({ x: 64, y: 610, size: 11, weight: 600, tracking: '0.16em', fill: C.faint, text: 'B / 配る' })
  const bFrames = [
    { xs: [0.35], cap: '0ms — 1 枚目' },
    { xs: [1, 0.35], cap: '60ms — 2 枚目' },
    { xs: [1, 1], cap: '180ms — 落ち着く' },
  ]
  bFrames.forEach((f, i) => {
    const x = 64 + i * 268
    s += frame(x, 636, 252, 196)
    f.xs.forEach((t, k) => {
      const cw = 72, gap = 9, cx = x + 44 + k * (cw + gap)
      const cardX = cx - (1 - t) * 60
      s += `<g opacity="${0.25 + 0.75 * t}">${backCardClipped({ x: cardX, y: 686, w: cw, id: `m${i}${k}` })}</g>`
    })
    s += text({ x: x + 18, y: 820, size: 9.5, weight: 500, fill: C.faint, text: f.cap })
  })
  s += text({ x: 892, y: 660, size: 12, weight: 500, fill: C.ink, text: '1 枚 120ms / ease-out' })
  s += text({ x: 892, y: 686, size: 11, weight: 400, fill: C.muted, text: '卓の中央から自分の手前へ、' })
  s += text({ x: 892, y: 706, size: 11, weight: 400, fill: C.muted, text: 'まっすぐ落ちる。回さない、' })
  s += text({ x: 892, y: 726, size: 11, weight: 400, fill: C.muted, text: '跳ねさせない。' })

  // C. the turn
  s += text({ x: 64, y: 900, size: 11, weight: 600, tracking: '0.16em', fill: C.faint, text: 'C / めくる' })
  const cFrames = [
    { sx: 1, face: false, cap: '0ms' },
    { sx: 0.68, face: true, cap: '50ms' },
    { sx: 0.24, face: true, cap: '100ms' },
    { sx: 1, face: true, cap: '160ms — 表' },
  ]
  cFrames.forEach((f, i) => {
    const x = 64 + i * 200
    s += frame(x, 926, 184, 200)
    const cw = 84
    if (f.face) s += faceCard({ x: x + (184 - cw) / 2, y: 966, w: cw, rank: 'A', suit: 'h', scaleX: f.sx })
    else s += backCardClipped({ x: x + (184 - cw) / 2, y: 966, w: cw, id: `f${i}` })
    s += text({ x: x + 14, y: 1116, size: 9.5, weight: 500, fill: C.faint, text: f.cap })
  })
  s += text({ x: 892, y: 950, size: 12, weight: 500, fill: C.ink, text: '160ms / ease-out' })
  s += text({ x: 892, y: 976, size: 11, weight: 400, fill: C.muted, text: '上辺を軸に倒れて表になる。' })
  s += text({ x: 892, y: 996, size: 11, weight: 400, fill: C.muted, text: '数字とマークは右下にあり、' })
  s += text({ x: 892, y: 1016, size: 11, weight: 400, fill: C.muted, text: '倒れきる前から読める。' })

  s += text({ x: 64, y: 1190, size: 13, weight: 400, fill: C.muted, text: '1 つの動きが終わってから次を始める。同時に 2 つ動かすと、どちらを見ればいいか分からなくなる。' })
  write('palm-motion.svg', s)
}
