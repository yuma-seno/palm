// Screenshot + geometry probe for the dev gallery, over CDP (Node 24's WebSocket).
// Usage: node shoot.mjs <state> [<state> ...]   e.g. node shoot.mjs 05 06 06n 07
import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'

const PORT = 9333
const BASE = `http://127.0.0.1:${PORT}`
const APP = 'http://127.0.0.1:5199'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const chrome = spawn('chromium', [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
  '--force-device-scale-factor=2', '--font-render-hinting=none',
  `--remote-debugging-port=${PORT}`, '--user-data-dir=/tmp/d149/prof', 'about:blank',
], { stdio: 'ignore' })

let wsUrl
for (let i = 0; i < 100; i += 1) {
  try {
    const r = await fetch(`${BASE}/json/version`)
    wsUrl = (await r.json()).webSocketDebuggerUrl
    break
  } catch { await sleep(200) }
}
if (!wsUrl) throw new Error('chromium did not come up')

const ws = new WebSocket(wsUrl)
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })

let nextId = 1
const pending = new Map()
ws.onmessage = (e) => {
  const msg = JSON.parse(e.data)
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id)
    pending.delete(msg.id)
    if (msg.error) reject(new Error(JSON.stringify(msg.error)))
    else resolve(msg.result)
  }
}
const send = (method, params = {}, sessionId) =>
  new Promise((resolve, reject) => {
    const id = nextId++
    pending.set(id, { resolve, reject })
    ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }))
  })

const { targetId } = await send('Target.createTarget', { url: 'about:blank' })
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })
const call = (m, p) => send(m, p, sessionId)

await call('Page.enable')
await call('Runtime.enable')
await call('Emulation.setDeviceMetricsOverride', {
  width: 390, height: 844, deviceScaleFactor: 2, mobile: true,
})

/** Every element the probe cares about, named, with its box and its own ink box. */
const PROBE = `(() => {
  const out = []
  const push = (name, el) => {
    if (!el) { out.push({ name, missing: true }); return }
    const r = el.getBoundingClientRect()
    const cs = getComputedStyle(el)
    const range = document.createRange()
    let ink = null
    if (el.childNodes.length) {
      try {
        range.selectNodeContents(el)
        const rr = range.getBoundingClientRect()
        ink = { x: +rr.x.toFixed(1), y: +rr.y.toFixed(1), w: +rr.width.toFixed(1), h: +rr.height.toFixed(1) }
      } catch {}
    }
    out.push({ name, x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1),
      text: (el.textContent || '').slice(0, 24), fontSize: cs.fontSize, ink })
  }
  const text = (t) => [...document.querySelectorAll('span,div,button')]
    .filter((e) => e.textContent.trim() === t).sort((a, b) => a.contains(b) ? 1 : -1)[0]
  push('screen', document.querySelector('.screen'))
  push('bet-label', text('ベット'))
  push('stack-label', text('スタック'))
  const nums = [...document.querySelectorAll('.num')]
  push('bet-num', nums[0]); push('stack-num', nums[1])
  push('turn', [...document.querySelectorAll('span')].find((e) => /番の番|あなたの番|離席中/.test(e.textContent) && e.children.length === 0))
  push('badge', [...document.querySelectorAll('span')].find((e) => /^(BTN|SB |BB )/.test(e.textContent.trim())))
  document.querySelectorAll('button').forEach((b, i) => push('button' + i + ':' + b.textContent.trim(), b))
  const hand = document.querySelector('.gesture')
  push('hand', hand)
  if (hand) [...hand.children].forEach((c, i) => push('card' + i, c))
  const odds = [...document.querySelectorAll('div')]
    .find((d) => d.textContent.includes('役の確率') && d.querySelectorAll('div').length >= 7)
  push('odds', odds)
  if (odds) [...odds.querySelectorAll('div')].slice(0, 8).forEach((d, i) => push('odds-row' + i, d))
  return JSON.stringify(out)
})()`

// The design's own typeface, so the comparison measures the layout rather than
// whatever CJK font this runner happens to have (it has none).
const FONT = readFileSync('/tmp/atomaton-workspace/d149/font.css', 'utf8')

for (const state of process.argv.slice(2)) {
  await call('Page.navigate', { url: `${APP}/dev?s=${state}` })
  await sleep(900)
  await call('Runtime.evaluate', { expression: `(() => {
    const s = document.createElement('style')
    s.textContent = ${JSON.stringify(FONT)} + ':root{--font:Palm, sans-serif}'
    document.head.append(s)
    return document.fonts.ready.then(() => true)
  })()`, awaitPromise: true, returnByValue: true })
  await sleep(500)
  const { result } = await call('Runtime.evaluate', { expression: PROBE, returnByValue: true })
  const rows = JSON.parse(result.value)
  console.log(`\n===== ?s=${state}`)
  for (const r of rows) {
    if (r.missing) { console.log(`  ${r.name.padEnd(22)} MISSING`); continue }
    const ink = r.ink ? ` ink[${r.ink.x},${r.ink.y} ${r.ink.w}x${r.ink.h}]` : ''
    console.log(`  ${r.name.padEnd(22)} box[${r.x},${r.y} ${r.w}x${r.h}] ${r.fontSize} "${r.text}"${ink}`)
  }
  const shot = await call('Page.captureScreenshot', { format: 'png' })
  writeFileSync(`/tmp/d149/shot-${state}.png`, Buffer.from(shot.data, 'base64'))
  console.log(`  shot: /tmp/d149/shot-${state}.png`)
}

ws.close()
chrome.kill()
process.exit(0)
