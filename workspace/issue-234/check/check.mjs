// A pointer-level check of the sheet gestures, driven over CDP.
const PORT = 9222
const BASE = 'http://localhost:5199'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
const page = targets.find((t) => t.type === 'page')
if (!page) throw new Error('no page target')

const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((res, rej) => {
  ws.addEventListener('open', res, { once: true })
  ws.addEventListener('error', rej, { once: true })
})

let seq = 0
const pending = new Map()
ws.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data)
  const waiter = pending.get(msg.id)
  if (!waiter) return
  pending.delete(msg.id)
  msg.error ? waiter.reject(new Error(JSON.stringify(msg.error))) : waiter.resolve(msg.result)
})
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++seq
    pending.set(id, { resolve, reject })
    ws.send(JSON.stringify({ id, method, params }))
  })

const evaluate = async (expression) => {
  const { result, exceptionDetails } = await send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  })
  if (exceptionDetails) throw new Error(JSON.stringify(exceptionDetails).slice(0, 400))
  return result.value
}

const until = async (expression, ms = 10000) => {
  const end = Date.now() + ms
  while (Date.now() < end) {
    try {
      if (await evaluate(expression)) return true
    } catch {}
    await sleep(100)
  }
  return false
}

const open = async (path, { reducedMotion = false } = {}) => {
  await send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: reducedMotion ? 'reduce' : 'no-preference' }],
  })
  await send('Page.navigate', { url: BASE + path })
  await until('document.querySelector("#root") && document.querySelector("#root").children.length > 0')
  await sleep(500)
}

/** The strip a swipe starts from: the gesture surface whose parent is the sheet. */
const strip = () =>
  evaluate(`(() => {
    const el = [...document.querySelectorAll('.gesture')].find((e) => e.style.top === '0px' && e.style.left === '0px' && e.style.right === '0px')
    if (!el) return null
    const r = el.getBoundingClientRect()
    const sheet = el.parentElement.getBoundingClientRect()
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, width: r.width, sheetTop: sheet.y }
  })()`)

/** Where the sheet the strip belongs to is drawn now. */
/** Where the sheet the strip belongs to is drawn now, and how big it is. */
const sheetTop = () =>
  evaluate(`(() => {
    const el = [...document.querySelectorAll('.gesture')].find((e) => e.style.top === '0px' && e.style.left === '0px' && e.style.right === '0px')
    return el ? Math.round(el.parentElement.getBoundingClientRect().y) : null
  })()`)

const sheetRect = () =>
  evaluate(`(() => {
    const el = [...document.querySelectorAll('.gesture')].find((e) => e.style.top === '0px' && e.style.left === '0px' && e.style.right === '0px')
    const r = el.parentElement.getBoundingClientRect()
    return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) }
  })()`)

const has = (selector) => evaluate(`document.querySelectorAll(${JSON.stringify(selector)}).length`)

const press = (x, y) =>
  send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1, buttons: 1 })
const move = (x, y) => send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'left', buttons: 1 })
const release = (x, y) =>
  send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1, buttons: 0 })

const drag = async (x, y, dy, { steps = 16, hold = 200, onMove } = {}) => {
  await press(x, y)
  for (let i = 1; i <= steps; i++) {
    await sleep(12)
    await move(x, y + (dy * i) / steps)
    if (i === Math.round(steps / 2) && onMove) await onMove()
  }
  await sleep(hold)
  await release(x, y + dy)
}

const tap = async (x, y) => {
  await press(x, y)
  await sleep(60)
  await release(x, y)
}

const results = []
const check = (name, ok, detail) => {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === undefined ? '' : `  ${JSON.stringify(detail)}`}`)
}

await send('Page.enable')
await send('Runtime.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })

const closed = async () => (await has('button[aria-label="閉じる"]')) === 0
const open_ = async () => (await has('button[aria-label="閉じる"]')) === 1

// ---- the raise sheet -------------------------------------------------------
// 1. the sheet follows the finger, and a swipe past the threshold closes it
await open('/dev?s=08')
check('08 raise sheet is open', await open_())
let at = await strip()
check('08 has a strip across the top of the sheet', at !== null && at.width > 200, at)
let moved = null
await drag(at.x, at.y, 200, { onMove: async () => (moved = await sheetTop()) })
await sleep(400)
check('08 the sheet follows the finger down', moved !== null && moved - at.sheetTop > 60, { from: at.sheetTop, to: moved })
check('08 a swipe of 200 closes it', await closed())

// 1b. the drawn bar itself, and the strip to either side of it: the whole top
// of the sheet is the same target, since the bar answers no press of its own
await open('/dev?s=08')
at = await strip()
await drag(195, at.sheetTop + 16, 200)
await sleep(400)
check('08 a swipe from the drawn bar closes it', await closed())
await open('/dev?s=08')
at = await strip()
await drag(60, at.sheetTop + 6, 200)
await sleep(400)
check('08 a swipe from the left of the strip closes it', await closed())
await open('/dev?s=08')
at = await strip()
await drag(330, at.sheetTop + 28, 200)
await sleep(400)
check('08 a swipe from the right of the strip closes it', await closed())

// 2. a swipe under the threshold puts it back
await open('/dev?s=08')
at = await strip()
await drag(at.x, at.y, 40)
await sleep(900)
check('08 a swipe of 40 leaves it up', await open_())
const back = await sheetTop()
check('08 and it has gone back to where it was drawn', Math.abs(back - at.sheetTop) <= 1, {
  before: at.sheetTop,
  after: back,
})

// 3. the felt above it
await open('/dev?s=08')
await tap(195, 140)
await sleep(400)
check('08 a press on the felt closes it', await closed())

// 4. the track still takes its own drag, and the sheet stays put through it
await open('/dev?s=08')
const before = await evaluate(`(() => [...document.querySelectorAll('div')].filter((d) => d.textContent.startsWith('基準 ') && d.querySelectorAll('div').length === 0).pop().textContent)()`)
// The track is the row 226 down from the top of the sheet, 44 high.
at = await strip()
const track = { x: 195, y: at.sheetTop + 226 + 22 }
await press(track.x, track.y)
for (let i = 1; i <= 10; i++) {
  await sleep(12)
  await move(track.x + (i * 160) / 10, track.y)
}
await release(track.x + 160, track.y)
await sleep(200)
const after = await evaluate(`(() => [...document.querySelectorAll('div')].filter((d) => d.textContent.startsWith('基準 ') && d.querySelectorAll('div').length === 0).pop().textContent)()`)
check('08 the track still sets the amount', before !== after, { before, after })
check('08 and the sheet is still up after its drag', await open_())

// 5. a platform that asked for less movement
await open('/dev?s=08', { reducedMotion: true })
at = await strip()
await drag(at.x, at.y, 240)
await sleep(400)
check('08 reduced motion: a swipe leaves it up', await open_())
await tap(195, 140)
await sleep(400)
check('08 reduced motion: the felt still closes it', await closed())

// ---- the room-code sheet ---------------------------------------------------
await open('/dev?s=04q')
check('04q room code sheet is open', await open_())
const copy = await evaluate(`(() => {
  const el = [...document.querySelectorAll('button')].find((e) => e.textContent.includes('リンクをコピー'))
  const r = el.getBoundingClientRect()
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
})()`)
await tap(copy.x, copy.y)
await sleep(500)
check('04q the copy button still answers', await evaluate(`!document.body.textContent.includes('リンクをコピー')`), await evaluate(`document.body.textContent.match(/コピー[^。]{0,12}/)?.[0]`))
at = await strip()
await drag(at.x, at.y, 200)
await sleep(400)
check('04q a swipe of 200 closes it', await closed())

// ---- the statistics sheet --------------------------------------------------
await open('/dev?s=12i')
check('12i info sheet is open', await open_())
at = await strip()
check('12i has a strip across the top of the sheet', at !== null, at)
await drag(at.x, at.y, 200)
await sleep(400)
check('12i a swipe of 200 closes it', await closed())

// ---- the passkey sheet, opened by its own button ---------------------------
await open('/dev?s=01')
const passkey = await evaluate(`(() => {
  const el = [...document.querySelectorAll('button')].find((e) => e.textContent.includes('卓を開く'))
  const r = el.getBoundingClientRect()
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
})()`)
await tap(passkey.x, passkey.y)
await sleep(600)
check('01 the passkey sheet opens on its button', await evaluate(`document.body.textContent.includes('パスキーで続ける')`))
at = await strip()
check('01 has a strip across the top of the sheet', at !== null && at.width > 200, at)
await drag(at.x, at.y, 200)
await sleep(400)
check('01 a swipe of 200 closes it', await evaluate(`!document.body.textContent.includes('パスキーで続ける')`))

// ---- where the threshold falls --------------------------------------------
await open('/dev?s=08')
at = await strip()
await drag(at.x, at.y, 70)
await sleep(900)
check('08 a swipe of 70 leaves it up', await open_())
await open('/dev?s=08')
at = await strip()
await drag(at.x, at.y, 90)
await sleep(600)
check('08 a swipe of 90 closes it', await closed())

// ---- a turned frame: the design drawn sideways on a landscape glass ---------
// motion reads the pointer in the glass's own x and y, so a swipe would take the
// sheet across itself rather than down it. In a turned frame the swipe is off:
// the buttons and the backdrop are what closes the sheet there.
await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: true })
await open('/dev?s=08')
check('08 landscape raise sheet is open', await open_())
const turnedBefore = await sheetRect()
at = await strip()
await drag(at.x, at.y, 200)
await sleep(500)
const turnedAfter = await sheetRect()
check('08 landscape: a swipe neither closes it nor moves it', (await open_()) && JSON.stringify(turnedBefore) === JSON.stringify(turnedAfter), { before: turnedBefore, after: turnedAfter })
// A point of the backdrop that the sheet is not lying on: on a turned frame the
// sheet covers part of the dim, so ask the browser what is under each candidate.
const dim = await evaluate(`(() => {
  const r = document.querySelector('[aria-label="閉じる"]').getBoundingClientRect()
  const candidates = [
    [r.x + 10, r.y + 10],
    [r.x + r.width - 10, r.y + 10],
    [r.x + 10, r.y + r.height - 10],
    [r.x + r.width - 10, r.y + r.height - 10],
    [r.x + r.width / 2, r.y + r.height / 2],
  ]
  const at = candidates.find(([x, y]) => document.elementFromPoint(x, y)?.getAttribute('aria-label') === '閉じる')
  return at ? { x: Math.round(at[0]), y: Math.round(at[1]) } : null
})()`)
check('08 landscape: the dim has a free point to press', dim !== null, dim)
await tap(dim.x, dim.y)
await sleep(400)
check('08 landscape: the backdrop still closes it', await closed())
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })

const failed = results.filter((r) => !r.ok)
console.log(`\n${results.length - failed.length}/${results.length} checks passed`)
ws.close()
process.exit(failed.length === 0 ? 0 : 1)
