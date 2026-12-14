import * as fontkit from 'fontkit'

const REG = '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
const BOLD = '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc'

function face(path, name) {
  const collection = fontkit.openSync(path)
  const font = collection.fonts.find((f) => f.postscriptName === name)
  if (font === undefined) throw new Error(`no ${name} in ${path}`)
  return font
}

const reg = face(REG, 'NotoSansCJKjp-Regular')
const bold = face(BOLD, 'NotoSansCJKjp-Bold')

console.log('unitsPerEm', reg.unitsPerEm, 'capHeight', reg.capHeight, 'ascent', reg.ascent)

function em(font, text) {
  let total = 0
  for (const ch of text) {
    const g = font.glyphForCodePoint(ch.codePointAt(0))
    total += (g.advanceWidth / font.unitsPerEm)
  }
  return total
}

function width(font, text, size, tracking = 0) {
  // CSS letter-spacing is added after every character, the last included.
  return em(font, text) * size + tracking * size * [...text].length
}

const cases = [
  ['en', 'Join a table', 38, -0.01, 'bold'],
  ['en', 'Join', 38, -0.01, 'bold'],
  ['es', 'Unirse a una mesa', 38, -0.01, 'bold'],
  ['es', 'Unirse', 38, -0.01, 'bold'],
  ['pt-BR', 'Entrar em uma mesa', 38, -0.01, 'bold'],
  ['pt-BR', 'Entrar', 38, -0.01, 'bold'],
  ['ja', '卓に入る', 38, -0.01, 'bold'],
  ['ko', '테이블 참가', 38, -0.01, 'bold'],
  ['zh-Hans', '加入牌桌', 38, -0.01, 'bold'],
  ['en', 'Open a table', 26, -0.01, 'bold'],
  ['es', 'Abrir una mesa', 26, -0.01, 'bold'],
  ['pt-BR', 'Abrir uma mesa', 26, -0.01, 'bold'],
  ['ko', '테이블 열기', 26, -0.01, 'bold'],
  ['zh-Hans', '开一张牌桌', 26, -0.01, 'bold'],
  ['ja', '卓を開く', 26, -0.01, 'bold'],
  ['en', 'Passkey', 12, 0, 'regular'],
  ['es', 'Passkey', 12, 0, 'regular'],
  ['zh-Hans', '通行密钥', 12, 0, 'regular'],
  ['ja', 'パスキー', 12, 0, 'regular'],
  ['en', 'PALM POKER', 13, 0.22, 'bold'],
  ['es', 'Iniciar sesión', 15, 0, 'regular'],
  ['pt-BR', 'Entrar', 15, 0, 'regular'],
  ['ja', 'ログイン', 15, 0, 'regular'],
  ['zh-Hans', '登录', 15, 0, 'regular'],
]

for (const [lang, text, size, tracking, weight] of cases) {
  const font = weight === 'bold' ? bold : reg
  console.log(
    `${lang.padEnd(8)} ${String(size).padStart(3)}px ${align(text)} ${width(font, text, size, tracking).toFixed(1)}`,
  )
}

function align(s) {
  return `"${s}"`.padEnd(24)
}
