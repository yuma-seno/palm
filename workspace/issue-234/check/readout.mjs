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
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
await send('Page.navigate', { url: BASE + '/dev?s=08' })
await sleep(2500)
const readout = () => evaluate(`document.body.textContent.match(/基準 [\\d,]+・[^ ]*比 [\\d.]+/)[0]`)
console.log('before:', await readout())
const sheetTop = await evaluate(`[...document.querySelectorAll('.gesture')].find(e => Math.round(e.getBoundingClientRect().height) === 32).parentElement.getBoundingClientRect().y`)
const y = sheetTop + 248
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 195, y, button: 'left', clickCount: 1, buttons: 1 })
for (let i = 1; i <= 10; i++) { await sleep(16); await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 195 + i * 16, y, button: 'left', buttons: 1 }) }
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 195 + 160, y, button: 'left', clickCount: 1, buttons: 0 })
await sleep(300)
console.log('after: ', await readout())
ws.close()
