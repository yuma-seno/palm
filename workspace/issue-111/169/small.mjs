const list = await (await fetch('http://127.0.0.1:9222/json/list')).json()
const page = list.find((t) => t.type === 'page')
const ws = new WebSocket(page.webSocketDebuggerUrl)
let id = 0
const pending = new Map()
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) } }
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })) })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
await new Promise((r) => (ws.onopen = r))
for (const [w, h] of [[375, 667], [360, 640], [430, 932]]) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true })
  await send('Page.navigate', { url: 'http://127.0.0.1:5199/?s=01' })
  await sleep(1800)
  await send('Runtime.evaluate', { expression: `[...document.querySelectorAll('button')].find((b) => b.textContent.includes('卓を開く')).click()` })
  await sleep(700)
  const g = await send('Runtime.evaluate', { expression: `(() => {
    const r = (el) => { const b = el.getBoundingClientRect(); return [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)] }
    const d = document.querySelector('[role="dialog"]')
    const bs = [...d.querySelectorAll('button')]
    const cap = document.getElementById(bs[0].getAttribute('aria-describedby'))
    return JSON.stringify({ dialogTop: r(d)[1], dialogH: r(d)[3], row: r(bs[0]), caption: r(cap), primary: r(bs[1]), later: r(bs[2]), vh: innerHeight })
  })()`, returnByValue: true })
  console.log(w + 'x' + h, g.result.result.value)
}
ws.close()
