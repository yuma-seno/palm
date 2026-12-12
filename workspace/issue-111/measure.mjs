// Measure the statistics screen in headless Chromium through CDP: the card
// rectangles at a given viewport, and whether the column scrolls.
import { spawn } from 'node:child_process'
import WebSocket from '/home/runner/work/palm/palm/node_modules/ws/index.js'

const url = process.argv[2]
const width = Number(process.argv[3])
const height = Number(process.argv[4])
const port = 9333 + Math.floor(Math.random() * 400)

const chrome = spawn(
  '/usr/bin/chromium',
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=/tmp/atomaton-workspace/chrome-${port}`,
    'about:blank',
  ],
  { stdio: 'ignore' },
)

let version
for (let i = 0; i < 200; i++) {
  try {
    const r = await fetch(`http://127.0.0.1:${port}/json/version`)
    version = await r.json()
    break
  } catch {
    await new Promise((r) => setTimeout(r, 100))
  }
}
if (version === undefined) throw new Error('chromium did not answer')

const ws = new WebSocket(version.webSocketDebuggerUrl)
await new Promise((r, j) => {
  ws.once('open', r)
  ws.once('error', j)
})

let next = 0
const pending = new Map()
const events = []
ws.on('message', (raw) => {
  const msg = JSON.parse(raw.toString())
  if (msg.id !== undefined && pending.has(msg.id)) {
    pending.get(msg.id)(msg)
    pending.delete(msg.id)
  } else if (msg.method !== undefined) {
    events.push(msg)
  }
})
const send = (method, params = {}, sessionId) =>
  new Promise((resolve, reject) => {
    const id = ++next
    pending.set(id, (msg) => (msg.error ? reject(new Error(method + ': ' + JSON.stringify(msg.error))) : resolve(msg.result)))
    ws.send(JSON.stringify({ id, method, params, sessionId }))
  })

const { targetId } = await send('Target.createTarget', { url: 'about:blank' })
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })

await send('Page.enable', {}, sessionId)
await send('Runtime.enable', {}, sessionId)
await send(
  'Emulation.setDeviceMetricsOverride',
  { width, height, deviceScaleFactor: 1, mobile: false },
  sessionId,
)
await send('Page.navigate', { url }, sessionId)

// Wait for the gallery's screen to be in the DOM.
const evaluate = async (expression) => {
  const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId)
  if (res.exceptionDetails) throw new Error(JSON.stringify(res.exceptionDetails))
  return res.result.value
}

for (let i = 0; i < 100; i++) {
  const ready = await evaluate(`Boolean(document.querySelector('.screen'))`)
  if (ready) break
  await new Promise((r) => setTimeout(r, 100))
}
// The gallery sets the safe-area properties on mount; let React settle.
await new Promise((r) => setTimeout(r, 400))

const probe = `(() => {
  const col = [...document.querySelectorAll('div')].find((d) => getComputedStyle(d).overflowY === 'auto')
  const colRect = col.getBoundingClientRect()
  const clip = getComputedStyle(col).clipPath
  const cards = [...col.children].map((el) => {
    const r = el.getBoundingClientRect()
    return { top: +r.top.toFixed(2), bottom: +r.bottom.toFixed(2), left: +r.left.toFixed(2), right: +r.right.toFixed(2), height: +r.height.toFixed(2) }
  })
  const title = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '成績')
  const tRect = title && title.getBoundingClientRect()
  return {
    viewport: { width: innerWidth, height: innerHeight },
    column: { top: colRect.top, bottom: colRect.bottom, height: colRect.height, clip,
      scrollHeight: col.scrollHeight, clientHeight: col.clientHeight, scrollTop: col.scrollTop },
    cards,
    title: tRect ? { top: +tRect.top.toFixed(2), bottom: +tRect.bottom.toFixed(2), left: +tRect.left.toFixed(2) } : null,
    overlap: cards.length >= 3 ? +(cards[1].bottom - cards[2].top).toFixed(2) : null,
  }
})()`

const before = await evaluate(probe)
const scrolled = await evaluate(`(() => {
  const col = [...document.querySelectorAll('div')].find((d) => getComputedStyle(d).overflowY === 'auto')
  col.scrollTop = col.scrollHeight
  return col.scrollTop
})()`)
await new Promise((r) => setTimeout(r, 150))
const after = await evaluate(probe)

console.log(JSON.stringify({ before, maxScrollTop: scrolled, after }, null, 2))

ws.close()
chrome.kill('SIGKILL')
process.exit(0)
