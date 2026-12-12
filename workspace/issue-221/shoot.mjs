// Screenshots of the gallery at a given viewport, through the DevTools protocol:
// `--window-size` on this chromium does not reach the layout viewport, so the
// size is set with Emulation.setDeviceMetricsOverride instead.
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'

const BOARD = 'http://127.0.0.1:9222'
const ORIGIN = process.env.ORIGIN ?? 'http://127.0.0.1:5199'
const OUT = process.env.OUT ?? '/tmp/atomaton-workspace/shots'
const WAIT = Number(process.env.WAIT ?? 2500)

/** The screens to shoot, as the gallery keys them. */
const SHOTS = (process.env.SHOTS ?? '01,01m,02,03,04,09,11,12').split(',')
/** width x height of the glass each screen is shot at. */
const GLASSES = (process.env.GLASSES ?? '390x844,844x390,500x800,600x600,375x1024,320x568')
  .split(',')
  .map((glass) => glass.split('x').map(Number))

mkdirSync(OUT, { recursive: true })

const chromium = spawn(
  'chromium',
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--hide-scrollbars',
    '--remote-debugging-port=9222',
    '--remote-allow-origins=*',
    'about:blank',
  ],
  { stdio: 'ignore' },
)

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function target() {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      const list = await (await fetch(`${BOARD}/json/list`)).json()
      const page = list.find((entry) => entry.type === 'page')
      if (page) return page
    } catch {
      // not up yet
    }
    await sleep(200)
  }
  throw new Error('chromium did not open a page')
}

/** One request on the page's socket, answered by its id. */
function connect(url) {
  const socket = new WebSocket(url)
  let next = 0
  const waiting = new Map()
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data)
    const resolve = waiting.get(message.id)
    if (resolve === undefined) return
    waiting.delete(message.id)
    resolve(message.result)
  })
  const open = new Promise((resolve) => socket.addEventListener('open', resolve))
  const send = async (method, params = {}) => {
    await open
    const id = (next += 1)
    return new Promise((resolve) => {
      waiting.set(id, resolve)
      socket.send(JSON.stringify({ id, method, params }))
    })
  }
  return { send, close: () => socket.close() }
}

const page = await target()
const { send, close } = connect(page.webSocketDebuggerUrl)

// An iPhone, so the install bar is the one a phone shows rather than nothing: the
// gallery draws the screen a player sees, and the bar is part of it.
await send('Emulation.setUserAgentOverride', {
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
})

for (const [width, height] of GLASSES) {
  await send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: false,
  })
  for (const screen of SHOTS) {
    await send('Page.navigate', { url: `${ORIGIN}/dev?s=${screen}` })
    await sleep(WAIT)
    // A shot is only worth writing if the app is on the page: a dev server that
    // is not listening leaves chromium's own error page, which screenshots
    // perfectly and says nothing about the screen. Ask for the screen's own box.
    const { result } = await send('Runtime.evaluate', {
      expression: `JSON.stringify({
        screens: document.querySelectorAll('.screen').length,
        title: document.title,
        text: (document.body.innerText || '').slice(0, 120),
      })`,
      returnByValue: true,
    })
    const seen = JSON.parse(result.value)
    if (seen.screens < 1) {
      throw new Error(`${width}x${height} ${screen}: no .screen on the page (title ${JSON.stringify(seen.title)}, text ${JSON.stringify(seen.text)})`)
    }
    const { data } = await send('Page.captureScreenshot', { format: 'png' })
    const name = `${width}x${height}-${screen}.png`
    writeFileSync(`${OUT}/${name}`, Buffer.from(data, 'base64'))
    console.log(name)
  }
}

close()
chromium.kill()
