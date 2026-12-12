/**
 * A strip of candidates for the top-left cue, at 4x: the code with a QR glyph at
 * 14 / 16 / 18 / 20, and the code inside a chip, so the sizes can be compared.
 */
import { writeFileSync, readFileSync } from 'node:fs'

const build = readFileSync('/tmp/atomaton-workspace/design179/build.mjs', 'utf8')
// Re-use the primitives by evaluating the module's own helpers is awkward; the
// glyph is small enough to restate.
const C = {
  ink: '#070708',
  raised: '#1c1c1f',
  fg: '#f6f4ee',
  muted: '#9a999e',
}
const round = (n, d = 2) => Number(n.toFixed(d))
const rect = (x, y, w, h, o = {}) => {
  const { r = 0, fill = 'none', stroke = null, width = 1, opacity = null } = o
  return `<rect x="${round(x)}" y="${round(y)}" width="${round(w)}" height="${round(h)}"${r ? ` rx="${r}"` : ''} fill="${fill}"${stroke === null ? '' : ` stroke="${stroke}" stroke-width="${width}"`}${opacity === null ? '' : ` opacity="${opacity}"`}/>`
}
const MODULES = [
  [9, 2], [11, 4], [9, 6], [2, 9], [4, 11], [6, 9], [9, 9], [11, 11],
  [13, 9], [15, 11], [17, 13], [13, 13], [17, 17], [11, 15], [15, 15],
  [9, 17], [19, 3], [12, 18], [18, 9], [7, 13], [13, 6],
]
function glyph(x, y, size, colour) {
  const u = size / 21
  const finder = (col, row) =>
    [
      rect(x + col * u, y + row * u, u * 7, u * 7, { r: u * 0.8, fill: colour }),
      rect(x + (col + 1) * u, y + (row + 1) * u, u * 5, u * 5, { fill: C.ink }),
      rect(x + (col + 2) * u, y + (row + 2) * u, u * 3, u * 3, { fill: colour }),
    ].join('')
  return [
    finder(1, 1),
    finder(13, 1),
    finder(1, 13),
    ...MODULES.map(([col, row]) => rect(x + col * u, y + row * u, u, u, { fill: colour })),
  ].join('')
}

const row = (i, size) => {
  const top = 20 + i * 46
  const baseline = top + 13 * 0.8
  return [
    `<text x="24" y="${round(baseline)}" font-size="13" fill="${C.muted}" letter-spacing="0.06em">7QF2</text>`,
    glyph(24 + 32 + 6, round(baseline - size), size, 'rgba(246,244,238,0.5)'),
    `<text x="140" y="${round(baseline)}" font-size="11" fill="${C.muted}">glyph ${size}</text>`,
  ].join('\n  ')
}

// The chip candidate: the code inside a raised face with a chevron (the seat
// chip's grammar on Table's header).
const chip = () => {
  const top = 20 + 4 * 46
  const baseline = top + 13 * 0.8
  return [
    rect(24, top - 9, 76, 31, { r: 15.5, fill: C.raised }),
    `<text x="36" y="${round(baseline)}" font-size="13" fill="${C.fg}" letter-spacing="0.06em">7QF2</text>`,
    `<path d="M84 ${round(baseline - 6)} l4 4 l-4 4" fill="none" stroke="${C.muted}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>`,
    `<text x="140" y="${round(baseline)}" font-size="11" fill="${C.muted}">chip + chevron</text>`,
  ].join('\n  ')
}

const rows = [14, 16, 18, 20].map((s, i) => row(i, s)).concat([chip()])

writeFileSync(
  '/tmp/atomaton-workspace/design179/out/cue-compare.svg',
  `<svg xmlns="http://www.w3.org/2000/svg" width="390" height="260" viewBox="0 0 390 260" font-family="Noto Sans JP">\n  ${rect(0, 0, 390, 260, { fill: C.ink })}\n  ${rows.join('\n  ')}\n</svg>\n`,
)
console.log(build.length > 0 ? 'ode' : '')
