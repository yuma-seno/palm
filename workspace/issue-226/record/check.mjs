// Dev scratch: decode the first image of a GIF with an independent LZW decoder,
// and say whether it reconstructs the whole frame. The browser is the final
// judge, but this finds an off-by-one in the bit stream in one second.
import { readFileSync } from 'node:fs'

const file = readFileSync(process.argv[2])
const colors = 1 << ((file[10] & 7) + 1)
let at = 13 + colors * 3
const subBlocks = () => {
  const parts = []
  while (file[at] !== 0) {
    const length = file[at]
    parts.push(file.subarray(at + 1, at + 1 + length))
    at += 1 + length
  }
  at++
  return Buffer.concat(parts)
}

function decode(bytes, minCodeSize) {
  const clear = 1 << minCodeSize
  const eoi = clear + 1
  let codeSize = minCodeSize + 1
  let table = []
  let next = clear + 2
  let last = null
  let bitPos = 0
  const read = () => {
    let value = 0
    for (let i = 0; i < codeSize; i++) {
      value |= ((bytes[bitPos >> 3] >> (bitPos & 7)) & 1) << i
      bitPos++
    }
    return value
  }
  const reset = () => {
    codeSize = minCodeSize + 1
    table = []
    for (let i = 0; i < clear; i++) table[i] = [i]
    next = clear + 2
  }
  reset()
  if (read() !== clear) return { error: 'no leading clear' }
  const out = []
  for (let guard = 0; guard < 2_000_000; guard++) {
    const code = read()
    if (code === eoi) return { out }
    if (code === clear) {
      reset()
      last = null
      continue
    }
    let entry
    if (code < next && table[code]) entry = table[code]
    else if (code === next && last) entry = [...last, last[0]]
    else return { error: `bad code ${code} at next ${next} after ${out.length}px` }
    out.push(...entry)
    if (last) {
      table[next++] = [...last, entry[0]]
      if (next > (1 << codeSize) - 1 && codeSize < 12) codeSize++
    }
    last = entry
  }
  return { error: 'no end code' }
}

let frames = 0
let good = 0
while (at < file.length) {
  const kind = file[at]
  if (kind === 0x3b) break
  if (kind === 0x21) {
    at += 2
    subBlocks()
    continue
  }
  if (kind === 0x2c) {
    at++
    const width = file.readUInt16LE(at + 4)
    const height = file.readUInt16LE(at + 6)
    at += 9
    const minCodeSize = file[at++]
    const result = decode(subBlocks(), minCodeSize)
    if (result.out === undefined || result.out.length !== width * height) {
      console.log(`frame ${frames}: FAILED ${result.error ?? result.out.length + ' px'}`)
      process.exit(1)
    }
    frames++
    good++
  }
  break
}
console.log(`${good}/${frames} frames decode to their full ${file.length} bytes`)
