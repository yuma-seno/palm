import { createRequire } from 'node:module'
const require = createRequire('/home/runner/work/palm/palm/package.json')
const sharp = require('sharp')

const INK = 0.2126 * 7 + 0.7152 * 7 + 0.0722 * 8
const PAPER = 0.2126 * 246 + 0.7152 * 244 + 0.0722 * 238
const at = (d, w, x, y) => {
  const i = (y * w + x) * 4
  return 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]
}
const cover = (l) => (l - INK) / (PAPER - INK)

function cross(samples) {
  for (let i = 1; i < samples.length; i++) {
    if (samples[i - 1].c < 0.5 && samples[i].c >= 0.5) {
      return samples[i - 1].p + (0.5 - samples[i - 1].c) / (samples[i].c - samples[i - 1].c)
    }
  }
  return null
}
function crossBack(samples) {
  const b = [...samples].reverse()
  for (let i = 1; i < b.length; i++) {
    if (b[i - 1].c < 0.5 && b[i].c >= 0.5) {
      return b[i - 1].p - (0.5 - b[i - 1].c) / (b[i].c - b[i - 1].c)
    }
  }
  return null
}

const DESIGN = { left: 25.77777777777778, right: 70.22222222222223, top: 16, bottom: 80 }
for (const size of [180, 192, 512]) {
  const p = `merged/icon-${size}.png`
  const { data, info } = await sharp(p).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const row = [], col = []
  const midY = Math.floor(info.height / 2), midX = Math.floor(info.width / 2)
  for (let x = 0; x < info.width; x++) row.push({ p: x, c: cover(at(data, info.width, x, midY)) })
  for (let y = 0; y < info.height; y++) col.push({ p: y, c: cover(at(data, info.width, midX, y)) })
  const u = 96 / info.width
  const b = { left: cross(row) * u, right: crossBack(row) * u, top: cross(col) * u, bottom: crossBack(col) * u }
  const d = [b.left - DESIGN.left, b.right - DESIGN.right, b.top - DESIGN.top, b.bottom - DESIGN.bottom]
  console.log(
    `${size}px ${info.width}x${info.height}: x ${b.left.toFixed(2)}..${b.right.toFixed(2)} ` +
      `y ${b.top.toFixed(2)}..${b.bottom.toFixed(2)} | max delta ${Math.max(...d.map(Math.abs)).toFixed(2)}`,
  )
}
