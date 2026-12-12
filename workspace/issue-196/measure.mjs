// Measure the dealer board as the browser lays it out (throwaway, not committed).
const [url, width, height] = process.argv.slice(2)

const { spawn } = await import('node:child_process')

const chrome = spawn('chromium', [
  '--headless=new',
  '--no-sandbox',
  '--disable-gpu',
  '--remote-debugging-port=9333',
  `--window-size=${width},${height}`,
  'about:blank',
], { stdio: 'ignore' })

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function targets() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch('http://127.0.0.1:9333/json/list')
      const list = await res.json()
      const page = list.find((t) => t.type === 'page')
      if (page) return page
    } catch {}
    await sleep(250)
  }
  throw new Error('no devtools target')
}

const page = await targets()
const ws = new WebSocket(page.webSocketDebuggerUrl)
let id = 0
const pending = new Map()
ws.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data)
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg)
    pending.delete(msg.id)
  }
})
await new Promise((r) => ws.addEventListener('open', r))

const send = (method, params = {}) =>
  new Promise((resolve) => {
    const callId = ++id
    pending.set(callId, resolve)
    ws.send(JSON.stringify({ id: callId, method, params }))
  })

await send('Page.enable')
await send('Runtime.enable')
await send('Emulation.setDeviceMetricsOverride', {
  width: Number(width),
  height: Number(height),
  deviceScaleFactor: 1,
  mobile: false,
})
await send('Page.navigate', { url })
await sleep(2500)

const expression = `(() => {
  const rect = (el) => { const r = el.getBoundingClientRect(); return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1), right: +r.right.toFixed(1), bottom: +r.bottom.toFixed(1) } }
  const all = [...document.querySelectorAll('*')]
  const pill = all.find((d) => d.textContent.trim() === '場を開く' && getComputedStyle(d).position === 'absolute')
  const dashed = all.filter((d) => getComputedStyle(d).borderTopStyle === 'dashed').map(rect)
  const pot = all.find((d) => d.textContent.trim() === '4,300' && getComputedStyle(d).position === 'absolute')
  const cards = [...document.querySelectorAll('svg')].slice(1).map(rect)
  return JSON.stringify({
    viewport: { w: innerWidth, h: innerHeight },
    cards, dashed,
    pill: pill ? rect(pill) : null,
    pot: pot ? rect(pot) : null,
  }, null, 1)
})()`

const result = await send('Runtime.evaluate', { expression, returnByValue: true })
console.log(result.result?.result?.value ?? JSON.stringify(result))
ws.close()
chrome.kill()
process.exit(0)
