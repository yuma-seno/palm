const PORT = 9222, BASE = 'http://localhost:5199'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
const page = targets.find((t) => t.type === 'page')
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((res) => ws.addEventListener('open', res, { once: true }))
let seq = 0
const pending = new Map()
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data)
  const w = pending.get(m.id); if (!w) return
  pending.delete(m.id); m.error ? w.reject(new Error(JSON.stringify(m.error))) : w.resolve(m.result)
})
const send = (method, params = {}) => new Promise((resolve, reject) => { const id = ++seq; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })) })
const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result.value

await send('Page.enable'); await send('Runtime.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
await send('Page.navigate', { url: BASE + '/dev?s=08' })
await sleep(2500)

console.log('at 692:', await evaluate(`(() => { const e = document.elementFromPoint(195, 692); return e ? { tag: e.tagName, rect: e.getBoundingClientRect().toJSON(), text: e.textContent.slice(0, 40) } : 'none' })()`))
console.log('stack:', await evaluate(`(() => { return document.elementsFromPoint(195, 692).map(e => e.tagName + ':' + Math.round(e.getBoundingClientRect().height) + ':' + (e.textContent||'').slice(0,20)) })()`))
console.log('sheet rect:', await evaluate(`(() => { const e = [...document.querySelectorAll('.gesture')].find(x => x.getBoundingClientRect().height > 100); return e.getBoundingClientRect().toJSON() })()`))
console.log('ratio before:', await evaluate(`document.body.textContent.match(/ポット比 ([0-9.]+)/)[1]`))

// press on the track and move right, printing events
await evaluate(`window.__log = []; const bar = [...document.querySelectorAll('div')].find(d => { const r = d.getBoundingClientRect(); return Math.round(r.height) === 44 && Math.round(r.x) === 24 && Math.round(r.width) === 342 }); window.__bar = bar; if (bar) bar.addEventListener('pointerdown', () => window.__log.push('pd'), true); if (bar) bar.addEventListener('pointermove', () => window.__log.push('pm'), true); bar ? 'found' : 'missing'`).then(v => console.log('bar:', v))

await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 195, y: 692, button: 'left', clickCount: 1, buttons: 1 })
for (let i = 1; i <= 10; i++) {
  await sleep(20)
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 195 + i * 16, y: 692, button: 'left', buttons: 1 })
}
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 355, y: 692, button: 'left', clickCount: 1, buttons: 0 })
await sleep(300)
console.log('log:', await evaluate(`window.__log`))
console.log('ratio after:', await evaluate(`document.body.textContent.match(/ポット比 ([0-9.]+)/)[1]`))
ws.close()
