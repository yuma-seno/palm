import sharp from 'sharp'
import { readFileSync } from 'node:fs'

const mk = (svgPath, size, out) =>
  sharp(readFileSync(svgPath), { density: (72 * size) / 192 })
    .resize(size, size)
    .png()
    .toFile(out)

await mk('public/icons/mark.svg', 192, 'public/icons/icon-192.png')
await mk('public/icons/mark.svg', 512, 'public/icons/icon-512.png')
await mk('public/icons/mark-maskable.svg', 512, 'public/icons/icon-512-maskable.png')

// Verify: dimensions, corner alpha, edge colour.
for (const f of ['icon-192.png', 'icon-512.png', 'icon-512-maskable.png']) {
  const path = `public/icons/${f}`
  const img = sharp(path)
  const { width, height } = await img.metadata()
  const raw = await img.raw().toBuffer()
  const ch = width * height === raw.length / 4 ? 4 : raw.length / (width * height)
  const px = (x, y) => {
    const i = (y * width + x) * ch
    return [raw[i], raw[i + 1], raw[i + 2], raw[i + 3]]
  }
  const corner = px(0, 0)
  const edge = px(Math.round(width / 2), 1)
  console.log(f, `${width}x${height}`, `channels=${ch}`, `corner=`, corner, `edge=`, edge)
}
