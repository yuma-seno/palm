// Count the pixels two PNGs differ in, decoding both inside Chromium's canvas.
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import WebSocket from '/home/runner/work/palm/palm/node_modules/ws/index.js'

const [a, b] = process.argv.slice(2)
const port = 9700 + Math.floor(Math.random() * 200)
const chrome = spawn(
  '/usr/bin/chromium',
  ['--headless=new', '--no-sandbox', '--disable-gpu', `--remote-debugging-port=${port}`,
    `--user-data-dir=/tmp/atomaton-workspace/chrome-diff-${port}`, 'about:blank'],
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
await send('Runtime.enable', {}, sessionId)

const aUrl = 'data:image/png;base64,' + readFileSync(a).toString('base64')
const bUrl = 'data:image/png;base64,' + readFileSync(b).toString('base64')
const expression = `(async () => {
  const load = (src) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = src })
  const [ia, ib] = await Promise.all([load(${JSON.stringify(aUrl)}), load(${JSON.stringify(bUrl)})])
  if (ia.width !== ib.width || ia.height !== ib.height) return { error: 'size', a: [ia.width, ia.height], b: [ib.width, ib.height] }
  const px = (img) => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
    const x = c.getContext('2d'); x.drawImage(img, 0, 0); return x.getImageData(0, 0, img.width, img.height).data }
  const da = px(ia), db = px(ib)
  let differing = 0, worst = 0, worstAt = null
  for (let i = 0; i < da.length; i += 4) {
    const d = Math.max(Math.abs(da[i] - db[i]), Math.abs(da[i+1] - db[i+1]), Math.abs(da[i+2] - db[i+2]))
    if (d > 0) { differing++; if (d > worst) { worst = d; worstAt = [ (i/4) % ia.width, Math.floor((i/4) / ia.width) ] } }
  }
  return { width: ia.width, height: ia.height, differing, total: da.length / 4, worst, worstAt }
})()`
const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId)
console.log(JSON.stringify(res.result.value))
ws.close()
chrome.kill('SIGKILL')
process.exit(0)
