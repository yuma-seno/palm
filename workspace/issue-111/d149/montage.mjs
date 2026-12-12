// Compose a strip of design-vs-built pairs and of the four built states, at 1x.
import { decode, encode } from './png.mjs'
import { writeFileSync } from 'node:fs'


/** Mean of each 2x2 block: the shots are 2x, the strip is 1x. */
function half(img) {
  const w = Math.floor(img.w / 2), h = Math.floor(img.h / 2)
  const data = Buffer.alloc(w * h * 3)
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const o = (y * w + x) * 3
      for (let c = 0; c < 3; c += 1) {
        const i = ((y * 2) * img.w + x * 2) * 3 + c
        data[o + c] = Math.round(
          (img.data[i] + img.data[i + 3] + img.data[i + img.w * 3] + img.data[i + img.w * 3 + 3]) / 4,
        )
      }
    }
  }
  return { w, h, data }
}

function crop(img, x0, y0, w, h) {
  const data = Buffer.alloc(w * h * 3)
  for (let y = 0; y < h; y += 1) {
    img.data.copy(data, y * w * 3, ((y0 + y) * img.w + x0) * 3, ((y0 + y) * img.w + x0 + w) * 3)
  }
  return { w, h, data }
}

function strip(images, gap = 2) {
  const w = images.reduce((n, i) => n + i.w, 0) + gap * (images.length - 1)
  const h = Math.max(...images.map((i) => i.h))
  const data = Buffer.alloc(w * h * 3, 20)
  let at = 0
  for (const img of images) {
    for (let y = 0; y < img.h; y += 1) img.data.copy(data, (y * w + at) * 3, y * img.w * 3, (y + 1) * img.w * 3)
    at += img.w + gap
  }
  return { w, h, data }
}

const [, , mode, out, ...args] = process.argv
const load = (p) => decode(p)

let images
if (mode === 'pair') {
  // pair <name> <design.png> <shot.png> <x> <y> <w> <h>
  const [designPath, shotPath, x, y, w, h] = args
  const design = half(load(designPath))
  const shot = half(load(shotPath))
  images = [crop(design, +x, +y, +w, +h), crop(shot, +x, +y, +w, +h)]
} else {
  images = args.map((p) => half(load(p)))
}

const out2 = strip(images)
writeFileSync(out, encode(out2.w, out2.h, out2.data))
console.log(out, out2.w, out2.h)
