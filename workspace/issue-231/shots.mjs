// Capture gallery screens through CDP so the picture matches the layout the
// measurement saw: 390x844 at DSR 2 on a mobile viewport.
// usage: node shots.mjs <outDir> <dsr> <key...>
import { writeFileSync, mkdirSync } from 'node:fs'

const [, , outDir, dsrArg, ...keys] = process.argv
const dsr = Number(dsrArg)
mkdirSync(outDir, { recursive: true })

const targets = await (await fetch('http://127.0.0.1:9222/json/list')).json()
const page = targets.find((t) => t.type === 'page')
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
await send('Page.enable')
for (const key of keys) {
  const width = key.startsWith('dealer') ? 1180 : 390
  await send('Emulation.setDeviceMetricsOverride', {
    width,
    height: 844,
    deviceScaleFactor: dsr,
    mobile: true,
  })
  await send('Page.navigate', { url: `http://localhost:5173/dev/?s=${key}` })
  await new Promise((r) => setTimeout(r, 900))
  const shot = await send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(`${outDir}/${key}.png`, Buffer.from(shot.result.data, 'base64'))
  console.log(`${key} ${width}x844 @${dsr}`)
}
ws.close()
