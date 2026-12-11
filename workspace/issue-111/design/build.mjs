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
}
const FONT = 'Palm'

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

const line = (x1, y1, x2, y2, stroke, w = 1, opacity = 1) =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${w}" stroke-opacity="${opacity}"/>`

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

function faceCard({ x, y, w, rank, suit, rot = 0 }) {
  const h = w * 1.44
  const cx = x + w / 2, cy = y + h / 2
  const c = RED.includes(suit) ? C.accent : C.cardInk
  const rs = w * 0.34, ps = w * 0.26
  return `<g transform="rotate(${rot} ${cx} ${cy})">
    ${rect(x, y, w, h, C.paper, w * 0.115, 'filter="url(#cardshadow)"')}
    ${text({ x: x + w * 0.10, y: y + w * 0.40, size: rs, weight: 700, fill: c, text: rank, tracking: '-0.03em' })}
    ${pip(suit, x + w * 0.11, y + w * 0.46, ps, c)}
  </g>`
}

function backCard({ x, y, w, rot = 0 }) {
  const h = w * 1.44
  const cx = x + w / 2, cy = y + h / 2
  return `<g transform="rotate(${rot} ${cx} ${cy})">
    ${rect(x, y, w, h, C.paper, w * 0.115, 'filter="url(#cardshadow)"')}
    <g clip-path="url(#clipback)">${rect(x, y, w, h, 'url(#hatch)')}</g>
    ${rect(x + w * 0.075, y + w * 0.075, w * 0.85, h - w * 0.15, 'none', w * 0.07, `stroke="${C.ground}" stroke-opacity="0.9" stroke-width="1.5"`)}
  </g>`
}
// clip is per file; define in defs with the card rect coords via a symbol is awkward,
// so a card back simply clips with its own rect.
function backCardClipped({ x, y, w, rot = 0, id }) {
  const h = w * 1.44
  const cx = x + w / 2, cy = y + h / 2
  return `<g transform="rotate(${rot} ${cx} ${cy})">
    <defs><clipPath id="${id}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${w * 0.115}"/></clipPath></defs>
    ${rect(x, y, w, h, C.paper, w * 0.115)}
    <g clip-path="url(#${id})">${rect(x, y, w, h, 'url(#hatch)')}</g>
    ${rect(x + w * 0.075, y + w * 0.075, w * 0.85, h - w * 0.15, 'none', w * 0.06, `stroke="${C.ground}" stroke-opacity="0.22" stroke-width="1.2"`)}
  </g>`
}

const defsHatch = `<defs>
  <pattern id="hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
    <line x1="0" y1="0" x2="0" y2="7" stroke="${C.ground}" stroke-opacity="0.5" stroke-width="1.5"/>
  </pattern>
  <filter id="cardshadow" x="-20%" y="-20%" width="140%" height="140%">
    <feDropShadow dx="0" dy="2" stdDeviation="5" flood-color="#000000" flood-opacity="0.55"/>
  </filter>
</defs>`

function pill({ x, y, w, h, label, kind = 'quiet', size = 15, weight = 500 }) {
  const fill = kind === 'primary' ? C.paper : C.surf
  const color = kind === 'primary' ? C.ground : C.ink
  return `${rect(x, y, w, h, fill, h / 2)}
    ${text({ x: x + w / 2, y: y + h / 2 + size * 0.36, size, weight, fill: color, anchor: 'middle', text: label })}`
}

function chipStack({ x, y, w = 62, count = 3 }) {
  const r = w / 2, ry = w * 0.28, gap = w * 0.13
  let s = `<ellipse cx="${x}" cy="${y + ry * 1.4}" rx="${r * 1.08}" ry="${ry * 0.75}" fill="#000" fill-opacity="0.55"/>`
  // the side of the stack, then each chip's face from the bottom up
  s += `<rect x="${x - r}" y="${y - (count - 1) * gap}" width="${w}" height="${(count - 1) * gap + ry}" fill="${C.surf2}" rx="${ry}"/>`
  for (let k = count - 1; k >= 0; k--) {
    const cy = y - k * gap
    s += `<ellipse cx="${x}" cy="${cy}" rx="${r}" ry="${ry}" fill="${C.paper}"/>`
    if (k > 0) s += `<path d="M${x - r} ${cy} a${r} ${ry} 0 0 0 ${w} 0" fill="none" stroke="${C.ground}" stroke-opacity="0.35" stroke-width="1"/>`
  }
  for (let i = 0; i < 6; i++) {
    const a = ((30 + i * 60) * Math.PI) / 180
    const cx = x + r * 0.78 * Math.cos(a), cy = y + ry * 0.78 * Math.sin(a)
    s += `<ellipse cx="${cx}" cy="${cy}" rx="${w * 0.045}" ry="${w * 0.028}" fill="${C.ground}" fill-opacity="0.5"/>`
  }
  s += `<ellipse cx="${x}" cy="${y}" rx="${r * 0.55}" ry="${ry * 0.55}" fill="none" stroke="${C.ground}" stroke-opacity="0.18"/>`
  return s
}

const head = (w, h) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><style>__FONT__</style>${defsHatch}${rect(0, 0, w, h, C.ground)}`

function write(name, body) {
  fs.writeFileSync(path.join(OUT, name), body + '</svg>\n')
}

/* ---------------- 01 home ---------------- */
{
  const w = 390, h = 844
  let s = head(w, h)
  // mark, small, top left
  s += `<g transform="translate(24 38) scale(0.28)">
    <path d="M12 22 a12 12 0 0 1 12 -12 h32 l24 24 v54 a12 12 0 0 1 -12 12 h-44 a12 12 0 0 1 -12 -12 Z" fill="${C.paper}"/>
    <path d="M56 10 l24 24 h-14 a10 10 0 0 1 -10 -10 Z" fill="${C.accent}"/>
    <g transform="translate(31 46) scale(0.34)"><path d="${SUIT.s}" fill="${C.cardInk}"/></g>
  </g>`
  s += text({ x: 66, y: 60, size: 11, weight: 700, tracking: '0.12em', text: 'PALM POKER' })

  s += text({ x: 24, y: 250, size: 30, weight: 500, tracking: '-0.01em', text: 'スマホを伏せて、' })
  s += text({ x: 24, y: 296, size: 30, weight: 500, tracking: '-0.01em', text: '卓を囲む。' })
  s += text({ x: 24, y: 346, size: 13.5, weight: 400, fill: C.muted, text: 'QR か部屋番号で、同じ卓に。' })

  s += pill({ x: 24, y: 552, w: 342, h: 60, label: 'ルームに参加する', kind: 'primary', size: 17, weight: 600 })
  s += text({ x: 195, y: 640, size: 11, weight: 400, fill: C.faint, anchor: 'middle', text: 'QR を読み取るか、部屋番号で入ります' })
  s += pill({ x: 24, y: 672, w: 342, h: 56, label: 'パスキーで続ける', kind: 'quiet', size: 15, weight: 500 })
  s += text({ x: 195, y: 772, size: 13, weight: 500, fill: C.muted, anchor: 'middle', text: 'ルームを作る' })
  s += text({ x: 195, y: 798, size: 10.5, weight: 400, fill: C.faint, anchor: 'middle', text: 'ルームを作るにはパスキーが必要です' })
  write('palm-home.svg', s)
}

/* ---------------- 05 table ---------------- */
{
  const w = 390, h = 844
  let s = head(w, h)
  s += text({ x: 24, y: 60, size: 12, weight: 600, tracking: '0.14em', fill: C.ink, text: '7QF2 ・ ハンド 12' })
  s += text({ x: 366, y: 60, size: 11, weight: 600, fill: C.accent, anchor: 'end', text: 'あなたの番' })
  s += `<circle cx="292" cy="56" r="3" fill="${C.accent}"/>`

  s += text({ x: 195, y: 124, size: 11, weight: 500, fill: C.muted, anchor: 'middle', text: 'ポット' })
  s += text({ x: 195, y: 192, size: 56, weight: 300, tracking: '-0.03em', anchor: 'middle', text: '1,250' })

  // board: 5 slots, 3 dealt
  const bw = 58, bh = 84, gap = 8, x0 = 34, by = 240
  for (let i = 0; i < 5; i++) {
    const x = x0 + i * (bw + gap)
    if (i < 3) {
      const c = [['A', 's'], ['K', 'h'], ['2', 'd']][i]
      s += faceCard({ x, y: by, w: bw, rank: c[0], suit: c[1] })
    } else {
      s += rect(x, by, bw, bh, 'none', 7, `stroke="${C.ink}" stroke-opacity="0.12" stroke-width="1"`)
    }
  }

  // the commit line
  s += line(24, 424, 366, 424, C.ink, 1, 0.12)
  s += text({ x: 366, y: 414, size: 11, weight: 500, fill: C.muted, anchor: 'end', text: '離すと確定' })

  // hand, fanned, bottom left
  s += faceCard({ x: 24, y: 628, w: 78, rank: 'A', suit: 's', rot: -5 })
  s += faceCard({ x: 86, y: 624, w: 78, rank: 'K', suit: 'h', rot: 4 })

  // the call: the chips already pulled out, inside the ring that listens
  s += `<circle cx="252" cy="702" r="40" fill="none" stroke="${C.ink}" stroke-opacity="0.22" stroke-dasharray="3 5"/>`
  s += chipStack({ x: 252, y: 706, w: 38, count: 3 })
  s += text({ x: 252, y: 650, size: 13, weight: 500, fill: C.ink, anchor: 'middle', text: 'コール 250' })

  // the stack: chips and the amount, at the thumb
  s += chipStack({ x: 246, y: 784, w: 40, count: 3 })
  s += text({ x: 366, y: 794, size: 24, weight: 400, fill: C.ink, anchor: 'end', text: '1,250', tracking: '-0.01em' })

  write('palm-table.svg', s)
}

/* ---------------- 09 showdown ---------------- */
{
  const w = 390, h = 844
  let s = head(w, h)
  s += text({ x: 24, y: 60, size: 11, weight: 500, fill: C.muted, text: 'ショーダウン' })
  s += text({ x: 366, y: 60, size: 11, weight: 500, fill: C.faint, anchor: 'end', text: '7QF2 ・ ハンド 12' })

  s += faceCard({ x: 116, y: 150, w: 84, rank: 'A', suit: 's', rot: -4 })
  s += faceCard({ x: 190, y: 148, w: 84, rank: 'K', suit: 'h', rot: 3 })

  s += text({ x: 195, y: 336, size: 30, weight: 500, anchor: 'middle', text: 'フラッシュ' })
  s += text({ x: 195, y: 416, size: 64, weight: 300, tracking: '-0.03em', fill: C.accent, anchor: 'middle', text: '+375' })
  s += text({ x: 195, y: 462, size: 12, weight: 500, fill: C.muted, anchor: 'middle', text: 'スタック 1,875' })

  s += pill({ x: 24, y: 636, w: 342, h: 60, label: '次の手を配る', kind: 'primary', size: 17, weight: 600 })
  s += text({ x: 195, y: 760, size: 13, weight: 500, fill: C.muted, anchor: 'middle', text: 'ルームを出る' })
  s += text({ x: 195, y: 800, size: 10.5, weight: 400, fill: C.faint, anchor: 'middle', text: 'ディーラーが配ります' })
  write('palm-showdown.svg', s)
}

/* ---------------- direction board ---------------- */
{
  const w = 1200, h = 1470
  let s = head(w, h)
  s += text({ x: 64, y: 92, size: 12, weight: 700, tracking: '0.2em', fill: C.muted, text: 'PALM POKER / DESIGN DIRECTION' })
  s += text({ x: 60, y: 196, size: 76, weight: 300, tracking: '-0.02em', text: '墨と朱' })
  s += text({ x: 64, y: 250, size: 20, weight: 400, fill: C.muted, text: '面は黒、文字は紙、色は朱ひとつ。数字は大きく細く、区切りは線ではなく余白で。' })

  // palette
  s += text({ x: 64, y: 330, size: 11, weight: 600, tracking: '0.16em', fill: C.faint, text: 'PALETTE' })
  const sw = [
    ['墨', C.ground, 'GROUND', C.ink],
    ['面', C.surf, 'SURFACE', C.muted],
    ['面 2', C.surf2, 'SURFACE 2', C.muted],
    ['紙', C.paper, 'PAPER', C.ground],
    ['朱', C.accent, 'ACCENT', C.ground],
    ['灰', C.muted, 'MUTED', C.ground],
  ]
  sw.forEach(([name, color, role, labelColor], i) => {
    const x = 64 + i * 178
    s += rect(x, 352, 158, 158, color, 18, color === C.ground ? `stroke="${C.ink}" stroke-opacity="0.10"` : '')
    s += text({ x: x + 14, y: 392, size: 13, weight: 600, fill: labelColor, text: name })
    s += text({ x: x + 14, y: 486, size: 10, weight: 500, fill: labelColor, text: color.toUpperCase() })
    s += text({ x, y: 538, size: 10, weight: 600, tracking: '0.14em', fill: C.faint, text: role })
  })
  s += text({ x: 64, y: 576, size: 13, weight: 400, fill: C.muted, text: '朱は「賭け金」にだけ使う。カードの赤と同じ色なので、卓の上の赤がひとつの意味になる。' })

  // type
  s += text({ x: 64, y: 650, size: 11, weight: 600, tracking: '0.16em', fill: C.faint, text: 'TYPE / Noto Sans JP' })
  s += text({ x: 56, y: 760, size: 96, weight: 300, tracking: '-0.035em', text: '125,000' })
  s += text({ x: 64, y: 826, size: 32, weight: 500, text: 'ルームに参加する' })
  s += text({ x: 64, y: 866, size: 13, weight: 500, fill: C.muted, text: 'ポット・ベット・レイズ・ショーダウン' })
  const specs = [
    ['数字', '300 / -0.035em', 760],
    ['見出し', '500 / -0.01em', 802],
    ['本文', '400 / 0', 844],
    ['ラベル', '500 / 0.02em', 886],
  ]
  specs.forEach(([a, b, y]) => {
    s += text({ x: 900, y, size: 12, weight: 600, fill: C.ink, text: a })
    s += text({ x: 1000, y, size: 12, weight: 400, fill: C.muted, text: b })
  })

  // material
  s += text({ x: 64, y: 950, size: 11, weight: 600, tracking: '0.16em', fill: C.faint, text: 'MATERIAL' })
  s += pill({ x: 64, y: 976, w: 230, h: 56, label: '参加する', kind: 'primary', size: 15, weight: 600 })
  s += pill({ x: 312, y: 976, w: 230, h: 56, label: 'ルームを作る', kind: 'quiet', size: 15, weight: 500 })
  s += faceCard({ x: 584, y: 960, w: 96, rank: 'A', suit: 's' })
  s += backCardClipped({ x: 700, y: 960, w: 96, id: 'backdir' })
  s += chipStack({ x: 884, y: 1030, w: 84, count: 3 })
  s += text({ x: 884, y: 1108, size: 14, weight: 400, fill: C.ink, anchor: 'middle', text: '1,250' })
  s += rect(1000, 992, 132, 40, C.surf, 20)
  s += `<circle cx="1022" cy="1012" r="3" fill="${C.accent}"/>`
  s += text({ x: 1034, y: 1017, size: 11, weight: 600, fill: C.accent, text: 'あなたの番' })

  // rules
  s += text({ x: 64, y: 1200, size: 11, weight: 600, tracking: '0.16em', fill: C.faint, text: 'RULES' })
  const rules = [
    '1  地はフラットな黒。グラデーションも、織り目も、ビネットも置かない。',
    '2  強弱は文字の大きさと太さでつくる。色数と線の数ではつくらない。',
    '3  影は「手に持つもの」だけ。カードと、運んでいるチップ。',
    '4  朱は賭け金と自分の番。それ以外の場所では使わない。',
  ]
  rules.forEach((r, i) => {
    s += text({ x: 64, y: 1246 + i * 40, size: 15, weight: 400, fill: C.ink, text: r })
  })
  write('palm-direction.svg', s)
}

/* ---------------- icon ---------------- */
{
  const body = (pad) => {
    const cw = 96 - 2 * pad, ch = cw * 1.44
    const x = 48 - cw / 2, y = 48 - ch / 2
    const r = cw * 0.12, f = cw * 0.20
    const card = `M${x + r} ${y} H${x + cw - f} L${x + cw} ${y + f} V${y + ch - r} A${r} ${r} 0 0 1 ${x + cw - r} ${y + ch} H${x + r} A${r} ${r} 0 0 1 ${x} ${y + ch - r} V${y + r} A${r} ${r} 0 0 1 ${x + r} ${y} Z`
    const fold = `M${x + cw - f} ${y} L${x + cw} ${y + f} L${x + cw - f} ${y + f} Z`
    const sp = cw * 0.40
    return `<g>
      <path d="${card}" fill="${C.paper}"/>
      <path d="${fold}" fill="${C.accent}"/>
      <g transform="translate(${48 - sp / 2} ${y + ch * 0.52 - sp * 0.55}) scale(${sp / 100})"><path d="${SUIT.s}" fill="${C.cardInk}"/></g>
    </g>`
  }
  fs.writeFileSync(path.join(OUT, 'palm-icon.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">${rect(0, 0, 96, 96, C.ground, 22)}${body(18)}</svg>\n`)
  fs.writeFileSync(path.join(OUT, 'palm-icon-maskable.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">${rect(0, 0, 96, 96, C.ground)}${body(26)}</svg>\n`)
}

console.log('wrote', fs.readdirSync(OUT))
