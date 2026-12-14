import * as fontkit from 'fontkit'
import { readFileSync } from 'node:fs'

const REG = '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
const BOLD = '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc'
const face = (path, name) => {
  const c = fontkit.openSync(path)
  const f = c.fonts.find((x) => x.postscriptName === name)
  if (!f) throw new Error(name)
  return f
}
const reg = face(REG, 'NotoSansCJKjp-Regular')
const bold = face(BOLD, 'NotoSansCJKjp-Bold')
const em = (font, text) => {
  let total = 0
  for (const ch of text) total += font.glyphForCodePoint(ch.codePointAt(0)).advanceWidth / font.unitsPerEm
  return total
}
const model = (text, size, tracking, weight) => {
  const font = Number(weight) >= 600 ? bold : reg
  return em(font, text) * size + tracking * size * [...text].length
}

const dump = JSON.parse(readFileSync('/tmp/atomaton-workspace/dump.json', 'utf8'))
const rows = []
for (const [where, texts] of Object.entries(dump)) {
  for (const t of texts) {
    const m = model(t.text, t.size, t.tracking, t.weight)
    rows.push({ where, ...t, model: Math.round(m * 100) / 100, ratio: m / t.width })
  }
}
// One line only: a wrapped word is as wide as its box, not as its text.
const lines = rows.filter((r) => r.model <= r.parent + 0.5 && r.model > 1)
lines.sort((a, b) => b.ratio - a.ratio)
console.log('compared', lines.length, 'of', rows.length)
console.log('model / browser: min', lines[lines.length - 1].ratio.toFixed(3), 'max', lines[0].ratio.toFixed(3))
const over10 = lines.filter((r) => r.ratio > 1.08)
console.log('more than 8% wider than the browser:', over10.length)
for (const r of over10.slice(0, 12)) console.log(' ', r.where, JSON.stringify(r.text), r.size, r.tracking, r.weight, 'model', r.model, 'browser', r.width)
const under = lines.filter((r) => r.ratio < 0.97)
console.log('narrower than the browser:', under.length)
for (const r of under.slice(0, 12)) console.log(' ', r.where, JSON.stringify(r.text), r.size, r.tracking, r.weight, 'model', r.model, 'browser', r.width)
