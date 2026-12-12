import fs from 'node:fs'
import path from 'node:path'
import subsetFont from '/tmp/fontwork/node_modules/subset-font/index.js'

const D = '/tmp/atomaton-workspace/design2'
const files = fs.readdirSync(D).filter((f) => f.endsWith('.svg'))

// Every character any of the screens draws, plus the montage's captions.
const chars = new Set(
  ' !"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~' +
  '〜・「」（）→‹›…—–％',
)
for (const f of files) {
  const s = fs.readFileSync(path.join(D, f), 'utf8')
  for (const m of s.matchAll(/<text[^>]*>([^<]*)<\/text>/g)) for (const c of m[1]) chars.add(c)
}
// captions the montage draws in HTML
const sheet = fs.readFileSync(path.join(D, 'sheet.mjs'), 'utf8')
for (const m of sheet.matchAll(/'([^']*)'/g)) for (const c of m[1]) chars.add(c)
for (const m of sheet.matchAll(/`([^`]*)`/g)) for (const c of m[1]) chars.add(c)
for (const c of '成績の説明、項目。ボタン') chars.add(c)

const font = fs.readFileSync('/tmp/fontwork/NotoSansJP-VF.otf')
const woff2 = await subsetFont(font, [...chars].join(''), { targetFormat: 'woff2' })
const b64 = woff2.toString('base64')
const style = `<style>@font-face{font-family:Palm;src:url(data:font/woff2;base64,${b64}) format("woff2");font-weight:100 900;font-display:block;}</style>`
fs.writeFileSync(path.join(D, 'font.css'),
  `@font-face{font-family:Palm;src:url(data:font/woff2;base64,${b64}) format("woff2");font-weight:100 900;font-display:block;}`)

let n = 0
for (const f of files) {
  const p = path.join(D, f)
  const s = fs.readFileSync(p, 'utf8')
  const i = s.indexOf('<style>') === -1 ? s.indexOf('<style>') : s.indexOf('<style>')
  const start = s.indexOf('<style>')
  const end = s.indexOf('</style>') + '</style>'.length
  if (start === -1) { console.log('no style', f); continue }
  fs.writeFileSync(p, s.slice(0, start) + style + s.slice(end))
  n += 1
}
console.log('chars', chars.size, 'woff2', woff2.length, 'files', n)
