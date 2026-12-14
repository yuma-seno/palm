// Every screen the gallery draws, in every language, at both ratios the frame
// allows: the words that do not fit, wrap when they should not, or leave the
// frame.
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'

const PORT = 5174
const RATIOS = [3 / 2, 12 / 5]
const LANGS = ['en', 'ja', 'zh-Hans', 'ko', 'es', 'pt-BR']

const gallery = readFileSync('/home/runner/work/palm/palm/src/dev/Gallery.tsx', 'utf8')
const screens = process.argv[2]
  ? process.argv[2].split(',')
  : [...gallery.matchAll(/\n  '?([0-9a-z-]+)'?: [<(]/g)].map((m) => m[1])

const chrome = spawn(
  'chromium',
  ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--remote-debugging-port=9226', '--user-data-dir=/tmp/cdp-sweep', 'about:blank'],
  { stdio: 'ignore' },
)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

let list = null
for (let i = 0; i < 100 && list === null; i += 1) {
  try {
    const res = await fetch('http://127.0.0.1:9226/json/list')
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

const SWEEP = String.raw`
(() => {
  const frame = document.querySelector('.frame').getBoundingClientRect()
  const problems = []
  const name = (el) => {
    const cls = typeof el.className === 'string' && el.className ? '.' + el.className.split(' ')[0] : ''
    return el.tagName.toLowerCase() + cls
  }
  const leaves = [...document.querySelectorAll('*')]
    .filter((el) => {
      if (el.children.length > 0) return false
      const text = el.textContent.trim()
      if (!text) return false
      const box = el.getBoundingClientRect()
      return box.width > 0 && box.height > 0
    })
    .map((el) => {
      const range = document.createRange()
      range.selectNodeContents(el)
      return { el, box: el.getBoundingClientRect(), lines: [...range.getClientRects()], text: el.textContent.trim() }
    })

  const over = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5

  for (const leaf of leaves) {
    const { el, box, text } = leaf
    const short = text.length <= 24
    if (short && leaf.lines.length > 1) {
      problems.push('wrapped: ' + name(el) + ' "' + text + '" ' + leaf.lines.length + ' lines in ' + Math.round(box.width) + 'px, size ' + getComputedStyle(el).fontSize)
    }
    // A word drawn outside the frame, or below its bottom edge.
    for (const line of leaf.lines) {
      if (line.left < frame.left - 0.5 || line.right > frame.right + 0.5) {
        problems.push('outside the frame sideways: ' + name(el) + ' "' + text.slice(0, 24) + '" [' + [line.left, line.right].map(Math.round) + '] frame [' + [frame.left, frame.right].map(Math.round) + ']')
      }
      if (line.bottom > frame.bottom + 0.5) {
        problems.push('below the frame: ' + name(el) + ' "' + text.slice(0, 24) + '" bottom ' + Math.round(line.bottom) + ' frame bottom ' + Math.round(frame.bottom))
      }
    }
    if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0) {
      problems.push('clipped: ' + name(el) + ' "' + text.slice(0, 24) + '" ' + el.clientWidth + ' < ' + el.scrollWidth)
    }
  }

  // Two words drawn over each other: the layout that puts them apart has failed.
  for (let i = 0; i < leaves.length; i += 1) {
    for (let j = i + 1; j < leaves.length; j += 1) {
      const a = leaves[i]
      const b = leaves[j]
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue
      for (const la of a.lines) {
        for (const lb of b.lines) {
          if (!over(la, lb)) continue
          problems.push('over another word: ' + name(a.el) + ' "' + a.text.slice(0, 20) + '" [' + [la.left, la.top].map(Math.round) + '] / "' + b.text.slice(0, 20) + '" [' + [lb.left, lb.top].map(Math.round) + ']')
        }
      }
    }
  }
  return problems
})()
`

const found = []
for (const language of LANGS) {
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: Math.round(390 * RATIOS[1]), deviceScaleFactor: 1, mobile: true })
  await send('Page.navigate', { url: `http://localhost:${PORT}/dev?s=01` })
  await sleep(600)
  await evaluate(`localStorage.setItem('palm.language', ${JSON.stringify(language)})`)
  for (const screen of screens) {
    for (const ratio of RATIOS) {
      await send('Emulation.setDeviceMetricsOverride', { width: 390, height: Math.round(390 * ratio), deviceScaleFactor: 1, mobile: true })
      await send('Page.navigate', { url: `http://localhost:${PORT}/dev?s=${screen}` })
      await sleep(420)
      const problems = await evaluate(SWEEP)
      const tag = `${language.padEnd(7)} ${screen.padEnd(16)} ${ratio === 1.5 ? '3:2 ' : '12:5'}`
      for (const problem of problems) found.push(`${tag} ${problem}`)
    }
  }
  console.error(`${language} done`)
}

console.log(JSON.stringify({ screens, languages: LANGS, problems: found }, null, 2))
ws.close()
chrome.kill()
process.exit(0)
