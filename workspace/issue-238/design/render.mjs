import sharp from '/home/runner/work/palm/palm/node_modules/sharp/dist/index.mjs'
import { readFileSync } from 'node:fs'
const [, , ...names] = process.argv
for (const name of names) {
  const svg = readFileSync(`/tmp/atomaton-workspace/design/${name}.svg`)
  for (const width of [844, 1688]) {
    await sharp(svg, { density: 384 })
      .resize({ width })
      .png()
      .toFile(`/tmp/atomaton-workspace/design/${name}${width === 1688 ? '@2x' : ''}.png`)
  }
  console.log(`rendered ${name}`)
}
