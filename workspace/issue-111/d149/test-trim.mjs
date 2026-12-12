import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
const PORT = 9444
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const chrome = spawn('chromium', ['--headless=new','--disable-gpu','--no-sandbox','--hide-scrollbars','--force-device-scale-factor=2',`--remote-debugging-port=${PORT}`,'--user-data-dir=/tmp/atomaton-workspace/d149/prof2','about:blank'], { stdio: 'ignore' })
let wsUrl
for (let i = 0; i < 100; i += 1) { try { wsUrl = (await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json()).webSocketDebuggerUrl; break } catch { await sleep(200) } }
const ws = new WebSocket(wsUrl); await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
let id = 1; const pend = new Map()
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { const { resolve, reject } = pend.get(m.id); pend.delete(m.id); m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result) } }
const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => { const i = id++; pend.set(i, { resolve, reject }); ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) })) })
const { targetId } = await send('Target.createTarget', { url: 'about:blank' })
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })
const call = (m, p) => send(m, p, sessionId)
await call('Page.enable')
await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
await call('Page.navigate', { url: 'file:///tmp/atomaton-workspace/d149/trim.html' })
await sleep(800)
const r = await call('Runtime.evaluate', { expression: `JSON.stringify({
  supported: CSS.supports('text-box','trim-both cap alphabetic'),
  a: document.querySelectorAll('#row span')[0].getBoundingClientRect(),
  b: document.querySelectorAll('#row span')[1].getBoundingClientRect(),
  c: document.querySelectorAll('#row2 span')[0].getBoundingClientRect(),
  d: document.querySelectorAll('#row2 span')[1].getBoundingClientRect(),
})`, returnByValue: true })
console.log(r.result.value)
const shot = await call('Page.captureScreenshot', { format: 'png' })
writeFileSync('/tmp/d149/trim.png', Buffer.from(shot.data, 'base64'))
ws.close(); chrome.kill(); process.exit(0)
