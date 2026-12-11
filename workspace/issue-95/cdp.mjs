// Drives the real dealer screen in headless Chromium and measures what a person
// would see and touch: where the board lies, and whether a tap at the drawn
// coordinates reaches the button drawn there.

const PORT = 9222
const URL = 'http://localhost:5199/harness.html'

const targets = await (await fetch(`http://localhost:${PORT}/json/list`)).json()
const page = targets.find((t) => t.type === 'page')
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((resolve, reject) => {
  ws.onopen = resolve
  ws.onerror = reject
})

let nextId = 0
const pending = new Map()
const waiters = []
ws.onmessage = (event) => {
  const message = JSON.parse(event.data)
  if (message.id !== undefined) {
    const settle = pending.get(message.id)
    pending.delete(message.id)
    settle?.(message)
    return
  }
  for (const waiter of [...waiters]) {
    if (waiter.method === message.method) {
      waiters.splice(waiters.indexOf(waiter), 1)
      waiter.resolve(message.params)
    }
  }
}

function send(method, params = {}) {
  const id = ++nextId
  ws.send(JSON.stringify({ id, method, params }))
  return new Promise((resolve) => pending.set(id, resolve))
}

function waitFor(method, timeout = 10000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`no ${method} in ${timeout}ms`)), timeout)
    waiters.push({
      method,
      resolve: (params) => {
        clearTimeout(timer)
        resolve(params)
      },
    })
  })
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function metrics(width, height) {
  await send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 2,
    mobile: true,
  })
  // A rotation is a resize: give the page's listener the frame it needs.
  await sleep(250)
}

async function evaluate(expression) {
  const answer = await send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  })
  if (answer.result?.exceptionDetails) {
    throw new Error(JSON.stringify(answer.result.exceptionDetails))
  }
  return answer.result.result.value
}

const MEASURE = `(() => {
  const board = document.querySelector('.screen.gesture')
  const pill = document.querySelector('.pill')
  const leave = [...document.querySelectorAll('button')].find((b) => b.textContent.includes('ルームを出る'))
  const rect = (el) => {
    if (!el) return null
    const r = el.getBoundingClientRect()
    return { x: +r.x.toFixed(1), y: +r.y.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) }
  }
  const hit = (el) => {
    if (!el) return null
    const r = el.getBoundingClientRect()
    const at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
    return at === el || el.contains(at)
  }
  return {
    viewport: { w: window.innerWidth, h: window.innerHeight },
    board: rect(board),
    boardTransform: board && getComputedStyle(board).transform,
    boardPosition: board && getComputedStyle(board).position,
    pill: rect(pill),
    pillHit: hit(pill),
    leave: rect(leave),
    leaveHit: hit(leave),
    inside: (() => {
      const r = board && board.getBoundingClientRect()
      return r ? r.x === 0 && r.y === 0 && Math.round(r.width) === window.innerWidth && Math.round(r.height) === window.innerHeight : false
    })(),
    deals: window.deals ?? 0,
    leaveAsking: !!document.body.textContent.includes('退室しますか？'),
  }
})()`

async function tap(x, y) {
  for (const type of ['mousePressed', 'mouseReleased']) {
    await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 })
  }
  await sleep(150)
}

await send('Page.enable')
await send('Runtime.enable')
await metrics(390, 844)
const loaded = waitFor('Page.loadEventFired')
await send('Page.navigate', { url: URL })
await loaded
await sleep(1200)

const results = {}

// 1. Portrait: the phone is upright and the board must lie sideways in it.
results.portrait = await evaluate(MEASURE)
let shot = await send('Page.captureScreenshot', { format: 'png' })
const fs = await import('node:fs')
fs.writeFileSync('/tmp/atomaton-workspace/dealer-portrait.png', Buffer.from(shot.result.data, 'base64'))

const pill = results.portrait.pill
await tap(pill.x + pill.w / 2, pill.y + pill.h / 2)
const leave = results.portrait.leave
await tap(leave.x + leave.w / 2, leave.y + leave.h / 2)
results.portraitAfterTaps = await evaluate(MEASURE)

// 2. Turned sideways: the board must be the screen again, with no turn on it.
await metrics(844, 390)
results.landscape = await evaluate(MEASURE)
shot = await send('Page.captureScreenshot', { format: 'png' })
fs.writeFileSync('/tmp/atomaton-workspace/dealer-landscape.png', Buffer.from(shot.result.data, 'base64'))

// 3. Back upright: the listener has to follow without a reload.
await metrics(390, 844)
results.backToPortrait = await evaluate(MEASURE)

console.log(JSON.stringify(results, null, 2))
ws.close()
