// Where the mark and the wordmark land on 01 and 01m, read off a 3x screenshot
// as pixels rather than as boxes: the header as it is now, and the same header
// built the old way (a `top` of its own) on an overlay of its own.
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const require = createRequire('/home/runner/work/palm/palm/package.json')
const sharp = require('sharp')

const PORT = 9341
const APP = 'http://localhost:5199'

const chrome = spawn('/usr/bin/chromium', [
  '--headless=new', `--remote-debugging-port=${PORT}`, '--no-sandbox', '--disable-gpu',
  '--hide-scrollbars', '--user-data-dir=/tmp/chrome-header-measure', 'about:blank',
], { stdio: 'ignore' })

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function target() {
  for (let i = 0; i < 150; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
      const page = list.find((t) => t.type === 'page')
      if (page) return page.webSocketDebuggerUrl
    } catch {}
    await sleep(100)
  }
  throw new Error('no page target')
}

class Cdp {
  constructor(ws) {
    this.ws = ws
    this.id = 0
    this.pending = new Map()
    ws.addEventListener('message', (e) => {
      const msg = JSON.parse(e.data)
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id)
        this.pending.delete(msg.id)
        msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result)
      }
    })
  }
  send(method, params = {}) {
    const id = ++this.id
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }
}

/** The header as it was: the mark at 24/40, the word at 84/66, no row. */
const OLD = `(() => {
  const row = document.querySelector('.screen').firstElementChild.firstElementChild
  const mark = row.querySelector('svg')
  const word = [...row.querySelectorAll('div')].find((d) => d.textContent === 'PALM POKER')
  const cover = document.createElement('div')
  cover.id = 'old-header'
  cover.style.cssText = 'position:fixed;inset:0;background:#070708;z-index:99'
  const m = document.createElement('div')
  m.style.cssText = 'position:absolute;left:24px;top:40px'
  m.appendChild(mark.cloneNode(true))
  const w = document.createElement('div')
  w.style.cssText = 'position:absolute;left:84px;top:66px;font-size:13px;font-weight:700;line-height:1;letter-spacing:0.22em'
  w.textContent = word.textContent
  cover.append(m, w)
  document.body.appendChild(cover)
  return true
})()`

const CSSBOX = `(el) => {
  if (!el) return null
  const b = el.getBoundingClientRect()
  const r = (n) => Math.round(n * 100) / 100
  return { top: r(b.top), bottom: r(b.bottom), left: r(b.left), right: r(b.right), w: r(b.width), h: r(b.height) }
}`

const REPORT = `JSON.stringify((() => {
  const box = ${CSSBOX}
  const row = document.querySelector('.screen').firstElementChild.firstElementChild
  const mark = row.querySelector('svg')
  const word = [...row.querySelectorAll('div')].find((d) => d.textContent === 'PALM POKER')
  const cs = getComputedStyle(word)
  const rowCs = getComputedStyle(row)
  return {
    row: box(row), mark: box(mark), word: box(word),
    rowStyle: { display: rowCs.display, alignItems: rowCs.alignItems, height: rowCs.height, gap: rowCs.gap, top: rowCs.top, left: rowCs.left },
    wordStyle: { fontSize: cs.fontSize, lineHeight: cs.lineHeight, letterSpacing: cs.letterSpacing },
  }
})())`

const MARK_BAND = { x0: 20, x1: 58 }
const WORD_BAND = { x0: 58, x1: 300 }
const BAND_Y = { y0: 25, y1: 85 }
const THRESHOLD = 126

async function inkBox(png, region) {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const scale = info.width / 390
  const x0 = Math.floor(region.x0 * scale), x1 = Math.ceil(region.x1 * scale)
  const y0 = Math.floor(region.y0 * scale), y1 = Math.ceil(region.y1 * scale)
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity, count = 0
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * info.width + x) * 4
      const lum = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]
      if (lum < THRESHOLD) continue
      count++
      if (x < left) left = x
      if (x > right) right = x
      if (y < top) top = y
      if (y > bottom) bottom = y
    }
  }
  if (!count) return null
  const u = (n) => Math.round((n / scale) * 1000) / 1000
  return { left: u(left), right: u(right + 1), top: u(top), bottom: u(bottom + 1), centre: u((top + bottom + 1) / 2), px: count }
}

const ws = new WebSocket(await target())
await new Promise((res, rej) => {
  ws.addEventListener('open', res)
  ws.addEventListener('error', rej)
})
const cdp = new Cdp(ws)
await cdp.send('Page.enable')
await cdp.send('Runtime.enable')
await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true })

const evaluate = async (expression) => {
  const raw = await cdp.send('Runtime.evaluate', { expression, returnByValue: true })
  if (raw.exceptionDetails) throw new Error(JSON.stringify(raw.exceptionDetails))
  return raw.result.value
}

const shot = async (path) => {
  const png = await cdp.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 390, height: 844, scale: 3 } })
  writeFileSync(path, Buffer.from(png.data, 'base64'))
  return path
}

const out = {}
for (const scene of ['01', '01m']) {
  await cdp.send('Page.navigate', { url: `${APP}/dev?s=${scene}` })
  await sleep(1800)
  const rects = JSON.parse(await evaluate(REPORT))
  const after = await shot(`/tmp/atomaton-workspace/header-${scene}-after.png`)
  const nowMark = await inkBox(after, { ...MARK_BAND, ...BAND_Y })
  const nowWord = await inkBox(after, { ...WORD_BAND, ...BAND_Y })

  await evaluate(OLD)
  const beforePng = await shot(`/tmp/atomaton-workspace/header-${scene}-before.png`)
  const oldMark = await inkBox(beforePng, { ...MARK_BAND, ...BAND_Y })
  const oldWord = await inkBox(beforePng, { ...WORD_BAND, ...BAND_Y })

  out[scene] = {
    rects,
    now: { mark: nowMark, word: nowWord, delta: Math.round((nowWord.centre - nowMark.centre) * 1000) / 1000 },
    before: { mark: oldMark, word: oldWord, delta: Math.round((oldWord.centre - oldMark.centre) * 1000) / 1000 },
  }
}
console.log(JSON.stringify(out, null, 2))
chrome.kill('SIGKILL')
process.exit(0)
