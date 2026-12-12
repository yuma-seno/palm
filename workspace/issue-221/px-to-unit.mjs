// Wrap the design px of the screens a player reads in the frame's helpers:
// a length becomes u(px) (a share of the frame), a word becomes t(px) (its own
// px up to the design's width, a share below it). One pass, then the diff is
// read by hand — this is not a tool the repository keeps.
import { readFileSync, writeFileSync } from 'node:fs'

const LEN = [
  'padding', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
  'paddingBlock', 'paddingInline',
  'margin', 'marginTop', 'marginRight', 'marginBottom', 'marginLeft',
  'marginBlock', 'marginInline',
  'gap', 'rowGap', 'columnGap',
  'top', 'bottom', 'left', 'right', 'inset',
  'width', 'height', 'minWidth', 'minHeight', 'maxWidth', 'maxHeight',
  'borderRadius',
]
const TEXT = ['fontSize', 'lineHeight']

const names = [...TEXT, ...LEN].join('|')
const number = new RegExp(`(\\b(?:${names}))(\\s*:\\s*)(-?\\d+(?:\\.\\d+)?)(?=\\s*[,}\\n])`, 'g')

for (const path of process.argv.slice(2)) {
  const before = readFileSync(path, 'utf8')
  const after = before.replace(number, (whole, name, colon, value) => {
    if (Number(value) === 0) return whole
    return `${name}${colon}${TEXT.includes(name) ? 't' : 'u'}(${value})`
  })
  if (after !== before) writeFileSync(path, after)
  const changed = before.split('\n').filter((line, i) => line !== after.split('\n')[i]).length
  console.log(`${path}: ${changed} line(s)`)
}
