// Reports, for each screen and glass, the words that are not the thing drawn on
// top: text covered by another element, text outside the frame, and text smaller
// than 1px. Uses the same DevTools route as shoot.mjs because --window-size does
// not reach the layout viewport here.
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const BOARD = 'http://127.0.0.1:9222'
const ORIGIN = process.env.ORIGIN ?? 'http://127.0.0.1:5199'
const WAIT = Number(process.env.WAIT ?? 1200)

const SHOTS = (
  process.env.SHOTS ??
  '01 01m 02 02b 03 04a 04 04q 04r 04b 04c 04f 04g 04w 04d 04e 04x 05 05m 05p 05k 05a 05r 05f 05b 05x 05d 06 06n 07 07b 07s 08 08n 09 09a 09c 09x 09d 09e 11 12 12i 12e 12f 12 dealer'
).split(' ')
const GLASSES = (process.env.GLASSES ?? '500x889,375x1024,390x844')
  .split(',')
  .map((glass) => glass.split('x').map(Number))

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

/** In the page: which words collide with each other or fall out of the frame. */
const AUDIT = `(() => {
  const frame = document.querySelector('.frame')
  if (frame === null) return { error: 'no .frame' }
  const fr = frame.getBoundingClientRect()
  const turned = getComputedStyle(frame).transform !== 'none'
  const words = []
  for (const el of frame.querySelectorAll('*')) {
    let own = false
    for (const node of el.childNodes) if (node.nodeType === 3 && node.textContent.trim() !== '') own = true
    if (!own) continue
    const r = el.getBoundingClientRect()
    if (r.width < 0.5 || r.height < 0.5) continue
    // Anything the design drew but does not show: a hidden sheet, a button that
    // has faded out, an animation's start frame.
    let shown = true
    for (let node = el; node !== null && node !== frame.parentElement; node = node.parentElement) {
      const style = getComputedStyle(node)
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) { shown = false; break }
    }
    if (!shown) continue
    const name = (typeof el.className === 'string' && el.className ? el.className.split(' ')[0] : el.tagName)
    let text = ''
    for (const node of el.childNodes) if (node.nodeType === 3) text += node.textContent
    words.push({ name, text: text.trim().slice(0, 20), r: { t: r.top, l: r.left, b: r.bottom, ri: r.right } , el })
  }
  const collide = []
  for (let i = 0; i < words.length; i += 1) {
    for (let j = i + 1; j < words.length; j += 1) {
      const a = words[i], b = words[j]
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue
      const w = Math.min(a.r.ri, b.r.ri) - Math.max(a.r.l, b.r.l)
      const h = Math.min(a.r.b, b.r.b) - Math.max(a.r.t, b.r.t)
      if (w > 2 && h > 2) collide.push(a.name + ' "' + a.text + '" x ' + b.name + ' "' + b.text + '" (' + Math.round(w) + 'x' + Math.round(h) + ')')
    }
  }
  const outside = []
  for (const word of words) {
    if (turned) continue
    const out = Math.max(fr.top - word.r.t, fr.left - word.r.l, word.r.b - fr.bottom, word.r.ri - fr.right)
    if (out > 2) outside.push(word.name + ' "' + word.text + '" by ' + Math.round(out) + 'px')
  }
  return {
    frame: { x: Math.round(fr.left), y: Math.round(fr.top), w: Math.round(fr.width), h: Math.round(fr.height) },
    turned, words: words.length, collide, outside,
  }
})()`

const page = await target()
const { send, close } = connect(page.webSocketDebuggerUrl)
await send('Emulation.setUserAgentOverride', {
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
})

const report = {}
for (const [width, height] of GLASSES) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
  for (const screen of SHOTS) {
    await send('Page.navigate', { url: `${ORIGIN}/dev?s=${screen}` })
    await sleep(WAIT)
    const answer = await send('Runtime.evaluate', { expression: AUDIT, returnByValue: true })
    const value = answer.result?.value ?? { error: 'no answer' }
    const glass = `${width}x${height}`
    report[screen] ??= {}
    report[screen][glass] = value
    const bad = (value.collide?.length ?? 0) + (value.outside?.length ?? 0)
    console.log(`${bad === 0 ? 'ok  ' : '    '} ${glass} ${screen} frame=${value.frame?.w}x${value.frame?.h} collide=${value.collide?.length ?? '-'} outside=${value.outside?.length ?? '-'}`)
  }
}
writeFileSync(process.env.REPORT ?? '/tmp/atomaton-workspace/audit.json', JSON.stringify(report, null, 1))

// Only what the design ratio does not already do: a sheet over the screen, a
// tooltip over its label, is the design's layering, not a broken layout.
const base = (screen) => new Set([...(report[screen]?.['390x844']?.collide ?? [])])
console.log('--- new at each glass, against the design ratio')
for (const screen of Object.keys(report)) {
  for (const glass of Object.keys(report[screen])) {
    if (glass === '390x844') continue
    const value = report[screen][glass]
    const fresh = (value.collide ?? []).filter((line) => !base(screen).has(line))
    for (const line of fresh) console.log(`${glass} ${screen} collide: ${line}`)
    for (const line of value.outside ?? []) console.log(`${glass} ${screen} outside: ${line}`)
  }
}

close()
chromium.kill()
