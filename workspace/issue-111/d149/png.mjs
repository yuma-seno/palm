// Minimal PNG decode/encode for comparing the built screens against the design
// PNGs. 8-bit, colour types 2 (RGB) and 6 (RGBA), no interlace.
import { readFileSync, writeFileSync } from 'node:fs'
import { inflateSync, deflateSync } from 'node:zlib'

export function decode(path) {
  const b = readFileSync(path)
  let pos = 8
  let w = 0, h = 0, colorType = 0
  const idat = []
  while (pos < b.length) {
    const len = b.readUInt32BE(pos)
    const type = b.toString('ascii', pos + 4, pos + 8)
    const data = b.subarray(pos + 8, pos + 8 + len)
    if (type === 'IHDR') {
      w = data.readUInt32BE(0); h = data.readUInt32BE(4)
      if (data[8] !== 8 || data[12] !== 0) throw new Error('unsupported png')
      colorType = data[9]
    } else if (type === 'IDAT') idat.push(data)
    pos += 12 + len
  }
  const ch = colorType === 6 ? 4 : 3
  const raw = inflateSync(Buffer.concat(idat))
  const stride = w * ch
  const out = Buffer.alloc(w * h * 3)
  let prev = Buffer.alloc(stride)
  for (let y = 0; y < h; y += 1) {
    const filter = raw[y * (stride + 1)]
    const line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)))
    for (let i = 0; i < stride; i += 1) {
      const a = i >= ch ? line[i - ch] : 0
      const up = prev[i]
      const c = i >= ch ? prev[i - ch] : 0
      let v = line[i]
      if (filter === 1) v += a
      else if (filter === 2) v += up
      else if (filter === 3) v += (a + up) >> 1
      else if (filter === 4) {
        const p = a + up - c
        const pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - c)
        v += pa <= pb && pa <= pc ? a : pb <= pc ? up : c
      }
      line[i] = v & 0xff
    }
    for (let x = 0; x < w; x += 1) {
      out[(y * w + x) * 3] = line[x * ch]
      out[(y * w + x) * 3 + 1] = line[x * ch + 1]
      out[(y * w + x) * 3 + 2] = line[x * ch + 2]
    }
    prev = line
  }
  return { w, h, data: out }
}

export function encode(w, h, data) {
  const stride = w * 3
  const raw = Buffer.alloc(h * (stride + 1))
  for (let y = 0; y < h; y += 1) {
    raw[y * (stride + 1)] = 0
    data.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride)
  }
  const chunks = []
  const chunk = (type, body) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(body.length)
    const t = Buffer.from(type, 'ascii')
    const crcBody = Buffer.concat([t, body])
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(crcBody) >>> 0)
    return Buffer.concat([len, t, body, crc])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0
  chunks.push(chunk('IHDR', ihdr))
  chunks.push(chunk('IDAT', deflateSync(raw)))
  chunks.push(chunk('IEND', Buffer.alloc(0)))
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), ...chunks])
}

let TABLE = null
function crc32(buf) {
  if (!TABLE) {
    TABLE = new Int32Array(256)
    for (let n = 0; n < 256; n += 1) {
      let c = n
      for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
      TABLE[n] = c
    }
  }
  let c = -1
  for (const byte of buf) c = TABLE[(c ^ byte) & 0xff] ^ (c >>> 8)
  return c ^ -1
}

/** The ink box of everything inside a design-px rect that is not the ground. */
export function ink(img, rect, opts = {}) {
  const scale = opts.scale ?? 2
  const bg = opts.bg ?? [7, 7, 8]
  const tol = opts.tol ?? 12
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

/** Put two images side by side, at 1x, with a 1px divider. */
export function sideBySide(a, b) {
  const w = a.w + 2 + b.w
  const h = Math.max(a.h, b.h)
  const out = Buffer.alloc(w * h * 3)
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 3
      let r = 16, g = 16, bl = 16
      if (x < a.w && y < a.h) {
        const j = (y * a.w + x) * 3
        r = a.data[j]; g = a.data[j + 1]; bl = a.data[j + 2]
      } else if (x >= a.w + 2 && y < b.h) {
        const j = (y * b.w + (x - a.w - 2)) * 3
        r = b.data[j]; g = b.data[j + 1]; bl = b.data[j + 2]
      }
      out[i] = r; out[i + 1] = g; out[i + 2] = bl
    }
  }
  return { w, h, data: out }
}

export function write(img, path) {
  writeFileSync(path, encode(img.w, img.h, img.data))
}
