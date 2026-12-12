// The gallery, photographed at the sizes a phone can be. Dev scratch: chromium's
// own --window-size leaves the window's chrome in the layout, so the viewport is
// set through CDP instead and every shot is exactly the size named here.
import { spawn } from 'node:child_process'
import { writeFileSync, mkdirSync } from 'node:fs'

const CHROME = '/usr/bin/chromium'
const PORT = 9222
const BASE = process.env.BASE ?? 'http://localhost:5173/dev?s='

const VIEWS = [
  ['390x844', 390, 844],
  ['844x390', 844, 390],
  ['600x600', 600, 600],
  ['320x568', 320, 568],
  ['331x844', 331, 844],
].filter(([name]) => (process.env.VIEWS ?? '390x844,844x390,600x600,320x568').split(',').includes(name))
const SCREENS = process.argv.slice(2).length > 0 ? process.argv.slice(2) : ['dealer-wait', 'dealer', '05']
const OUT = '/tmp/atomaton-workspace/shots'

const chrome = spawn(CHROME, [
  '--headless=new',
  '--no-sandbox',
  '--disable-gpu',
  '--hide-scrollbars',
  `--remote-debugging-port=${PORT}`,
  'about:blank',
])
chrome.stderr.on('data', () => {})

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function target() {
  for (let i = 0; i < 40; i += 1) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
      const page = list.find((t) => t.type === 'page')
      if (page) return page.webSocketDebuggerUrl
    } catch {
      // The browser is not listening yet.
    }
    await sleep(250)
  }
  throw new Error('no devtools target')
}

const url = await target()
const ws = new WebSocket(url)
await new Promise((r) => ws.addEventListener('open', r, { once: true }))
let id = 0
const waiting = new Map()
ws.addEventListener('message', (event) => {
  const message = JSON.parse(event.data)
  const done = waiting.get(message.id)
  if (done) {
    waiting.delete(message.id)
    done(message.result)
  }
})
const send = (method, params = {}) =>
  new Promise((r) => {
    id += 1
    waiting.set(id, r)
    ws.send(JSON.stringify({ id, method, params }))
  })

await send('Page.enable')
await send('Runtime.enable')
mkdirSync(OUT, { recursive: true })

for (const [name, width, height] of VIEWS) {
  await send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: true,
  })
  for (const screen of SCREENS) {
    await send('Page.navigate', { url: `${BASE}${screen}` })
    await sleep(1500)
    const shot = await send('Page.captureScreenshot', { format: 'png' })
    writeFileSync(`${OUT}/${screen}-${name}.png`, Buffer.from(shot.data, 'base64'))
    // What the frame decided, so a shot that looks wrong says why.
    const probe = await send('Runtime.evaluate', {
      expression:
        "(() => { const f = document.querySelector('.frame'); const s = document.querySelector('.stage'); return JSON.stringify({ glass: [innerWidth, innerHeight], stage: s && [s.getBoundingClientRect().width, s.getBoundingClientRect().height], frame: f && [f.getBoundingClientRect().width, f.getBoundingClientRect().height], style: f && f.getAttribute('style') }) })()",
      returnByValue: true,
    })
    console.log(screen, name, probe.result.value)
  }
}

ws.close()
chrome.kill()
