#!/usr/bin/env node
/**
 * Paint a mock SVG to a PNG with the browser, so the vector can be looked at.
 *
 * The project declares no render server (`tools.servers` is `{}`), so this is
 * the local one: chromium screenshots an HTML page holding the SVG inline, with
 * Noto Sans JP loaded from node_modules so the Japanese copy is the real shape
 * the app draws rather than a fallback.
 *
 *   node render.mjs in.svg out.png [scale=2]
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { basename, dirname, join, resolve } from 'node:path'

const ROOT = '/home/runner/work/palm/palm'
const FONTS = join(ROOT, 'node_modules/@fontsource/noto-sans-jp')
const STAGE = '/tmp/atomaton-workspace/design/stage'

/** Every weight the mocks use, with every unicode subset fontsource ships. */
const WEIGHTS = [300, 400, 500, 600, 700]

function fontCss() {
  return WEIGHTS.map((w) => {
    const css = readFileSync(join(FONTS, `${w}.css`), 'utf8')
    return css.replaceAll(/url\(\.\/files\/([^)]+)\)/g, `url(file://${FONTS}/files/$1)`)
  }).join('\n')
}

export function render(svgPath, pngPath, scale = 2) {
  const svg = readFileSync(svgPath, 'utf8')
  const box = /viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/.exec(svg)
  if (box === null) throw new Error(`${svgPath}: no viewBox`)
  const w = Number(box[1])
  const h = Number(box[2])
  mkdirSync(STAGE, { recursive: true })
  const page = join(STAGE, `${basename(svgPath, '.svg')}.html`)
  writeFileSync(
    page,
    `<!doctype html><meta charset="utf-8">
<style>
${fontCss()}
html,body{margin:0;padding:0;background:#070708;}
svg{display:block}
</style>
${svg}`,
  )
  mkdirSync(dirname(resolve(pngPath)), { recursive: true })
  execFileSync(
    'chromium',
    [
      '--headless',
      '--no-sandbox',
      '--disable-gpu',
      '--hide-scrollbars',
      '--default-background-color=00000000',
      `--force-device-scale-factor=${scale}`,
      `--window-size=${Math.round(w)},${Math.round(h)}`,
      `--screenshot=${resolve(pngPath)}`,
      `file://${page}`,
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  )
  return pngPath
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [, , src, out, factor] = process.argv
  console.log(render(src, out, factor === undefined ? 2 : Number(factor)))
}
