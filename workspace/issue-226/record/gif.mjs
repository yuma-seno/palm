// Dev scratch (not part of the repository): turn a folder of PNG screenshots
// into one animated GIF, so a clip can be pasted into a GitHub comment and play
// there. No dependency does this here (no ffmpeg, no ImageMagick, no ImageMagick
// bindings), so it is done by hand: PNG in with zlib, a median-cut palette, and
// the GIF's own LZW out.
//
//   node gif.mjs <framesDir> <out.gif> <scale> <delayMs> [fromFrame] [toFrame]
//
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'

const [dir, out, scaleArg = '1', delayArg = '70', fromArg, toArg] = process.argv.slice(2)
const scale = Number(scaleArg)
const delay = Math.round(Number(delayArg) / 10)

/** A PNG as RGBA, for the 8-bit non-interlaced screenshots Chromium gives us. */
function readPng(path) {
  const file = readFileSync(path)
  let at = 8
  let width = 0
  let height = 0
  let colorType = 6
  const parts = []
  while (at < file.length) {
    const length = file.readUInt32BE(at)
    const type = file.toString('ascii', at + 4, at + 8)
    const body = file.subarray(at + 8, at + 8 + length)
    if (type === 'IHDR') {
      width = body.readUInt32BE(0)
      height = body.readUInt32BE(4)
      if (body[8] !== 8 || body[12] !== 0) throw new Error(`${path}: only 8-bit, non-interlaced`)
      colorType = body[9]
    }
    if (type === 'IDAT') parts.push(body)
    at += 12 + length
  }
  const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : 0
  if (bpp === 0) throw new Error(`${path}: colour type ${colorType} is not supported`)
  const raw = inflateSync(Buffer.concat(parts))
  const stride = width * bpp
  const out = Buffer.alloc(width * height * 4)
  const line = Buffer.alloc(stride)
  const prev = Buffer.alloc(stride)
  let inAt = 0
  for (let y = 0; y < height; y++) {
    const filter = raw[inAt++]
    raw.copy(line, 0, inAt, inAt + stride)
    inAt += stride
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? line[x - bpp] : 0
      const b = prev[x]
      const c = x >= bpp ? prev[x - bpp] : 0
      switch (filter) {
        case 1: line[x] = (line[x] + a) & 255; break
        case 2: line[x] = (line[x] + b) & 255; break
        case 3: line[x] = (line[x] + ((a + b) >> 1)) & 255; break
        case 4: {
          const p = a + b - c
          const pa = Math.abs(p - a)
          const pb = Math.abs(p - b)
          const pc = Math.abs(p - c)
          line[x] = (line[x] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255
          break
        }
      }
    }
    for (let x = 0; x < width; x++) {
      const from = x * bpp
      const to = (y * width + x) * 4
      out[to] = line[from]
      out[to + 1] = line[from + 1]
      out[to + 2] = line[from + 2]
      out[to + 3] = bpp === 4 ? line[from + 3] : 255
    }
    line.copy(prev)
  }
  return { width, height, rgba: out }
}

/** A frame's pixels, box-averaged down by `scale`. */
function shrink(frame, scale) {
  if (scale === 1) return frame
  const width = Math.floor(frame.width / scale)
  const height = Math.floor(frame.height / scale)
  const rgba = Buffer.alloc(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let r = 0
      let g = 0
      let b = 0
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          const at = ((y * scale + dy) * frame.width + (x * scale + dx)) * 4
          r += frame.rgba[at]
          g += frame.rgba[at + 1]
          b += frame.rgba[at + 2]
        }
      }
      const n = scale * scale
      const to = (y * width + x) * 4
      rgba[to] = Math.round(r / n)
      rgba[to + 1] = Math.round(g / n)
      rgba[to + 2] = Math.round(b / n)
      rgba[to + 3] = 255
    }
  }
  return { width, height, rgba }
}

/** A palette of at most `size` colours, by median cut over a sample of pixels. */
function palette(frames, size) {
  const pixels = []
  for (const frame of frames) {
    for (let at = 0; at < frame.rgba.length; at += 4 * 7) {
      pixels.push([frame.rgba[at], frame.rgba[at + 1], frame.rgba[at + 2]])
    }
  }
  let boxes = [pixels]
  while (boxes.length < size) {
    let widest = -1
    let channel = 0
    let reach = 0
    boxes.forEach((box, index) => {
      for (let c = 0; c < 3; c++) {
        let low = 255
        let high = 0
        for (const pixel of box) {
          if (pixel[c] < low) low = pixel[c]
          if (pixel[c] > high) high = pixel[c]
        }
        if (high - low > reach && box.length > 1) {
          reach = high - low
          widest = index
          channel = c
        }
      }
    })
    if (widest < 0) break
    const box = boxes[widest].slice().sort((a, b) => a[channel] - b[channel])
    const middle = box.length >> 1
    boxes.splice(widest, 1, box.slice(0, middle), box.slice(middle))
  }
  return boxes
    .filter((box) => box.length > 0)
    .map((box) => {
      const sum = [0, 0, 0]
      for (const pixel of box) {
        sum[0] += pixel[0]
        sum[1] += pixel[1]
        sum[2] += pixel[2]
      }
      return [Math.round(sum[0] / box.length), Math.round(sum[1] / box.length), Math.round(sum[2] / box.length)]
    })
}

/** Each pixel as the nearest palette colour, remembered by its 5-bit self. */
function indices(frame, colors) {
  const cache = new Map()
  const out = Buffer.alloc(frame.width * frame.height)
  const nearest = (r, g, b) => {
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3)
    const known = cache.get(key)
    if (known !== undefined) return known
    let best = 0
    let distance = Infinity
    colors.forEach(([pr, pg, pb], index) => {
      const d = (pr - r) ** 2 + (pg - g) ** 2 + (pb - b) ** 2
      if (d < distance) {
        distance = d
        best = index
      }
    })
    cache.set(key, best)
    return best
  }
  for (let at = 0; at < frame.rgba.length; at += 4) {
    out[at / 4] = nearest(frame.rgba[at], frame.rgba[at + 1], frame.rgba[at + 2])
  }
  return out
}

/** The GIF's LZW, exactly the classic encoder: clear code, then codes that grow. */
function lzw(pixels, minCodeSize) {
  const clear = 1 << minCodeSize
  const end = clear + 1
  const bytes = []
  let bitBuffer = 0
  let bitCount = 0
  let codeSize = minCodeSize + 1
  let maxCode = (1 << codeSize) - 1
  const table = new Map()
  let free = clear + 2
  const emit = (code) => {
    bitBuffer |= code << bitCount
    bitCount += codeSize
    while (bitCount >= 8) {
      bytes.push(bitBuffer & 255)
      bitBuffer >>= 8
      bitCount -= 8
    }
  }
  emit(clear)
  let current = pixels[0]
  for (let i = 1; i < pixels.length; i++) {
    const pixel = pixels[i]
    const key = (current << 8) | pixel
    const known = table.get(key)
    if (known !== undefined) {
      current = known
      continue
    }
    emit(current)
    current = pixel
    if (free < 4096) {
      table.set(key, free++)
      if (free > maxCode + 1) {
        codeSize++
        maxCode = codeSize === 12 ? 4096 : (1 << codeSize) - 1
      }
    } else {
      emit(clear)
      table.clear()
      free = clear + 2
      codeSize = minCodeSize + 1
      maxCode = (1 << codeSize) - 1
    }
  }
  emit(current)
  emit(end)
  if (bitCount > 0) bytes.push(bitBuffer & 255)
  return Buffer.from(bytes)
}

function subBlocks(data) {
  const out = []
  for (let at = 0; at < data.length; at += 255) {
    const chunk = data.subarray(at, at + 255)
    out.push(Buffer.from([chunk.length]), chunk)
  }
  out.push(Buffer.from([0]))
  return Buffer.concat(out)
}

const files = readdirSync(dir)
  .filter((name) => name.endsWith('.png'))
  .sort()
  .slice(fromArg ? Number(fromArg) : 0, toArg ? Number(toArg) : undefined)
const frames = files.map((name) => shrink(readPng(`${dir}/${name}`), scale))
const { width, height } = frames[0]
const colors = palette(frames, 64)
const bits = Math.max(2, Math.ceil(Math.log2(colors.length)))
const tableSize = 1 << bits
while (colors.length < tableSize) colors.push([0, 0, 0])
const minCodeSize = Math.max(2, bits)

const parts = [Buffer.from('GIF89a')]
const header = Buffer.alloc(7)
header.writeUInt16LE(width, 0)
header.writeUInt16LE(height, 2)
header[4] = 0x80 | ((bits - 1) << 4) | (bits - 1)
header[5] = 0
header[6] = 0
parts.push(header)
parts.push(Buffer.from(colors.flat()))
parts.push(Buffer.from([0x21, 0xff, 0x0b, ...Buffer.from('NETSCAPE2.0'), 0x03, 0x01, 0x00, 0x00, 0x00]))

// A screen that has not changed is the same frame held longer, not thirty copies
// of it: the deal's first two seconds are a still preflop board, and a GIF that
// redraws it sixty times is a megabyte nobody watches.
const shots = []
for (const frame of frames) {
  const indexed = indices(frame, colors)
  const last = shots[shots.length - 1]
  if (last !== undefined && Buffer.compare(last.indexed, indexed) === 0) last.delay += delay
  else shots.push({ indexed, delay })
}

for (const shot of shots) {
  parts.push(Buffer.from([0x21, 0xf9, 0x04, 0x04, shot.delay & 255, shot.delay >> 8, 0, 0]))
  const descriptor = Buffer.alloc(10)
  descriptor[0] = 0x2c
  descriptor.writeUInt16LE(0, 1)
  descriptor.writeUInt16LE(0, 3)
  descriptor.writeUInt16LE(width, 5)
  descriptor.writeUInt16LE(height, 7)
  descriptor[9] = 0
  parts.push(descriptor)
  parts.push(Buffer.from([minCodeSize]))
  parts.push(subBlocks(lzw(shot.indexed, minCodeSize)))
}
parts.push(Buffer.from([0x3b]))

const file = Buffer.concat(parts)
writeFileSync(out, file)
console.log(`${out}: ${shots.length} frames (${frames.length} shots), ${width}x${height}, ${colors.length} colours, ${(file.length / 1024).toFixed(0)} KB`)
