// Measure the home screens in a real Chromium at several viewport heights.
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const PORT = 9333
const APP = process.env.APP ?? 'http://localhost:5199'
const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'

const chrome = spawn('/usr/bin/chromium', [
  '--headless=new',
  `--remote-debugging-port=${PORT}`,
  '--no-sandbox',
  '--disable-gpu',
  '--hide-scrollbars',
  '--user-data-dir=/tmp/chrome-home-measure',
  'about:blank',
], { stdio: 'ignore' })

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function target() {
  for (let i = 0; i < 100; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`)
      const list = await res.json()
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

const MEASURE = `(() => {
  const box = (el) => {
    if (!el) return null
    const b = el.getBoundingClientRect()
    const r = (n) => Math.round(n * 10) / 10
    return { top: r(b.top), bottom: r(b.bottom), left: r(b.left), right: r(b.right), h: r(b.height) }
  }
  const buttons = [...document.querySelectorAll('button')]
  const addButton = buttons.find((b) => b.textContent.trim() === '追加')
  const bar = addButton ? addButton.parentElement : null
  const statsButton = buttons.find((b) => b.textContent.includes('ハンド') && b.textContent.includes('VPIP'))
  const errorText = [...document.querySelectorAll('div')].find((d) =>
    /パスキーで続けてください/.test(d.textContent) && d.children.length === 0)
  const hero = buttons.find((b) => /卓に入る|卓を開く/.test(b.textContent) && b.getBoundingClientRect().height > 150)
  const rest = buttons.filter((b) => b !== hero && /卓に入る|卓を開く/.test(b.textContent) && b !== statsButton)
  return {
    viewport: { w: innerWidth, h: innerHeight },
    hero: box(hero),
    heroText: hero ? hero.textContent.slice(0, 12) : null,
    rest: box(rest[0]),
    stats: box(statsButton),
    error: box(errorText),
    bar: box(bar),
  }
})()`

const results = []
const shots = []

for (const [state, sizes] of [
  ['01', [844, 800, 780, 700, 667, 568, 1000]],
  ['01m', [844, 800, 780, 700, 667, 568, 1000]],
]) {
  for (const height of sizes) {
    const url = await target()
    const ws = new WebSocket(url)
    await new Promise((res, rej) => {
      ws.addEventListener('open', res)
      ws.addEventListener('error', rej)
    })
    const cdp = new Cdp(ws)
    await cdp.send('Page.enable')
    await cdp.send('Emulation.setUserAgentOverride', { userAgent: IPHONE_UA })
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 390, height, deviceScaleFactor: 2, mobile: true,
    })
    await cdp.send('Page.navigate', { url: `${APP}/dev/?s=${state}` })
    await sleep(1200)
    const out = await cdp.send('Runtime.evaluate', { expression: MEASURE, returnByValue: true })
    const top = out.result.value
    // Where the last row lands once the column is scrolled to its end.
    const scrolled = await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        const add = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '追加')
        const bar = add ? add.parentElement : null
        const col = document.querySelector('div[style*="overflow-y"]')
        if (col) col.scrollTop = col.scrollHeight
        const b = (el) => el ? Math.round(el.getBoundingClientRect().bottom * 10) / 10 : null
        const statsBtn = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('VPIP'))
        return { last: b(statsBtn ?? [...document.querySelectorAll('button')].find((x) => x.textContent.includes('卓を開く') && x.getBoundingClientRect().height < 150)), barTop: bar ? Math.round(bar.getBoundingClientRect().top*10)/10 : null, scrollTop: col ? col.scrollTop : null }
      })()`,
      returnByValue: true,
    })
    results.push({ state, height, ...top, end: scrolled.result.value })

    if (height === 844 || height === 667) {
      const shot = await cdp.send('Page.captureScreenshot', { format: 'png' })
      const path = `/tmp/atomaton-workspace/shot-${state}-${height}.png`
      writeFileSync(path, Buffer.from(shot.data, 'base64'))
      shots.push(path)
    }
    ws.close()
  }
}

chrome.kill()

for (const r of results) {
  const overlaps = []
  if (r.hero && r.rest && r.hero.bottom > r.rest.top) overlaps.push(`hero/rest ${r.hero.bottom}>${r.rest.top}`)
  if (r.rest && r.stats && r.rest.bottom > r.stats.top) overlaps.push(`rest/stats ${r.rest.bottom}>${r.stats.top}`)
  if (r.rest && r.error && r.rest.bottom > r.error.top) overlaps.push(`rest/error`)
  if (r.stats && r.bar && r.stats.bottom > r.bar.top) overlaps.push(`stats/bar ${r.stats.bottom}>${r.bar.top}`)
  if (r.error && r.bar && r.error.bottom > r.bar.top) overlaps.push(`error/bar ${r.error.bottom}>${r.bar.top}`)
  if (r.rest && r.bar && r.rest.bottom > r.bar.top) overlaps.push(`rest/bar ${r.rest.bottom}>${r.bar.top}`)
  console.log(
    `s=${r.state} h=${r.height}`,
    'hero', r.hero ? `${r.hero.top}..${r.hero.bottom}` : '-',
    'rest', r.rest ? `${r.rest.top}..${r.rest.bottom}` : '-',
    'stats', r.stats ? `${r.stats.top}..${r.stats.bottom}` : '-',
    'bar', r.bar ? `${r.bar.top}..${r.bar.bottom}` : '-',
    `end(last/bar) ${r.end.last}/${r.end.barTop} scrollTop ${r.end.scrollTop}`,
    overlaps.length ? `OVERLAP ${overlaps.join(', ')}` : 'ok',
  )
}
console.log('shots', shots.join(' '))
