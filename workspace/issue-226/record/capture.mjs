// Dev scratch (not part of the repository): drive headless Chromium over CDP and
// save a screenshot every `interval` ms, so an animation can be looked at frame
// by frame and assembled into something a comment can show.
//
//   node capture.mjs <url> <outDir> <width> <height> <ms> [intervalMs] [reloadEveryMs]
//
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { get } from 'node:http'

const args = process.argv.slice(2)
const [url, outDir, w, h, ms, interval = '70'] = args
const width = Number(w)
const height = Number(h)
mkdirSync(outDir, { recursive: true })

const port = 9333 + Math.floor(Math.random() * 400)
const chrome = spawn(
  'chromium',
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--hide-scrollbars',
    '--disable-lcd-text',
    '--force-color-profile=srgb',
    '--disable-dbus',
    ...(process.env.FLAGS ? process.env.FLAGS.split(' ') : []),
    `--remote-debugging-port=${port}`,
    `--user-data-dir=/tmp/chrome-profile-${port}`,
    `--window-size=${width},${height}`,
    'about:blank',
  ],
  { stdio: 'ignore' },
)

const sleep = (t) => new Promise((r) => setTimeout(r, t))

async function json(path) {
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      return await new Promise((resolve, reject) => {
        get({ host: '127.0.0.1', port, path }, (res) => {
          let body = ''
          res.on('data', (chunk) => (body += chunk))
          res.on('end', () => {
            try {
              resolve(JSON.parse(body))
            } catch (error) {
              reject(error)
            }
          })
        }).on('error', reject)
      })
    } catch {
      await sleep(100)
    }
  }
  throw new Error('chromium never answered on its debugging port')
}

// A page target, not the browser: Page and Emulation live on the page.
const targets = await json('/json/list')
const page = targets.find((target) => target.type === 'page')
const webSocketDebuggerUrl = page.webSocketDebuggerUrl
const socket = new WebSocket(webSocketDebuggerUrl)
await new Promise((resolve) => (socket.onopen = resolve))

let nextId = 1
const waiting = new Map()
socket.onmessage = (event) => {
  const message = JSON.parse(event.data)
  if (message.id !== undefined && waiting.has(message.id)) {
    const { resolve, reject } = waiting.get(message.id)
    waiting.delete(message.id)
    message.error ? reject(new Error(JSON.stringify(message.error))) : resolve(message.result)
  }
}
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = nextId++
    waiting.set(id, { resolve, reject })
    socket.send(JSON.stringify({ id, method, params }))
  })

await send('Page.enable')
await send('Emulation.setDeviceMetricsOverride', {
  width,
  height,
  deviceScaleFactor: 1,
  mobile: false,
})
await send('Page.navigate', { url })
// Fonts and the first paint of a screen that is not animating yet.
await sleep(1500)
// Loaded once already, so the modules are in: the reload restarts whatever the
// screen plays on mount, and from here the capture starts at its first frame.
await send('Page.reload')
await sleep(Number(process.env.START ?? 350))

const started = Date.now()
let frames = 0
while (Date.now() - started < Number(ms)) {
  const shot = await send('Page.captureScreenshot', { format: 'png', fromSurface: true })
  writeFileSync(`${outDir}/f${String(frames).padStart(4, '0')}.png`, Buffer.from(shot.data, 'base64'))
  frames++
  const spent = Date.now() - started - frames * Number(interval)
  await sleep(Math.max(0, Number(interval) - 30))
}

console.log(`captured ${frames} frames into ${outDir} (${Date.now() - started}ms)`)
socket.close()
chrome.kill('SIGKILL')
process.exit(0)
