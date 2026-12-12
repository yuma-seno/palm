// Dev scratch: sample the dev gallery once per animation frame and report when
// the number of card svgs on the screen changes, and how many of them are backs.
//
//   node measure.mjs <url> <ms>
//
// Card svgs are picked out by the card's own ratio, so the QR code and the live
// edge's line are not counted. A card being laid or turned draws two svgs (back
// and face); a card that is settled draws one. So a frame that shows a card with
// no back is a frame that showed its face before it was dealt.
import { spawn } from 'node:child_process'
import { get } from 'node:http'

const [url, windowArg = '2500'] = process.argv.slice(2)
const port = 9800 + Math.floor(Math.random() * 400)
const chrome = spawn(
  'chromium',
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--hide-scrollbars',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=/tmp/chrome-measure-${port}`,
    '--window-size=844,390',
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
await sleep(400)

const expression = `
(async () => {
  const isCard = (svg) => {
    const view = (svg.getAttribute('viewBox') || '').split(' ').map(Number)
    return view.length === 4 && view[2] > 0 && Math.abs(view[3] / view[2] - 1.44) < 0.12
  }
  const sample = () => {
    const cards = [...document.querySelectorAll('svg')].filter(isCard)
    return [cards.length, cards.filter((svg) => svg.querySelector('pattern')).length]
  }
  const marks = []
  const began = performance.now()
  return await new Promise((resolve) => {
    const tick = () => {
      const [cards, backs] = sample()
      const last = marks[marks.length - 1]
      if (!last || last[0] !== cards || last[1] !== backs) {
        marks.push([cards, backs, Math.round(performance.now() - began)])
      }
      if (performance.now() - began < ${Number(windowArg)}) requestAnimationFrame(tick)
      else resolve(marks)
    }
    tick()
  })
})()
`
const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
const marks = result.result?.value ?? []
console.log('cards, backs, ms after the sample began')
for (const mark of marks) console.log(mark.join(', '))
socket.close()
chrome.kill('SIGKILL')
process.exit(0)
