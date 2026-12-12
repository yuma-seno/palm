import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
const require = createRequire('/home/runner/work/palm/palm/package.json')
const sharp = require('sharp')

const SRC = '/home/runner/work/palm/palm/public/icons/mark.svg'
const svg = readFileSync(SRC)

async function render(size) {
  const density = (size / 96) * 72
  // read straight off the disk after the write below, so this is the committed file
  const buf = await sharp(svg, { density }).png().toFile(
    `/home/runner/work/palm/palm/public/icons/icon-${size === 512 ? 512 : size}.png`,
  )
  return buf
}

const INK = [7, 7, 8]
const PAPER = [246, 244, 238]
const lum = (px) => 0.2126 * px[0] + 0.7152 * px[1] + 0.0722 * px[2]
const inkL = lum(INK)
const paperL = lum(PAPER)
const cover = (px) => (lum(px) - inkL) / (paperL - inkL)

const at = (data, w, x, y) => {
  const i = (y * w + x) * 4
  return [data[i], data[i + 1], data[i + 2]]
}

/** Where the coverage on a line crosses half, to a fraction of a pixel. */
function crossing(samples) {
  for (let i = 1; i < samples.length; i++) {
    if (samples[i - 1].c < 0.5 && samples[i].c >= 0.5) {
      const t = (0.5 - samples[i - 1].c) / (samples[i].c - samples[i - 1].c)
      return samples[i - 1].p + t
    }
  }
  return null
}
/** The same crossing, met from the far end: the last place the line is card. */
function crossingBack(samples) {
  const back = [...samples].reverse()
  for (let i = 1; i < back.length; i++) {
    if (back[i - 1].c < 0.5 && back[i].c >= 0.5) {
      const t = (0.5 - back[i - 1].c) / (back[i].c - back[i - 1].c)
      return back[i - 1].p - t
    }
  }
  return null
}

function bboxIn96(data, w, h) {
  const midY = Math.floor(h / 2)
  const midX = Math.floor(w / 2)
  const row = []
  for (let x = 0; x < w; x++) row.push({ p: x, c: cover(at(data, w, x, midY)) })
  const col = []
  for (let y = 0; y < h; y++) col.push({ p: y, c: cover(at(data, w, midX, y)) })
  const left = crossing(row)
  const right = crossingBack(row)
  const top = crossing(col)
  const bottom = crossingBack(col)
  const u = 96 / w
  return {
    px: { left, right, top, bottom },
    units: { left: left * u, right: right * u, top: top * u, bottom: bottom * u },
  }
}

const DESIGN = { left: 25.77777777777778, right: 70.22222222222223, top: 16, bottom: 80 }

const out = []
for (const size of [180, 192, 512]) {
  await render(size)
  const { data, info } = await sharp(`/home/runner/work/palm/palm/public/icons/icon-${size}.png`)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  const b = bboxIn96(data, info.width, info.height)
  const d = {
    left: b.units.left - DESIGN.left,
    right: b.units.right - DESIGN.right,
    top: b.units.top - DESIGN.top,
    bottom: b.units.bottom - DESIGN.bottom,
  }
  out.push({ size, ...b })
  console.log(
    `${size}px: left ${b.units.left.toFixed(2)} right ${b.units.right.toFixed(2)} ` +
      `top ${b.units.top.toFixed(2)} bottom ${b.units.bottom.toFixed(2)} (96 box) | ` +
      `delta l${d.left.toFixed(2)} r${d.right.toFixed(2)} t${d.top.toFixed(2)} b${d.bottom.toFixed(2)}`,
  )
  console.log(`   px: ${b.px.left.toFixed(2)}..${b.px.right.toFixed(2)} x ${b.px.top.toFixed(2)}..${b.px.bottom.toFixed(2)}`)
}
