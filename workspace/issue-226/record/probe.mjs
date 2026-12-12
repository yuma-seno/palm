// Dev scratch: open a page in headless Chromium and evaluate one expression in
// it, printing what it returns. Used to read a GIF's own pixels back — the
// browser is the decoder, so what it hands back is what a comment will show.
//
//   node probe.mjs <url> <expression>
//
import { spawn } from 'node:child_process'
import { get } from 'node:http'

const [url, expression] = process.argv.slice(2)
const port = 9800 + Math.floor(Math.random() * 400)
const chrome = spawn(
  'chromium',
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--hide-scrollbars',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=/tmp/chrome-probe-${port}`,
    '--allow-file-access-from-files',
    '--window-size=400,900',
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
  throw new Error('no debugging port')
}
const targets = await json('/json/list')
const page = targets.find((target) => target.type === 'page')
const socket = new WebSocket(page.webSocketDebuggerUrl)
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
await send('Runtime.enable')
await send('Page.navigate', { url })
await sleep(600)
const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
console.log(JSON.stringify(result.result?.value ?? result, null, 2))
socket.close()
chrome.kill('SIGKILL')
process.exit(0)
