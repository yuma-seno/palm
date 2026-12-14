import { spawn } from 'node:child_process'
const PORT = 5174
const chrome = spawn('chromium', ['--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars','--remote-debugging-port=9225','--user-data-dir=/tmp/cdp-box','about:blank'], { stdio: 'ignore' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let list = null
for (let i = 0; i < 100 && list === null; i += 1) { try { const r = await fetch('http://127.0.0.1:9225/json/list'); if (r.ok) list = await r.json() } catch {} ; if (list === null) await sleep(100) }
const ws = new WebSocket(list.find(t => t.type === 'page').webSocketDebuggerUrl)
await new Promise(r => (ws.onopen = r))
let id = 0; const pending = new Map()
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result) } }
const send = (method, params = {}) => new Promise((resolve, reject) => { const i = ++id; pending.set(i, { resolve, reject }); ws.send(JSON.stringify({ id: i, method, params })) })
const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result.value
await send('Page.enable')
const [, , screen = '01', lang = 'es', ratio = '1.5'] = process.argv
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: Math.round(390 * Number(ratio)), deviceScaleFactor: 1, mobile: true })
await send('Page.navigate', { url: `http://localhost:${PORT}/dev?s=01` }); await sleep(600)
await evaluate(`localStorage.setItem('palm.language', ${JSON.stringify(lang)})`)
await send('Page.navigate', { url: `http://localhost:${PORT}/dev?s=${screen}` }); await sleep(700)
const report = await evaluate(`(() => {
  const r = (e) => { const b = e.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.right), Math.round(b.top), Math.round(b.bottom)] }
  const buttons = [...document.querySelectorAll('button')].map(e => ({ text: e.textContent.trim().slice(0,20), rect: r(e), u: getComputedStyle(e).getPropertyValue('--u'), pad: getComputedStyle(e).padding }))
  const slots = [...document.querySelectorAll('.screen > div, .screen div')].filter(e => e.style && e.style.position === 'relative').slice(0,3).map(e => ({ rect: r(e), u: getComputedStyle(e).getPropertyValue('--u') }))
  return { buttons, slots, frame: r(document.querySelector('.frame')), html: getComputedStyle(document.documentElement).getPropertyValue('--u') }
})()`)
console.log(JSON.stringify(report, null, 2))
ws.close(); chrome.kill(); process.exit(0)
