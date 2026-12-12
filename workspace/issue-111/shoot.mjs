// Capture the screen at a given viewport as a PNG, written to a file.
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import WebSocket from '/home/runner/work/palm/palm/node_modules/ws/index.js'

const [url, w, h, out] = process.argv.slice(2)
const port = 9400 + Math.floor(Math.random() * 300)

const chrome = spawn(
  '/usr/bin/chromium',
  [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
    '--force-device-scale-factor=1', `--remote-debugging-port=${port}`,
    `--user-data-dir=/tmp/atomaton-workspace/chrome-shot-${port}`, 'about:blank',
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
const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
  const id = ++next
  pending.set(id, (m) => (m.error ? rej(new Error(method + ': ' + JSON.stringify(m.error))) : res(m.result)))
  ws.send(JSON.stringify({ id, method, params, sessionId }))
})
const { targetId } = await send('Target.createTarget', { url: 'about:blank' })
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })
await send('Page.enable', {}, sessionId)
await send('Runtime.enable', {}, sessionId)
await send('Emulation.setDeviceMetricsOverride', { width: +w, height: +h, deviceScaleFactor: 1, mobile: false }, sessionId)
await send('Page.navigate', { url }, sessionId)
await new Promise((r) => setTimeout(r, 2500))
if (process.env.SCROLL === '1') { await send('Runtime.evaluate', { expression: "[...document.querySelectorAll('div')].find((d) => getComputedStyle(d).overflowY === 'auto').scrollTop = 9999" }, sessionId); await new Promise((r) => setTimeout(r, 200)) }
const shot = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: +w, height: +h, scale: 1 } }, sessionId)
writeFileSync(out, Buffer.from(shot.data, 'base64'))
console.log(out, Buffer.from(shot.data, 'base64').length, 'bytes')
ws.close()
chrome.kill('SIGKILL')
process.exit(0)
