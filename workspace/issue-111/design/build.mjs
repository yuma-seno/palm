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
    ${rect(x + w * 0.075, y + w * 0.075, w * 0.85, h - w * 0.15, 'none', w * 0.055, `stroke="${C.ground}" stroke-opacity="0.20" stroke-width="1.2"`)}
    <g transform="translate(${x + w * 0.5 - w * 0.15} ${y + h * 0.5 - w * 0.18}) scale(${(w * 0.3) / 100})"><path d="${SUIT.s}" fill="${C.ground}" fill-opacity="0.20"/></g>
  </g>`
}

const defsHatch = `<defs>
  <pattern id="hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
    <line x1="0" y1="0" x2="0" y2="7" stroke="${C.ground}" stroke-opacity="0.3" stroke-width="1.4"/>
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

function qrGlyph({ x, y, s, fg, bg }) {
  const m = s / 21
  const finder = (gx, gy) =>
    `<rect x="${gx * m}" y="${gy * m}" width="${7 * m}" height="${7 * m}" rx="${m * 0.8}" fill="${fg}"/>` +
    `<rect x="${(gx + 1) * m}" y="${(gy + 1) * m}" width="${5 * m}" height="${5 * m}" fill="${bg}"/>` +
    `<rect x="${(gx + 2) * m}" y="${(gy + 2) * m}" width="${3 * m}" height="${3 * m}" fill="${fg}"/>`
  const dots = [[9, 2], [11, 4], [9, 6], [2, 9], [4, 11], [6, 9], [9, 9], [11, 11], [13, 9], [15, 11], [17, 13], [13, 13], [17, 17], [11, 15], [15, 15], [9, 17], [19, 3], [12, 18], [18, 9], [7, 13], [13, 6]]
  return `<g transform="translate(${x} ${y})">${rect(0, 0, s, s, bg, s * 0.1)}${finder(1, 1)}${finder(13, 1)}${finder(1, 13)}${dots.map(([dx, dy]) => `<rect x="${dx * m}" y="${dy * m}" width="${m}" height="${m}" fill="${fg}"/>`).join('')}</g>`
}

const head = (w, h) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><style>__FONT__</style>${defsHatch}${rect(0, 0, w, h, C.ground)}`

function write(name, body) {
  fs.writeFileSync(path.join(OUT, name), body + '</svg>\n')
}

/* ---------------- 01 home ---------------- */
function homeScreen({ signedIn }) {
  const w = 390, h = 844
  let s = head(w, h)
  s += `<g transform="translate(24 38) scale(0.28)">
    <path d="M12 22 a12 12 0 0 1 12 -12 h32 l24 24 v54 a12 12 0 0 1 -12 12 h-44 a12 12 0 0 1 -12 -12 Z" fill="${C.paper}"/>
    <path d="M56 10 l24 24 h-14 a10 10 0 0 1 -10 -10 Z" fill="${C.accent}"/>
    <g transform="translate(31 46) scale(0.34)"><path d="${SUIT.s}" fill="${C.cardInk}"/></g>
  </g>`
  s += text({ x: 66, y: 60, size: 11, weight: 700, tracking: '0.12em', text: 'PALM POKER' })
  if (!signedIn) s += text({ x: 366, y: 60, size: 13, weight: 500, fill: C.muted, anchor: 'end', text: 'ログイン' })

  // the one thing to do, as a card rather than a landing-page hero
  const top = 232
  s += rect(24, top, 342, 200, C.paper, 28)
  s += text({ x: 48, y: top + 82, size: 30, weight: 600, tracking: '-0.02em', fill: C.cardInk, text: signedIn ? '卓を開く' : '卓に入る' })
  s += text({ x: 48, y: top + 116, size: 12.5, weight: 400, fill: C.subOnPaper, text: signedIn ? '友達に QR を見せる' : 'QR か 4 文字のコード' })
  s += qrGlyph({ x: 252, y: top + 56, s: 88, fg: C.cardInk, bg: C.paper })

  // the other way in
  const other = top + 216
  s += rect(24, other, 342, 112, C.surf, 24)
  s += text({ x: 48, y: other + 52, size: 17, weight: 500, text: signedIn ? '卓に入る' : '卓を開く' })
  s += text({ x: 48, y: other + 78, size: 12, weight: 400, fill: C.muted, text: signedIn ? 'QR か 4 文字のコード' : '友達に QR を見せる' })
  if (!signedIn) {
    s += rect(270, other + 43, 72, 26, C.surf2, 13)
    s += text({ x: 306, y: other + 61, size: 10.5, weight: 600, fill: C.muted, anchor: 'middle', text: 'パスキー' })
  }

  // a signed-in top carries the record; a guest one does not pretend to
  if (signedIn) {
    const stats = other + 128
    s += rect(24, stats, 342, 140, C.surf, 22)
    s += text({ x: 48, y: stats + 38, size: 12, weight: 500, fill: C.muted, text: '成績' })
    const cols = [['128', 'ハンド', 48], ['24%', 'VPIP', 178], ['20%', 'PFR', 288]]
    for (const [n, l, x] of cols) {
      s += text({ x, y: stats + 96, size: 34, weight: 300, tracking: '-0.03em', text: n })
      s += text({ x, y: stats + 118, size: 10, weight: 500, fill: C.muted, text: l })
    }
  }

  s += text({ x: 195, y: 790, size: 11, weight: 400, fill: C.faint, anchor: 'middle', text: 'スマホを伏せて、卓を囲む' })
  return s
}
write('palm-home.svg', homeScreen({ signedIn: false }))
write('palm-home-me.svg', homeScreen({ signedIn: true }))

/* ---------------- 05 table ---------------- */
{
  const w = 390, h = 844
  let s = head(w, h)
  s += text({ x: 24, y: 60, size: 12, weight: 600, tracking: '0.14em', fill: C.ink, text: '7QF2' })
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
  s += faceCard({ x: 116, y: 150, w: 84, rank: 'A', suit: 's', rot: -4 })
  s += faceCard({ x: 190, y: 148, w: 84, rank: 'K', suit: 'h', rot: 3 })

  s += text({ x: 195, y: 336, size: 30, weight: 500, anchor: 'middle', text: 'フラッシュ' })
  s += text({ x: 195, y: 416, size: 64, weight: 300, tracking: '-0.03em', fill: C.accent, anchor: 'middle', text: '+375' })
  s += chipStack({ x: 156, y: 470, w: 34, count: 3 })
  s += text({ x: 182, y: 478, size: 15, weight: 400, fill: C.muted, text: '1,875' })

  s += pill({ x: 24, y: 636, w: 342, h: 60, label: '次の手を配る', kind: 'primary', size: 17, weight: 600 })
  s += text({ x: 195, y: 760, size: 13, weight: 500, fill: C.muted, anchor: 'middle', text: '退室する' })
  write('palm-showdown.svg', s)
}

/* ---------------- direction board ---------------- */
{
  const w = 1200, h = 1530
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
  s += text({ x: 64, y: 826, size: 32, weight: 500, text: '卓に入る' })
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
  s += pill({ x: 64, y: 976, w: 230, h: 56, label: '卓に入る', kind: 'primary', size: 15, weight: 600 })
  s += pill({ x: 312, y: 976, w: 230, h: 56, label: '卓を開く', kind: 'quiet', size: 15, weight: 500 })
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
    '5  文言は行動だけ。説明と、言い換えの重複を置かない。',
    '6  画面はテーブルを映さない。自分の席に要るものだけを置く。',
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


/* ================= screens v2 (the player's seat) ================= */

const CALL_Y = 430

function topLine({ code = '7QF2', seat = '3番', status = null, dim = false }) {
  let s = text({ x: 24, y: 76, size: 12, weight: 600, tracking: '0.18em', fill: C.muted, text: code })
  s += text({ x: 366, y: 76, size: 11, weight: 500, fill: C.faint, anchor: 'end', text: seat })
  if (status) {
    s += text({
      x: 195, y: 76, size: 11.5, weight: 600, tracking: '0.14em',
      fill: dim ? C.muted : C.accent, anchor: 'middle', text: status,
    })
  }
  return s
}

function dealerBar(label) {
  return (
    rect(24, 96, 342, 52, C.paper, 26) +
    text({ x: 46, y: 128, size: 9.5, weight: 700, tracking: '0.16em', fill: C.subOnPaper, text: 'ディーラー' }) +
    text({ x: 344, y: 129, size: 15, weight: 600, fill: C.cardInk, anchor: 'end', text: label })
  )
}

function holeBacks(y = 104) {
  return (
    backCardClipped({ x: 24, y, w: 88, rot: -5, id: 'h1' }) +
    backCardClipped({ x: 86, y: y - 8, w: 88, rot: 4, id: 'h2' })
  )
}

/** The line your chips meet when they call; everything past it is a raise. */
function callLine({ dim = false }) {
  const f = dim ? 0.45 : 1
  let s = line(24, CALL_Y, 366, CALL_Y, C.ink, 1, 0.13 * f, '4 6')
  s += line(354, CALL_Y, 366, CALL_Y, C.ink, 2, 0.4 * f)
  s += text({
    x: 366, y: CALL_Y - 12, size: 12, weight: 500,
    fill: dim ? C.faint : C.muted, anchor: 'end', text: 'コール 250',
  })
  return s
}

function tableScreen({ status = null, dim = false, bar = null, chipsY = 656, wager = null, stack = '1,250', hint = null }) {
  let s = head(390, 844)
  s += topLine({ status, dim })
  if (bar) s += dealerBar(bar)
  const shift = bar ? 74 : 0

  s += text({ x: 366, y: 116 + shift, size: 10, weight: 600, tracking: '0.16em', fill: C.faint, anchor: 'end', text: 'ポット' })
  s += text({ x: 366, y: 140 + shift, size: 17, weight: 400, anchor: 'end', text: '1,250' })

  s += holeBacks(104 + shift)
  s += callLine({ dim })

  if (wager) {
    s += text({ x: 195, y: 268, size: 12, weight: 700, tracking: '0.14em', fill: C.accent, anchor: 'middle', text: 'レイズ' })
    s += text({ x: 195, y: 328, size: 54, weight: 300, tracking: '-0.03em', anchor: 'middle', text: wager })
  }
  if (hint) s += text({ x: 195, y: 604, size: 10.5, weight: 500, fill: C.faint, anchor: 'middle', text: hint })

  s += chipStack({ x: 195, y: chipsY, w: 66, count: 3 })
  s += text({ x: 195, y: 778, size: 92, weight: 300, tracking: '-0.04em', anchor: 'middle', text: stack })
  return s
}

write('palm-table.svg', tableScreen({ status: 'あなたの番', hint: '上へ運ぶ' }))
write('palm-table-raise.svg', tableScreen({
  status: 'あなたの番', chipsY: 392, wager: '750',
}))
write('palm-table-wait.svg', tableScreen({ status: '2番の番', dim: true }))
write('palm-table-dealer.svg', tableScreen({ bar: '場を開く', dim: true }))

/* ---------------- 02 create ---------------- */
{
  let s = head(390, 844)
  s += text({ x: 24, y: 76, size: 13, weight: 500, fill: C.muted, text: '友達を呼ぶ' })
  s += rect(65, 132, 260, 260, C.paper, 26)
  s += qrGlyph({ x: 91, y: 158, s: 208, fg: C.cardInk, bg: C.paper })
  s += text({ x: 193, y: 458, size: 34, weight: 300, tracking: '0.26em', anchor: 'middle', fill: C.ink, text: '7QF2' })
  s += text({ x: 195, y: 502, size: 11, weight: 500, fill: C.faint, anchor: 'middle', text: 'ブラインド 5 / 10 ・ 6人まで' })
  s += rect(95, 548, 200, 48, 'none', 24, `stroke="${C.ink}" stroke-opacity="0.22"`)
  s += text({ x: 195, y: 578, size: 13, weight: 500, anchor: 'middle', text: 'リンクを共有' })
  s += pill({ x: 24, y: 690, w: 342, h: 58, label: 'ディーラー画面を開く', kind: 'primary', size: 15, weight: 600 })
  write('palm-create.svg', s)
}

/* ---------------- 03 join ---------------- */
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
    `<path d="M${x} ${y + sy * 26} V${y} H${x + sx * 26}" fill="none" stroke="${C.accent}" stroke-width="2.5"/>`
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

/* ---------------- 04 seat wait ---------------- */
{
  let s = head(390, 844)
  s += topLine({})
  const cx = 195, cy = 330, r = 118
  s += `<circle cx="${cx}" cy="${cy}" r="64" fill="${C.surf}" stroke="${C.ink}" stroke-opacity="0.05"/>`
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
  s += text({ x: 195, y: 524, size: 15, weight: 500, anchor: 'middle', text: '3番に着席しました' })
  s += text({ x: 195, y: 558, size: 13, weight: 400, fill: C.muted, anchor: 'middle', text: 'あなたが配ります' })
  s += text({ x: 195, y: 592, size: 11, weight: 500, fill: C.faint, anchor: 'middle', text: '2人が着席' })
  s += pill({ x: 95, y: 632, w: 200, h: 54, label: '配る', kind: 'primary', size: 15, weight: 600 })
  s += text({ x: 24, y: 800, size: 12, weight: 500, fill: C.muted, text: '退出する' })
  write('palm-wait.svg', s)
}

/* ---------------- 09 showdown ---------------- */
{
  let s = head(390, 844)
  s += topLine({})
  s += faceCard({ x: 74, y: 150, w: 118, rank: 'A', suit: 's', rot: -5 })
  s += faceCard({ x: 178, y: 144, w: 118, rank: 'K', suit: 'h', rot: 4 })
  s += text({ x: 195, y: 396, size: 17, weight: 500, anchor: 'middle', text: 'フラッシュ' })
  s += text({ x: 195, y: 456, size: 44, weight: 300, tracking: '-0.03em', fill: C.accent, anchor: 'middle', text: '+375' })
  s += pill({ x: 24, y: 526, w: 342, h: 56, label: '次のハンドを配る', kind: 'primary', size: 15, weight: 600 })
  s += text({ x: 195, y: 636, size: 10, weight: 600, tracking: '0.18em', fill: C.faint, anchor: 'middle', text: 'スタック' })
  s += chipStack({ x: 195, y: 676, w: 52, count: 3 })
  s += text({ x: 195, y: 768, size: 64, weight: 300, tracking: '-0.04em', anchor: 'middle', text: '1,875' })
  s += text({ x: 24, y: 808, size: 12, weight: 500, fill: C.muted, text: '退室する' })
  write('palm-showdown.svg', s)
}

/* ---------------- 10 board (landscape, display only) ---------------- */
{
  const w = 844, h = 390
  let s = head(w, h)
  s += text({ x: 32, y: 46, size: 13, weight: 700, tracking: '0.22em', fill: C.ink, text: '7QF2' })
  s += text({ x: 112, y: 46, size: 12, weight: 500, fill: C.muted, text: 'フロップ' })
  s += text({ x: 812, y: 46, size: 11, weight: 500, fill: C.faint, anchor: 'end', text: 'ブラインド 5 / 10' })

  s += text({ x: 422, y: 76, size: 10, weight: 600, tracking: '0.18em', fill: C.faint, anchor: 'middle', text: 'ポット' })
  s += text({ x: 422, y: 114, size: 40, weight: 300, tracking: '-0.03em', fill: C.accent, anchor: 'middle', text: '1,250' })

  const cw = 80, gap = 8, x0 = 422 - (5 * cw + 4 * gap) / 2, by = 142
  const board = [['Q', 'h'], ['9', 'h'], ['3', 'h'], null, null]
  board.forEach((c, i) => {
    const x = x0 + i * (cw + gap)
    if (c) s += faceCard({ x, y: by, w: cw, rank: c[0], suit: c[1] })
    else s += rect(x, by, cw, cw * 1.44, 'none', 8, `stroke="${C.ink}" stroke-opacity="0.10"`)
  })

  const seats = [
    { seat: 1, x: 72, y: 200 },
    { seat: 2, x: 250, y: 322, mark: 'フォールド' },
    { seat: 3, x: 594, y: 322, btn: true },
    { seat: 4, x: 772, y: 200, mark: 'オールイン' },
    { seat: 5, x: 594, y: 76 },
    { seat: 6, x: 250, y: 76 },
  ]
  for (const p of seats) {
    s += text({
      x: p.x, y: p.y, size: 12.5, weight: 600, tracking: '0.06em',
      fill: p.btn ? C.ink : C.muted, anchor: 'middle',
      text: `${p.seat}番${p.btn ? ' ・ BTN' : ''}`,
    })
    if (p.mark) s += text({ x: p.x, y: p.y + 20, size: 11, weight: 500, fill: C.faint, anchor: 'middle', text: p.mark })
  }

  s += text({ x: 32, y: 366, size: 12, weight: 500, fill: C.faint, text: '場を開くのを待っています' })
  write('palm-board.svg', s)
}
