const sharp = require('sharp')
const { readFileSync } = require('node:fs')

const mk = (svgPath, size, out) =>
  sharp(readFileSync(svgPath), { density: (72 * size) / 192 })
    .resize(size, size)
    .png()
    .toFile(out)

const jobs = [
  ['public/icons/mark.svg', 192, 'public/icons/icon-192.png'],
  ['public/icons/mark.svg', 512, 'public/icons/icon-512.png'],
  ['public/icons/mark-maskable.svg', 512, 'public/icons/icon-512-maskable.png'],
]
;(async () => {
  for (const [svg, size, out] of jobs) await mk(svg, size, out)
  for (const f of ['icon-192.png', 'icon-512.png', 'icon-512-maskable.png']) {
    const path = `public/icons/${f}`
    const img = sharp(path)
    const { width, height } = await img.metadata()
    const raw = await img.raw().toBuffer()
    const ch = raw.length / (width * height)
    const px = (x, y) => {
      const i = (y * width + x) * ch
      return [raw[i], raw[i + 1], raw[i + 2], raw[i + 3]]
    }
    console.log(f, `${width}x${height}`, `channels=${ch}`, 'corner=', px(0, 0), 'edge=', px(Math.round(width / 2), 1))
  }
})()
