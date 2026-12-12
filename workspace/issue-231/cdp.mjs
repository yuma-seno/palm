// Measure a page in the running headless chromium over CDP.
// usage: node cdp.mjs <url> <expressionFile>
import { readFileSync } from 'node:fs'

const [, , url, exprPath] = process.argv
const expression = readFileSync(exprPath, 'utf8')

const targets = await (await fetch('http://127.0.0.1:9222/json/list')).json()
let page = targets.find((t) => t.type === 'page')
if (!page) throw new Error('no page target')

const ws = new WebSocket(page.webSocketDebuggerUrl)
let id = 0
const pending = new Map()
const send = (method, params = {}) =>
  new Promise((resolve) => {
    const n = ++id
    pending.set(n, resolve)
    ws.send(JSON.stringify({ id: n, method, params }))
  })

ws.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data)
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg)
    pending.delete(msg.id)
  }
})

await new Promise((r) => ws.addEventListener('open', r))
await send('Runtime.enable')
await send('Emulation.setDeviceMetricsOverride', {
  width: 390,
  height: 844,
  deviceScaleFactor: 1,
  mobile: true,
})
await send('Page.enable')
await send('Page.navigate', { url })
await new Promise((r) => setTimeout(r, 1200))
const out = await send('Runtime.evaluate', {
  expression,
  returnByValue: true,
  awaitPromise: true,
})
console.log(JSON.stringify(out.result?.result?.value ?? out, null, 1))
ws.close()
