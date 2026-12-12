#!/usr/bin/env node
/**
 * Paint a mock SVG to a PNG with the browser, so the vector can be looked at.
 *
 * The project declares no render server (`tools.servers` is `{}`), so this is the
 * local one: chromium screenshots an HTML page holding the SVG inline. Noto Sans
 * JP is reached through fontconfig (`FONTCONFIG_FILE=/tmp/font.conf`), because the
 * runner has no Japanese face of its own — without it every glyph is a box.
 *
 *   FONTCONFIG_FILE=/tmp/font.conf node render.mjs in.svg out.png [scale=2]
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { basename, dirname, join, resolve } from 'node:path'

const STAGE = '/tmp/atomaton-workspace/design179/stage'

export function render(svgPath, pngPath, scale = 2) {
  const svg = readFileSync(svgPath, 'utf8')
  const box = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg)
  if (box === null) throw new Error(`${svgPath}: no viewBox`)
  const w = Number(box[1])
  const h = Number(box[2])
  mkdirSync(STAGE, { recursive: true })
  const page = join(STAGE, `${basename(svgPath, '.svg')}.html`)
  writeFileSync(
    page,
    `<!doctype html><meta charset="utf-8">
<style>html,body{margin:0;padding:0;background:#070708}svg{display:block}</style>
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
