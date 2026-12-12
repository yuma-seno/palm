// Which card covers the showdown's bottom-right corner, measured in a real
// browser: hit-test the corner's rank and pip, then flip the z-order and
// hit-test again as a control, so a probe that cannot tell the two apart says so.
//
//   node cards-probe.mjs <url> <out-dir>
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import WebSocket from '/home/runner/work/palm/palm/node_modules/ws/index.js'

const [url, outDir] = process.argv.slice(2)
mkdirSync(outDir, { recursive: true })
const port = 9400 + Math.floor(Math.random() * 300)

const chrome = spawn(
  '/usr/bin/chromium',
  [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
    '--force-device-scale-factor=2', `--remote-debugging-port=${port}`,
    `--user-data-dir=/tmp/cards-probe-${port}`, 'about:blank',
  ],
  { stdio: 'ignore' },
)
let version
for (let i = 0; i < 200; i++) {
  try { version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); break }
  catch { await new Promise((r) => setTimeout(r, 100)) }
}
const ws = new WebSocket(version.webSocketDebuggerUrl)
await new Promise((r, j) => { ws.once('open', r); ws.once('error', j) })
let next = 0
const pending = new Map()
ws.on('message', (raw) => {
  const m = JSON.parse(raw.toString())
  if (m.id !== undefined && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) }
})
const send = (method, params = {}, sessionId) =>
  new Promise((res, rej) => {
    const id = ++next
    pending.set(id, (m) => (m.error ? rej(new Error(method + ': ' + JSON.stringify(m.error))) : res(m.result)))
    ws.send(JSON.stringify({ id, method, params, sessionId }))
  })

const { targetId } = await send('Target.createTarget', { url: 'about:blank' })
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })
await send('Page.enable', {}, sessionId)
await send('Runtime.enable', {}, sessionId)
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: false }, sessionId)
await send('Page.navigate', { url }, sessionId)

const evaluate = async (expression) => {
  const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId)
  if (res.exceptionDetails) throw new Error(JSON.stringify(res.exceptionDetails))
  return res.result.value
}

for (let i = 0; i < 100; i++) {
  if (await evaluate(`document.querySelectorAll('svg').length && [...document.querySelectorAll('svg')].filter((s) => s.querySelector('text')).length >= 2`)) break
  await new Promise((r) => setTimeout(r, 100))
}
await new Promise((r) => setTimeout(r, 400))

// The probe: the two faces, their stacking, and who is on top at the left card's
// bottom-right corner — on the rank's last stroke and on the pip's right half.
const probe = `(() => {
  const faces = [...document.querySelectorAll('svg')].filter((s) => s.querySelector('text'))
  const cards = faces.map((svg) => {
    const r = svg.getBoundingClientRect()
    return {
      left: +r.left.toFixed(2), top: +r.top.toFixed(2),
      right: +r.right.toFixed(2), bottom: +r.bottom.toFixed(2), width: +r.width.toFixed(2),
      zIndex: getComputedStyle(svg.parentElement).zIndex,
    }
  })
  const c = cards[0]
  const h = c.width * 1.44
  const at = (fx, fy) => {
    const x = c.left + c.width * fx
    const y = c.top + h * fy
    const stack = document.elementsFromPoint(x, y)
    // Who is drawn on top there: the first element under the point that belongs
    // to one of the two faces.
    const first = stack.find((el) => faces.some((svg) => el === svg || svg.contains(el)))
    const who = faces.findIndex((svg) => first === svg || svg.contains(first))
    return { point: [+x.toFixed(2), +y.toFixed(2)], top: who === 0 ? 'left' : who === 1 ? 'right' : 'neither' }
  }
  return {
    cards,
    rankRight: at(0.80, 0.72),   // the rank's last stroke
    pipRight: at(0.82, 0.89),    // the pip's right half
    corner: at(0.9, 0.5),        // the card's own right edge, past the mark
    rowLeft: c.left,
  }
})()`

// The two shots, of the row as it is drawn now and of the order this issue
// replaces: the inline z-index React wrote is put back exactly, since setting a
// style property to '' removes the declaration rather than restoring it.
const shoot = async (name) => {
  const row = await evaluate(`(() => {
    const svg = [...document.querySelectorAll('svg')].find((s) => s.querySelector('text'))
    const r = svg.getBoundingClientRect()
    return { left: r.left, top: r.top, width: r.width }
  })()`)
  const shot = await send('Page.captureScreenshot', {
    format: 'png',
    clip: { x: row.left - 8, y: row.top - 8, width: row.width * 2 + 16, height: row.width * 1.44 + 32, scale: 3 },
  }, sessionId)
  writeFileSync(`${outDir}/${name}.png`, Buffer.from(shot.data, 'base64'))
}

const before = await evaluate(probe)
await shoot('showdown-cards')

// Control: the order this issue replaces — the right card over the left.
await evaluate(`(() => {
  const faces = [...document.querySelectorAll('svg')].filter((s) => s.querySelector('text'))
  faces.forEach((svg) => { window.__z = window.__z || []; window.__z.push(svg.parentElement.getAttribute('style')) })
  faces[0].parentElement.style.zIndex = '0'
  faces[1].parentElement.style.zIndex = '1'
  return true
})()`)
await new Promise((r) => setTimeout(r, 150))
const flipped = await evaluate(probe)
await shoot('showdown-cards-before')

console.log(JSON.stringify({ url, before, flipped }, null, 2))
ws.close()
chrome.kill('SIGKILL')
process.exit(0)
