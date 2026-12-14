// The hero card of the home screen, in every language at both ratios: the room
// between the card's title and the QR glyph drawn beside it.
import { spawn } from 'node:child_process'
const PORT = 5174
const chrome = spawn('chromium', ['--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars','--remote-debugging-port=9228','--user-data-dir=/tmp/cdp-verify','about:blank'], { stdio: 'ignore' })
const sleep = (ms) => new Promise(r => setTimeout(r, ms))
let list = null
for (let i = 0; i < 100 && list === null; i += 1) { try { const r = await fetch('http://127.0.0.1:9228/json/list'); if (r.ok) list = await r.json() } catch {}; if (list === null) await sleep(100) }
const ws = new WebSocket(list.find(t => t.type === 'page').webSocketDebuggerUrl)
await new Promise(r => (ws.onopen = r))
let id = 0; const pending = new Map()
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result) } }
const send = (method, params = {}) => new Promise((resolve, reject) => { const i = ++id; pending.set(i, { resolve, reject }); ws.send(JSON.stringify({ id: i, method, params })) })
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails))
  return r.result.value
}
await send('Page.enable')
const SCREEN = process.argv[2] ?? '01'
const CHECK = String.raw`
(() => {
  const frame = document.querySelector('.frame').getBoundingClientRect()
  const unit = parseFloat(getComputedStyle(document.querySelector('.frame')).getPropertyValue('--u'))
  const buttons = [...document.querySelectorAll('button')]
  const hero = buttons.find(b => { const g = b.querySelector('svg'); return g && g.getBoundingClientRect().width > 40 })
  const title = [...hero.querySelectorAll('div')].find(d => d.children.length === 0 && d.textContent.trim())
  const glyph = hero.querySelector('svg').getBoundingClientRect()
  const range = document.createRange(); range.selectNodeContents(title)
  const lines = [...range.getClientRects()]
  const last = lines[lines.length - 1]
  return {
    text: title.textContent.trim(),
    lines: lines.length,
    unit: Math.round(unit * 1000) / 1000,
    window: Math.round((glyph.left - last.right) / unit * 10) / 10,
    design: Math.round((glyph.left - last.right) / unit * 100) / 100,
  }
})()`
for (const ratio of [1.5, 2.4]) {
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: Math.round(390 * ratio), deviceScaleFactor: 1, mobile: true })
  for (const language of ['en', 'ja', 'zh-Hans', 'ko', 'es', 'pt-BR']) {
    await send('Page.navigate', { url: `http://localhost:${PORT}/dev?s=${SCREEN}` }); await sleep(500)
    await evaluate(`localStorage.setItem('palm.language', ${JSON.stringify(language)})`)
    await send('Page.navigate', { url: `http://localhost:${PORT}/dev?s=${SCREEN}` }); await sleep(500)
    const out = await evaluate(CHECK)
    console.log(`${ratio === 1.5 ? '3:2 ' : '12:5'} ${language.padEnd(7)} ${JSON.stringify(out.text).padEnd(12)} lines ${out.lines}  gap ${String(out.design).padStart(6)} design px  (unit ${out.unit})`)
  }
}
ws.close(); chrome.kill(); process.exit(0)
