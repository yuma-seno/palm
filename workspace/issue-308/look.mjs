// What the browser actually lays out on one screen: the frame it is drawn in,
// the type sizes it was given, and the ink of each word.
import { spawn } from 'node:child_process'

const PORT = 5174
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
  { stdio: 'ignore' },
)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

let list = null
for (let i = 0; i < 100 && list === null; i += 1) {
  try {
    const res = await fetch('http://127.0.0.1:9223/json/list')
    if (res.ok) list = await res.json()
  } catch {}
  if (list === null) await sleep(100)
}
const ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl)
await new Promise((resolve) => (ws.onopen = resolve))
let id = 0
const pending = new Map()
ws.onmessage = (event) => {
  const message = JSON.parse(event.data)
  if (pending.has(message.id)) {
    const { resolve, reject } = pending.get(message.id)
    pending.delete(message.id)
    message.error ? reject(new Error(JSON.stringify(message.error))) : resolve(message.result)
  }
}
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const messageId = ++id
    pending.set(messageId, { resolve, reject })
    ws.send(JSON.stringify({ id: messageId, method, params }))
  })
const evaluate = async (expression) => {
  const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  return result.result.value
}
await send('Page.enable')

const screen = process.argv[2] ?? '01'
const language = process.argv[3] ?? 'es'
const ratio = Number(process.argv[4] ?? 1.5)

await send('Emulation.setDeviceMetricsOverride', {
  width: 390,
  height: Math.round(390 * ratio),
  deviceScaleFactor: 1,
  mobile: true,
})
await send('Page.navigate', { url: `http://localhost:${PORT}/dev?s=01` })
await sleep(600)
await evaluate(`localStorage.setItem('palm.language', ${JSON.stringify(language)})`)
await send('Page.navigate', { url: `http://localhost:${PORT}/dev?s=${screen}` })
await sleep(700)
await evaluate('document.fonts.ready.then(() => true)')

const report = await evaluate(`(() => {
  const frame = document.querySelector('[data-frame]') ?? document.body
  const u = getComputedStyle(document.documentElement).getPropertyValue('--u')
  const stage = [...document.body.querySelectorAll('*')].filter(e => getComputedStyle(e).getPropertyValue('--u').trim() !== '')
  const ink = [...document.querySelectorAll('*')].filter(el => [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && el.getBoundingClientRect().width > 0)
  return {
    inner: [window.innerWidth, window.innerHeight, devicePixelRatio],
    lang: document.documentElement.lang,
    units: stage.slice(0, 4).map(e => [e.tagName, getComputedStyle(e).getPropertyValue('--u'), e.getBoundingClientRect().width]),
    texts: ink.map(el => {
      const r = document.createRange(); r.selectNodeContents(el)
      const b = r.getBoundingClientRect(); const box = el.getBoundingClientRect(); const s = getComputedStyle(el)
      return { text: el.textContent.trim().slice(0, 30), ink: [b.left, b.right, b.top, b.bottom].map(Math.round), box: [box.left, box.right, box.width].map(Math.round), size: s.fontSize, ls: s.letterSpacing, weight: s.fontWeight, lines: Math.round(b.height / parseFloat(s.lineHeight || s.fontSize)) }
    }),
  }
})()`)
console.log(JSON.stringify(report, null, 2))
ws.close()
chrome.kill()
process.exit(0)
