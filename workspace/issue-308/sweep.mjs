// A sweep over the app's own screens in a real browser: every screen the gallery
// draws, in every language, at both ratios the frame allows. Reports the text
// that runs into something, or out of the frame.
import { spawn } from 'node:child_process'

const PORT = 5174
const RATIOS = [3 / 2, 12 / 5]
const LANGS = ['en', 'ja', 'zh-Hans', 'ko', 'es', 'pt-BR']
const SCREENS = process.argv[2] ? process.argv[2].split(',') : null

const chrome = spawn(
  'chromium',
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--hide-scrollbars',
    '--remote-debugging-port=9223',
    '--user-data-dir=/tmp/cdp-profile',
    'about:blank',
  ],
  { stdio: ['ignore', 'ignore', 'pipe'] },
)
chrome.stderr.on('data', () => {})

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function waitFor(fn, what) {
  for (let i = 0; i < 100; i += 1) {
    try {
      const value = await fn()
      if (value) return value
    } catch {}
    await sleep(100)
  }
  throw new Error(`timed out waiting for ${what}`)
}

const list = await waitFor(
  async () => {
    const res = await fetch('http://127.0.0.1:9223/json/list')
    return res.ok ? res.json() : null
  },
  'the browser',
)
const target = list.find((t) => t.type === 'page')
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((resolve, reject) => {
  ws.onopen = resolve
  ws.onerror = reject
})

let id = 0
const pending = new Map()
ws.onmessage = (event) => {
  const message = JSON.parse(event.data)
  if (message.id && pending.has(message.id)) {
    const { resolve, reject } = pending.get(message.id)
    pending.delete(message.id)
    if (message.error) reject(new Error(JSON.stringify(message.error)))
    else resolve(message.result)
  }
}
function send(method, params = {}) {
  const messageId = ++id
  return new Promise((resolve, reject) => {
    pending.set(messageId, { resolve, reject })
    ws.send(JSON.stringify({ id: messageId, method, params }))
  })
}

const evaluate = async (expression) => {
  const result = await send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  })
  if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails))
  return result.result.value
}

await send('Page.enable')
await send('Runtime.enable')

/** The screens the gallery draws, read off its own source. */
const gallery = (await import('node:fs')).readFileSync('/home/runner/work/palm/palm/src/dev/Gallery.tsx', 'utf8')
const screens = SCREENS ?? [...gallery.matchAll(/\n  '?([0-9a-z-]+)'?: [<(]/g)].map((m) => m[1])
if (screens.length === 0) throw new Error('no screens found in the gallery source')

const SWEEP = String.raw`
(() => {
  const problems = []
  const width = window.innerWidth
  const height = window.innerHeight
  const label = (el) => {
    const cls = typeof el.className === 'string' ? el.className : ''
    return el.tagName.toLowerCase() + (cls ? '.' + cls.split(' ')[0] : '') +
      (el.textContent ? ' "' + el.textContent.trim().slice(0, 28) + '"' : '')
  }
  // The ink of the words on an element, not the box they are laid out in.
  const ink = [...document.querySelectorAll('*')]
    .filter((el) => {
      if (el.closest('style,script')) return false
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
      if (!own) return false
      const box = el.getBoundingClientRect()
      return box.width > 0 && box.height > 0
    })
    .map((el) => {
      const range = document.createRange()
      range.selectNodeContents(el)
      const r = range.getBoundingClientRect()
      return { el, r, text: el.textContent.trim() }
    })
    .filter(({ r }) => r.width > 0 && r.height > 0)

  // The things a word is not allowed to be drawn over: the drawings (the QR
  // glyph, the mark, the icons) and the other words.
  const drawings = [...document.querySelectorAll('svg,img')]
    .map((el) => ({ el, r: el.getBoundingClientRect() }))
    .filter(({ el, r }) => r.width > 0 && r.height > 0 && !el.closest('[aria-hidden="true"]:not(svg)') && el.tagName === 'svg')

  const over = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5

  for (const { el, r, text } of ink) {
    if (r.left < -0.5 || r.right > width + 0.5) problems.push('outside the frame: ' + label(el) + ' ' + JSON.stringify({ left: Math.round(r.left), right: Math.round(r.right), width }))
    for (const drawing of drawings) {
      if (drawing.el === el || drawing.el.contains(el) || el.contains(drawing.el)) continue
      if (over(r, drawing.r)) problems.push('over a drawing: ' + label(el) + ' [' + text.slice(0, 28) + '] and ' + label(drawing.el) + ' ' + JSON.stringify({ text: [Math.round(r.left), Math.round(r.right), Math.round(r.top), Math.round(r.bottom)], drawing: [Math.round(drawing.r.left), Math.round(drawing.r.right), Math.round(drawing.r.top), Math.round(drawing.r.bottom)] }))
    }
    for (const other of ink) {
      if (other.el === el || other.el.contains(el) || el.contains(other.el)) continue
      if (el.parentElement === other.el.parentElement && el.nextSibling !== other.el && other.el.nextSibling !== el) continue
      if (over(r, other.r)) problems.push('over another word: ' + label(el) + ' [' + text.slice(0, 20) + '] / [' + other.text.slice(0, 20) + '] ' + JSON.stringify({ a: [Math.round(r.left), Math.round(r.right), Math.round(r.top), Math.round(r.bottom)], b: [Math.round(other.r.left), Math.round(other.r.right), Math.round(other.r.top), Math.round(other.r.bottom)] }))
    }
    // A box that clips its own word is the same defect seen from the other side.
    const box = el.getBoundingClientRect()
    if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0) problems.push('clipped: ' + label(el) + ' ' + el.clientWidth + ' < ' + el.scrollWidth)
  }
  return problems
})()
`

const found = []
for (const language of LANGS) {
  await send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: Math.round(390 * RATIOS[1]),
    deviceScaleFactor: 1,
    mobile: true,
  })
  await send('Page.navigate', { url: `http://localhost:${PORT}/dev?s=01` })
  await sleep(700)
  await evaluate(`localStorage.setItem('palm.language', ${JSON.stringify(language)})`)
  for (const screen of screens) {
    for (const ratio of RATIOS) {
      await send('Emulation.setDeviceMetricsOverride', {
        width: 390,
        height: Math.round(390 * ratio),
        deviceScaleFactor: 1,
        mobile: true,
      })
      await send('Page.navigate', { url: `http://localhost:${PORT}/dev?s=${screen}` })
      await sleep(450)
      await evaluate('document.fonts.ready.then(() => true)')
      const problems = await evaluate(SWEEP)
      const tag = `${language} ${screen} ${ratio === 1.5 ? '3:2 ' : '12:5'}`
      for (const problem of problems) found.push(`${tag} ${problem}`)
    }
  }
  console.error(`${language} done`)
}

console.log(JSON.stringify({ screens, languages: LANGS, problems: found }, null, 2))
ws.close()
chrome.kill()
process.exit(0)
