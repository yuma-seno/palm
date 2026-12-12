// Measures the safe-area change in a real browser: the gallery sets --safe-top
// to 59px (the phone the mock-ups are drawn on), so the same page can be read
// with the notch and without it.
const proc = await fetch('http://127.0.0.1:9222/json/list')
const pages = await proc.json()
const page = pages.find((t) => t.type === 'page')
if (!page) throw new Error('no page target')

const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((r) => ws.addEventListener('open', r, { once: true }))

let next = 1
const waiting = new Map()
ws.addEventListener('message', (e) => {
  const msg = JSON.parse(e.data)
  if (msg.id && waiting.has(msg.id)) {
    const { resolve, reject } = waiting.get(msg.id)
    waiting.delete(msg.id)
    msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result)
  }
})
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = next++
    waiting.set(id, { resolve, reject })
    ws.send(JSON.stringify({ id, method, params }))
  })

const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + JSON.stringify(r.exceptionDetails.exception?.description ?? ''))
  return r.result.value
}

const settle = (ms) => new Promise((r) => setTimeout(r, ms))

await send('Page.enable')
await send('Emulation.setDeviceMetricsOverride', {
  width: 390,
  height: 844,
  deviceScaleFactor: 2,
  mobile: true,
})

// What the browser reports for the box a screen is drawn in, the live edge, and
// the first line of the top row.
const read = (safeTop) => `(() => {
  const root = document.documentElement
  root.style.setProperty('--safe-top', ${JSON.stringify(safeTop)})
  const screen = document.querySelector('.screen')
  const box = screen.getBoundingClientRect()
  const edge = [...screen.children].find((el) => el.getBoundingClientRect().height === 2)
  const code = screen.querySelector('span[style*="0.06em"]')
  const mid = [...screen.querySelectorAll('div')].find((el) => el.getBoundingClientRect().top > box.top + 400)
  return {
    safeTop: getComputedStyle(root).getPropertyValue('--safe-top').trim(),
    screen: { top: +box.top.toFixed(1), height: +box.height.toFixed(1), bottom: +box.bottom.toFixed(1) },
    css: { height: getComputedStyle(screen).height, marginTop: getComputedStyle(screen).marginTop },
    edgeTop: edge ? +edge.getBoundingClientRect().top.toFixed(1) : null,
    codeTop: code ? +code.getBoundingClientRect().top.toFixed(1) : null,
    viewportH: window.innerHeight,
  }
})()`

const visit = async (url) => {
  await send('Page.navigate', { url })
  await settle(2500)
}

const out = {}

// 04 — seated and waiting: the room code is the first line of the top row.
await visit('http://localhost:5173/dev?s=04')
out['04 safe 59'] = await evaluate(read('59px'))
out['04 safe 0'] = await evaluate(read('0px'))

// The dealer's board is turned into an upright phone: the box is pinned to the
// glass, so it must keep the middle of the viewport.
await visit('http://localhost:5173/dev?s=dealer')
out.dealer = await evaluate(`(() => {
  document.documentElement.style.setProperty('--safe-top', '59px')
  const root = document.querySelector('.screen')
  const box = root.getBoundingClientRect()
  return {
    safeTop: getComputedStyle(document.documentElement).getPropertyValue('--safe-top').trim(),
    class: root.className,
    marginTop: getComputedStyle(root).marginTop,
    box: { top: +box.top.toFixed(1), left: +box.left.toFixed(1), width: +box.width.toFixed(1), height: +box.height.toFixed(1) },
    viewport: { w: window.innerWidth, h: window.innerHeight },
  }
})()`)

// 01 — the home screen, for a second shape of the top row.
await visit('http://localhost:5173/dev?s=01')
out['01 safe 59'] = await evaluate(read('59px'))
out['01 safe 0'] = await evaluate(read('0px'))

console.log(JSON.stringify(out, null, 2))
ws.close()
