import { spawn } from 'node:child_process'
const CHROME = '/usr/bin/chromium', PORT = 9223
const chrome = spawn(CHROME, ['--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars',`--remote-debugging-port=${PORT}`,'about:blank'])
chrome.stderr.on('data', () => {})
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let ws
for (let i = 0; i < 40 && !ws; i += 1) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
    const page = list.find((t) => t.type === 'page')
    if (page) {
      ws = new WebSocket(page.webSocketDebuggerUrl)
      await new Promise((r) => ws.addEventListener('open', r, { once: true }))
    }
  } catch {}
  if (!ws) await sleep(250)
}
let id = 0
const waiting = new Map()
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); const d = waiting.get(m.id); if (d) { waiting.delete(m.id); d(m.result) } })
const send = (method, params = {}) => new Promise((r) => { id += 1; waiting.set(id, r); ws.send(JSON.stringify({ id, method, params })) })
await send('Page.enable'); await send('Runtime.enable')
const [w, h, screen] = [Number(process.argv[2]), Number(process.argv[3]), process.argv[4]]
await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: true })
await send('Page.navigate', { url: `http://localhost:5173/dev?s=${screen}` })
await sleep(1800)
const r = await send('Runtime.evaluate', { returnByValue: true, expression: `(() => {
  const rect = (el) => el ? [Math.round(el.getBoundingClientRect().x), Math.round(el.getBoundingClientRect().y), Math.round(el.getBoundingClientRect().width), Math.round(el.getBoundingClientRect().height)] : null
  const frame = document.querySelector('.frame')
  const screen = document.querySelector('.screen')
  const texts = [...document.querySelectorAll('div,span')].filter((e) => e.textContent.trim() === 'ベット' || e.textContent.trim() === 'ポット')
  return JSON.stringify({ frame: rect(frame), screen: rect(screen), u: getComputedStyle(frame).getPropertyValue('--u'), labels: texts.map((e) => [e.textContent.trim(), rect(e)]) })
})()` })
console.log(r.result.value)
ws.close(); chrome.kill()
