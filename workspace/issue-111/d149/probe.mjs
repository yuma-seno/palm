// Measure the peek composition at a given viewport width, via CDP.
//   node probe.mjs 390 375 430
import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'

const WIDTHS = process.argv.slice(2).map(Number)
const PORT = 9444
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const FONT = readFileSync('/tmp/atomaton-workspace/design2/font.css', 'utf8')

const PROBE = `(() => {
  const r = (el) => { const b = el.getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map((n) => Math.round(n * 10) / 10) }
  const hand = document.querySelector('.gesture')
  const odds = [...document.querySelectorAll('div')].find((d) => d.style.position === 'absolute' && d.style.width === '152px')
  const cards = [...hand.children].map(r)
  return JSON.stringify({ viewport: window.innerWidth, hand: r(hand), odds: odds ? r(odds) : null, cards })
})()`

const chrome = spawn(
  'chromium',
  [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--hide-scrollbars',
    '--force-device-scale-factor=2',
    `--remote-debugging-port=${PORT}`,
    '--user-data-dir=/tmp/d149p/prof',
    'about:blank',
  ],
  { stdio: 'ignore' },
)

let wsUrl
for (let i = 0; i < 100; i += 1) {
  try {
    wsUrl = (await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json()).webSocketDebuggerUrl
    break
  } catch {
    await sleep(200)
  }
}
const ws = new WebSocket(wsUrl)
await new Promise((res, rej) => {
  ws.onopen = res
  ws.onerror = rej
})
let id = 1
const pend = new Map()
ws.onmessage = (e) => {
  const m = JSON.parse(e.data)
  if (m.id && pend.has(m.id)) {
    const { resolve, reject } = pend.get(m.id)
    pend.delete(m.id)
    m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result)
  }
}
const send = (method, params = {}, sessionId) =>
  new Promise((resolve, reject) => {
    const i = id++
    pend.set(i, { resolve, reject })
    ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) }))
  })

const { targetId } = await send('Target.createTarget', { url: 'about:blank' })
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })
const call = (m, p) => send(m, p, sessionId)
await call('Page.enable')

for (const width of WIDTHS) {
  await call('Emulation.setDeviceMetricsOverride', {
    width,
    height: 844,
    deviceScaleFactor: 2,
    mobile: true,
  })
  const STATE = process.env.STATE ?? '07'
  await call('Page.navigate', { url: `http://127.0.0.1:5199/dev?s=${STATE}` })
  await sleep(1200)
  await call('Runtime.evaluate', {
    expression: `(() => {
      const s = document.createElement('style')
      s.textContent = ${JSON.stringify(FONT)} + ':root{--font:Palm, sans-serif}'
      document.head.append(s)
      return document.fonts.ready.then(() => true)
    })()`,
    awaitPromise: true,
    returnByValue: true,
  })
  await sleep(400)
  const { result } = await call('Runtime.evaluate', { expression: PROBE, returnByValue: true })
  console.log(width, result.value)
  const shot = await call('Page.captureScreenshot', { format: 'png' })
  writeFileSync(`/tmp/d149p/peek-${width}.png`, Buffer.from(shot.data, 'base64'))
}

ws.close()
chrome.kill()
process.exit(0)
