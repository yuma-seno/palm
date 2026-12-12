import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
const require = createRequire('/home/runner/work/palm/palm/package.json')
const sharp = require('sharp')

const [svgPath, outPath, sizeArg, densityArg] = process.argv.slice(2)
const size = Number(sizeArg)
const svg = readFileSync(svgPath)
const density = densityArg ? Number(densityArg) : (size / 96) * 72
const buf = await sharp(svg, { density }).png().toBuffer()
const meta = await sharp(buf).metadata()
await sharp(buf).toFile(outPath)
console.log(outPath, meta.width, meta.height)
