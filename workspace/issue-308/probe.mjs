import * as fontkit from 'fontkit'

const REG = '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
const BOLD = '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc'
for (const p of [REG, BOLD]) {
  const c = fontkit.openSync(p)
  console.log(p, c.constructor.name, c.fonts ? c.fonts.length : 'n/a', c.fonts ? c.fonts.map(f => f.postscriptName).join(', ') : '')
}
