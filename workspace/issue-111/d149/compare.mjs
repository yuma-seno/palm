// Compare a built screen against its design PNG, region by region, in design px.
// Usage: node compare.mjs [state ...]
import { decode } from './png.mjs'

const STATES = {
  'palm-table': { shot: '06', regions: {
    'bet-label': { x: 20, y: 138, w: 60, h: 24 },
    'stack-label': { x: 300, y: 138, w: 70, h: 24 },
    'bet-num': { x: 20, y: 160, w: 180, h: 120 },
    'stack-num': { x: 240, y: 160, w: 140, h: 80 },
    'turn': { x: 120, y: 70, w: 180, h: 50 },
    'badge': { x: 24, y: 64, w: 92, h: 52 },
    'btn-fold': { x: 20, y: 462, w: 116, h: 74 },
    'btn-call': { x: 137, y: 462, w: 116, h: 74 },
    'btn-raise': { x: 254, y: 462, w: 116, h: 74 },
    'cards': { x: 40, y: 570, w: 320, h: 260 },
  } },
  'palm-table-wait': { shot: '05', regions: {
    'bet-num': { x: 20, y: 160, w: 180, h: 120 },
    'stack-num': { x: 240, y: 160, w: 140, h: 80 },
    'turn': { x: 120, y: 70, w: 180, h: 50 },
    'action-row': { x: 12, y: 462, w: 366, h: 74 },
    'cards': { x: 40, y: 570, w: 320, h: 260 },
  } },
  'palm-table-check': { shot: '06n', regions: {
    'btn-check': { x: 18, y: 462, w: 172, h: 74 },
    'btn-raise': { x: 196, y: 462, w: 172, h: 74 },
    'fold-space': { x: 24, y: 470, w: 165, h: 58 },
  } },
  'palm-table-peek': { shot: '07', regions: {
    'odds-card': { x: 6, y: 600, w: 164, h: 200 },
    'odds-row1': { x: 20, y: 646, w: 140, h: 14 },
    'odds-row7': { x: 20, y: 766, w: 140, h: 14 },
    'card-left': { x: 168, y: 612, w: 60, h: 180 },
    'card-right': { x: 262, y: 612, w: 110, h: 180 },
    'cards': { x: 160, y: 610, w: 215, h: 180 },
  } },
}

const files = Object.keys(STATES)
const wanted = process.argv.slice(2)
for (const state of files) {
  if (wanted.length && !wanted.includes(state)) continue
  const conf = STATES[state]
  const design = decode(`/tmp/atomaton-workspace/d149/design-${state}.png`)
  const app = decode(`/tmp/d149/shot-${conf.shot}.png`)
  console.log(`\n=== ${state} (design) vs ?s=${conf.shot} (built)   ${design.w}x${design.h} / ${app.w}x${app.h}`)
  for (const [name, rect] of Object.entries(conf.regions)) {
    const d = ink(design, rect)
    const a = ink(app, rect)
    const f = (v) => (v === null ? 'none' : `[${v.x},${v.y} → ${v.r},${v.b}] ${v.w}x${v.h}`)
    let delta = ''
    if (d && a) {
      delta = ` Δx${(a.x - d.x).toFixed(1)} Δy${(a.y - d.y).toFixed(1)} Δr${(a.r - d.r).toFixed(1)} Δb${(a.b - d.b).toFixed(1)}`
    }
    console.log(`  ${name.padEnd(12)} design ${f(d).padEnd(34)} built ${f(a).padEnd(34)}${delta}`)
  }
}

function ink(img, rect) {
  const scale = 2
  const bg = [7, 7, 8]
  const tol = 12
  const x0 = Math.round(rect.x * scale), y0 = Math.round(rect.y * scale)
  const x1 = Math.min(img.w, Math.round((rect.x + rect.w) * scale))
  const y1 = Math.min(img.h, Math.round((rect.y + rect.h) * scale))
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  let count = 0
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const i = (y * img.w + x) * 3
      const d = Math.abs(img.data[i] - bg[0]) + Math.abs(img.data[i + 1] - bg[1]) + Math.abs(img.data[i + 2] - bg[2])
      if (d > tol) {
        count += 1
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  if (count === 0) return null
  return {
    x: +(minX / scale).toFixed(2), y: +(minY / scale).toFixed(2),
    r: +((maxX + 1) / scale).toFixed(2), b: +((maxY + 1) / scale).toFixed(2),
    w: +((maxX + 1 - minX) / scale).toFixed(2), h: +((maxY + 1 - minY) / scale).toFixed(2),
    count,
  }
}
