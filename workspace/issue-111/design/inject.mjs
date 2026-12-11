import fs from 'node:fs'
import path from 'node:path'
const subsetFont = (await import('/tmp/fontwork/node_modules/subset-font/index.js')).default

const OUT = '/tmp/atomaton-workspace/design/out'
const fontBuf = fs.readFileSync('/tmp/fontwork/NotoSansJP-VF.otf')

const files = fs.readdirSync(OUT).filter((f) => f.endsWith('.svg'))
const texts = files.map((f) => fs.readFileSync(path.join(OUT, f), 'utf8')).join('\n')
const chars = new Set()
for (const m of texts.matchAll(/<text[^>]*>([^<]*)<\/text>/g)) {
  for (const ch of m[1]) chars.add(ch)
}
// characters used in CSS/label strings and numerals, plus punctuation, just in case
for (const ch of '0123456789,+-.%/()（）・。、「」！？：；ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz 画面一覧自分の席と卓の中央後中手札役割合番待つホームログイン参加着席対局レイズショーダウンディーラー待機ハンド解散配るベットコールポットスタック項目説明') chars.add(ch)
const subset = await subsetFont(fontBuf, [...chars].join(''), { targetFormat: 'woff2' })
const b64 = Buffer.from(subset).toString('base64')
const fontCss = `@font-face{font-family:Palm;src:url(data:font/woff2;base64,${b64}) format("woff2");font-weight:100 900;font-display:block;}`

fs.writeFileSync('/tmp/atomaton-workspace/design/font.css', fontCss)

for (const f of files) {
  const p = path.join(OUT, f)
  let s = fs.readFileSync(p, 'utf8')
  if (s.includes('__FONT__')) {
    s = s.replace('__FONT__', fontCss)
    fs.writeFileSync(p, s)
  }
}
console.log('chars', chars.size, 'woff2 bytes', subset.length)
