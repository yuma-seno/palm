// Screenshots of the dev gallery through Chromium's DevTools protocol, because
// `chromium --window-size` does not set the layout viewport in this build.
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'

const OUT = '/tmp/atomaton-workspace/shots/out'
mkdirSync(OUT, { recursive: true })
const PORT = 9333
const BASE = 'http://localhost:5173'

const chrome = spawn(
  'chromium',
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--hide-scrollbars',
    '--force-color-profile=srgb',
    '--font-render-hinting=none',
    `--remote-debugging-port=${PORT}`,
    '--user-data-dir=/tmp/atomaton-workspace/chrome-profile',
    'about:blank',
  ],
  { stdio: 'ignore' },
)

let version
for (let i = 0; i < 150; i++) {
  try {
    version = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json()
    break
  } catch {
    await new Promise((r) => setTimeout(r, 200))
  }
}
if (!version) throw new Error('devtools did not come up')

const ws = new WebSocket(version.webSocketDebuggerUrl)
await new Promise((resolve, reject) => {
  ws.onopen = resolve
  ws.onerror = reject
})

let nextId = 0
const pending = new Map()
ws.onmessage = (event) => {
  const message = JSON.parse(event.data)
  const entry = pending.get(message.id)
  if (entry === undefined) return
  pending.delete(message.id)
  if (message.error) entry.reject(new Error(JSON.stringify(message.error)))
  else entry.resolve(message.result)
}
const send = (method, params = {}, sessionId) =>
  new Promise((resolve, reject) => {
    const id = ++nextId
    pending.set(id, { resolve, reject })
    ws.send(JSON.stringify({ id, method, params, sessionId }))
  })

const { targetId } = await send('Target.createTarget', { url: 'about:blank' })
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })
await send('Page.enable', {}, sessionId)
await send('Runtime.enable', {}, sessionId)

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const evaluate = async (expression, awaitPromise = false) => {
  const result = await send(
    'Runtime.evaluate',
    { expression, awaitPromise, returnByValue: true },
    sessionId,
  )
  if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails))
  return result.result.value
}

const shoot = async (name, { width, height, key, flattenInsets = false, settle = 2200 }) => {
  await send(
    'Emulation.setDeviceMetricsOverride',
    { width, height, deviceScaleFactor: 2, mobile: true },
    sessionId,
  )
  await send('Page.navigate', { url: `${BASE}/dev/?s=${key}` }, sessionId)
  for (let i = 0; i < 100; i++) {
    if ((await evaluate('document.readyState')) === 'complete') break
    await sleep(100)
  }
  await sleep(settle)
  if (flattenInsets) {
    await evaluate(
      "document.documentElement.style.setProperty('--safe-top','0px');document.documentElement.style.setProperty('--safe-bottom','0px');",
    )
    await sleep(600)
  }
  const { data } = await send('Page.captureScreenshot', { format: 'png' }, sessionId)
  writeFileSync(`${OUT}/${name}.png`, Buffer.from(data, 'base64'))
  console.log(name, width, height, 'bytes', Buffer.from(data, 'base64').length)
}

const shot = (name, key, width = 390, height = 844, extra = {}) =>
  shoot(name, { width, height, key, ...extra })

await shot('home', '01')
await shot('seat-select', '04a')
await shot('table', '06')
await shot('raise', '08')
await shot('showdown', '09')

// The board is the one screen drawn on a glass held sideways: it is captured
// there, then turned so the picture reads the way the seat looking at it does.
await shot('dealer-landscape', 'dealer', 844, 390, { flattenInsets: true })
const landscape = (await import('node:fs')).readFileSync(`${OUT}/dealer-landscape.png`).toString('base64')
await send('Page.navigate', { url: 'about:blank' }, sessionId)
const turned = await evaluate(
  `(async () => {
    const img = new Image()
    img.src = 'data:image/png;base64,${landscape}'
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = img.height
    canvas.height = img.width
    const context = canvas.getContext('2d')
    context.translate(0, canvas.height)
    context.rotate(-Math.PI / 2)
    context.drawImage(img, 0, 0)
    return canvas.toDataURL('image/png')
  })()`,
  true,
)
writeFileSync(`${OUT}/dealer.png`, Buffer.from(turned.split(',')[1], 'base64'))
console.log('dealer', 'turned')

ws.close()
chrome.kill()
