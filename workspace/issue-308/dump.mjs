// Every word the named screens draw, as the browser lays it out: the box it
// occupies, the size it was given and the tracking, at both ratios and in all
// six languages. What the font model is checked against.
import { spawn } from 'node:child_process'

const PORT = 5174
const RATIOS = [3 / 2, 12 / 5]
const LANGS = ['en', 'ja', 'zh-Hans', 'ko', 'es', 'pt-BR']
const SCREENS = (process.argv[2] ?? '01,03,05f,06n,07b,08n,09x,12,dealer,04a').split(',')

const chrome = spawn(
  'chromium',
  ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--remote-debugging-port=9227', '--user-data-dir=/tmp/cdp-dump', 'about:blank'],
  { stdio: 'ignore' },
)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

let list = null
for (let i = 0; i < 100 && list === null; i += 1) {
  try {
    const res = await fetch('http://127.0.0.1:9227/json/list')
    if (res.ok) list = await res.json()
  } catch {}
  if (list === null) await sleep(100)
}
const ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl)
await new Promise((resolve) => (ws.onopen = resolve))
let id = 0
const pending = new Map()
ws.onmessage = (event) => {
  const message = JSON.parse(event.data)
  if (pending.has(message.id)) {
    const { resolve, reject } = pending.get(message.id)
    pending.delete(message.id)
    message.error ? reject(new Error(JSON.stringify(message.error))) : resolve(message.result)
  }
}
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const messageId = ++id
    pending.set(messageId, { resolve, reject })
    ws.send(JSON.stringify({ id: messageId, method, params }))
  })
const evaluate = async (expression) => {
  const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails))
  return result.result.value
}
await send('Page.enable')

const DUMP = String.raw`
(() => {
  const unit = parseFloat(getComputedStyle(document.querySelector('.frame')).getPropertyValue('--u'))
  return [...document.querySelectorAll('*')]
    .filter((el) => el.children.length === 0 && el.textContent.trim() && el.getBoundingClientRect().width > 0)
    .map((el) => {
      const style = getComputedStyle(el)
      const box = el.getBoundingClientRect()
      const parent = el.parentElement.getBoundingClientRect()
      return {
        text: el.textContent.trim(),
        tag: el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className ? '.' + el.className.split(' ')[0] : ''),
        size: Math.round((parseFloat(style.fontSize) / unit) * 1000) / 1000,
        tracking: style.letterSpacing === 'normal' ? 0 : Math.round((parseFloat(style.letterSpacing) / parseFloat(style.fontSize)) * 10000) / 10000,
        weight: style.fontWeight,
        width: Math.round((box.width / unit) * 100) / 100,
        left: Math.round((box.left / unit) * 100) / 100,
        right: Math.round((box.right / unit) * 100) / 100,
        parent: Math.round((parent.width / unit) * 100) / 100,
      }
    })
})()
`

const dump = {}
for (const language of LANGS) {
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: Math.round(390 * RATIOS[1]), deviceScaleFactor: 1, mobile: true })
  await send('Page.navigate', { url: `http://localhost:${PORT}/dev?s=01` })
  await sleep(600)
  await evaluate(`localStorage.setItem('palm.language', ${JSON.stringify(language)})`)
  for (const screen of SCREENS) {
    for (const ratio of RATIOS) {
      await send('Emulation.setDeviceMetricsOverride', { width: 390, height: Math.round(390 * ratio), deviceScaleFactor: 1, mobile: true })
      await send('Page.navigate', { url: `http://localhost:${PORT}/dev?s=${screen}` })
      await sleep(420)
      dump[`${language} ${screen} ${ratio === 1.5 ? '3:2' : '12:5'}`] = await evaluate(DUMP)
    }
  }
  console.error(`${language} done`)
}
console.log(JSON.stringify(dump, null, 1))
ws.close()
chrome.kill()
process.exit(0)
