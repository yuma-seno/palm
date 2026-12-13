// Screenshot a gallery screen through CDP, with an exact 390x844 @2x viewport.
// usage: node shot.mjs <url> <out.png> [width] [height]
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const [url, out, w = '390', h = '844'] = process.argv.slice(2)
const width = Number(w)
const height = Number(h)

const chrome = spawn('chromium', [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
  '--remote-debugging-port=9333', '--remote-allow-origins=*', 'about:blank',
], { stdio: 'ignore' })

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function main() {
  let version
  for (let i = 0; i < 50; i++) {
    try {
      const res = await fetch('http://127.0.0.1:9333/json/version')
      version = await res.json()
      break
    } catch { await sleep(200) }
  }
  if (!version) throw new Error('chromium did not start')
  const ws = new WebSocket(version.webSocketDebuggerUrl)
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j })
  let id = 0
  const pending = new Map()
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data)
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id) }
  }
  const send = (method, params = {}, sessionId) => new Promise((resolve) => {
    const n = ++id
    pending.set(n, resolve)
    ws.send(JSON.stringify({ id: n, method, params, sessionId }))
  })

  const { result: { targetId } } = await send('Target.createTarget', { url: 'about:blank' })
  const { result: { sessionId } } = await send('Target.attachToTarget', { targetId, flatten: true })
  await send('Page.enable', {}, sessionId)
  await send('Emulation.setDeviceMetricsOverride', {
    width, height, deviceScaleFactor: 2, mobile: true,
  }, sessionId)
  await send('Emulation.setSafeAreaInsetsOverride', {
    insets: { top: 0, topMax: 0, left: 0, leftMax: 0, bottom: 0, bottomMax: 0, right: 0, rightMax: 0 },
  }, sessionId)
  await send('Page.navigate', { url }, sessionId)
  await sleep(3500)
  const rect = await send('Runtime.evaluate', {
    expression: `(() => {
      const f = document.querySelector('.frame');
      const g = document.querySelector('.fit');
      const s = document.querySelector('.stage');
      const r = (el) => el ? JSON.parse(JSON.stringify(el.getBoundingClientRect())) : null;
      return JSON.stringify({
        inner: [innerWidth, innerHeight, devicePixelRatio],
        stage: r(s), fit: r(g), frame: r(f),
        u: f ? getComputedStyle(f).getPropertyValue('--u') : null,
      });
    })()`,
    returnByValue: true,
  }, sessionId)
  console.log(rect.result?.result?.value)
  const shot = await send('Page.captureScreenshot', { format: 'png' }, sessionId)
  writeFileSync(out, Buffer.from(shot.result.data, 'base64'))
  await send('Target.closeTarget', { targetId })
  ws.close()
  chrome.kill()
}

main().catch((e) => { console.error(e); chrome.kill(); process.exit(1) })
