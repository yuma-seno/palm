// Two checks the geometry pass cannot make: what is on top where (taps), and
// what the column does once the install bar is gone.
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const PORT = 9334
const APP = 'http://localhost:5199'
const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'

const chrome = spawn('/usr/bin/chromium', [
  '--headless=new', `--remote-debugging-port=${PORT}`, '--no-sandbox', '--disable-gpu',
  '--hide-scrollbars', '--user-data-dir=/tmp/chrome-home-checks', 'about:blank',
], { stdio: 'ignore' })

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function target() {
  for (let i = 0; i < 100; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
      const page = list.find((t) => t.type === 'page')
      if (page) return page.webSocketDebuggerUrl
    } catch {}
    await sleep(100)
  }
  throw new Error('no page target')
}

class Cdp {
  constructor(ws) {
    this.ws = ws
    this.id = 0
    this.pending = new Map()
    ws.addEventListener('message', (e) => {
      const msg = JSON.parse(e.data)
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id)
        this.pending.delete(msg.id)
        msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result)
      }
    })
  }
  send(method, params = {}) {
    const id = ++this.id
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }
}

async function session(state, height, before) {
  const ws = new WebSocket(await target())
  await new Promise((res, rej) => {
    ws.addEventListener('open', res)
    ws.addEventListener('error', rej)
  })
  const cdp = new Cdp(ws)
  await cdp.send('Page.enable')
  await cdp.send('Emulation.setUserAgentOverride', { userAgent: IPHONE_UA })
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height, deviceScaleFactor: 2, mobile: true })
  await cdp.send('Page.navigate', { url: `${APP}/dev/?s=${state}` })
  await sleep(900)
  if (before) await cdp.send('Runtime.evaluate', { expression: before })
  await sleep(600)
  return { cdp, ws }
}

const where = (x, y) => `(() => {
  const el = document.elementFromPoint(${x}, ${y})
  return el ? (el.tagName + ' ' + (el.textContent || '').trim().slice(0, 14)) : 'none'
})()`

// 1. Who owns the taps: the login button at its own middle, and a card body.
{
  const { cdp, ws } = await session('01', 667)
  for (const [label, x, yy] of [['login', 360, 74], ['hero card', 195, 250], ['header mark', 36, 53]]) {
    const r = await cdp.send('Runtime.evaluate', { expression: where(x, yy), returnByValue: true })
    console.log(`tap@${label} (${x},${yy}) ->`, r.result.value)
  }
  ws.close()
}

// 2. With the bar dismissed there is no bar and no reserved foot.
for (const height of [844, 700, 667, 568]) {
  const { cdp, ws } = await session(
    '01m',
    height,
    `localStorage.setItem('palm.install.dismissed', String(Date.now()))`,
  )
  const r = await cdp.send('Runtime.evaluate', {
    expression: `(() => {
      const b = [...document.querySelectorAll('button')]
      const add = b.find((x) => x.textContent.trim() === '追加')
      const stats = b.find((x) => x.textContent.includes('VPIP'))
      const hero = b.find((x) => /卓を開く/.test(x.textContent) && x.getBoundingClientRect().height > 150)
      const r = (el) => el ? [Math.round(el.getBoundingClientRect().top), Math.round(el.getBoundingClientRect().bottom)] : null
      const col = document.querySelector('div[style*="overflow-y"]')
      return { hero: r(hero), stats: r(stats), bar: add ? r(add.parentElement) : null, scrollHeight: col && col.scrollHeight, clientHeight: col && col.clientHeight }
    })()`,
    returnByValue: true,
  })
  console.log(`no bar s=01m h=${height}`, JSON.stringify(r.result.value))
  if (height === 667) {
    const shot = await cdp.send('Page.captureScreenshot', { format: 'png' })
    writeFileSync('/tmp/atomaton-workspace/shot-01m-667-nobar.png', Buffer.from(shot.data, 'base64'))
  }
  ws.close()
}

chrome.kill()
