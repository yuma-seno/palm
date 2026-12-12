// Does a glass-down swipe move the sheet in a turned frame, with and without the
// hook's guard? Run against the dev gallery at 844x390.
const PORT = 9222, BASE = 'http://localhost:5199'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
const page = targets.find((t) => t.type === 'page')
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((res) => ws.addEventListener('open', res, { once: true }))
let seq = 0
const pending = new Map()
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data); const w = pending.get(m.id); if (!w) return
  pending.delete(m.id); m.error ? w.reject(new Error(JSON.stringify(m.error))) : w.resolve(m.result)
})
const send = (method, params = {}) => new Promise((resolve, reject) => { const id = ++seq; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })) })
const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result.value
await send('Page.enable'); await send('Runtime.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: true })
await send('Page.navigate', { url: BASE + '/dev?s=08' })
await sleep(3000)
const sheetRect = () => evaluate(`(() => {
  const el = [...document.querySelectorAll('.gesture')].find((e) => e.style.top === '0px' && e.style.left === '0px' && e.style.right === '0px')
  const r = el.parentElement.getBoundingClientRect()
  return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) }
})()`)
const strip = () => evaluate(`(() => {
  const el = [...document.querySelectorAll('.gesture')].find((e) => e.style.top === '0px' && e.style.left === '0px' && e.style.right === '0px')
  const r = el.getBoundingClientRect()
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
})()`)
const drag = async (x, y, dy) => {
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1, buttons: 1 })
  for (let i = 1; i <= 16; i++) { await sleep(12); await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y: y + (dy * i) / 16, button: 'left', buttons: 1 }) }
  await sleep(200)
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y: y + dy, button: 'left', clickCount: 1, buttons: 0 })
}
const openBefore = await evaluate(`document.querySelectorAll('[aria-label="閉じる"]').length`)
const before = await sheetRect()
const at = await strip()
const turned = await evaluate(`(() => {
  const stage = document.querySelector('[class]')
  const boxes = [...document.querySelectorAll('div')].filter((d) => getComputedStyle(d).transform.includes('matrix'))
  return boxes.slice(0, 3).map((d) => getComputedStyle(d).transform)
})()`)
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: at.x, y: at.y, button: 'left', clickCount: 1, buttons: 1 })
const mids = []
for (let i = 1; i <= 16; i++) {
  await sleep(12)
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x, y: at.y + i * 12.5, button: 'left', buttons: 1 })
  if (i === 8 || i === 16) mids.push(await sheetRect())
}
await sleep(200)
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: at.x, y: at.y + 200, button: 'left', clickCount: 1, buttons: 0 })
await sleep(500)
console.log(JSON.stringify({ openBefore, before, at: { x: Math.round(at.x), y: Math.round(at.y) }, mids, transforms: turned, stillOpen: await evaluate(`document.querySelectorAll('[aria-label="閉じる"]').length`) }, null, 1))
ws.close()
