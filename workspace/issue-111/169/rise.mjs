const list = await (await fetch('http://127.0.0.1:9222/json/list')).json()
const page = list.find((t) => t.type === 'page')
const ws = new WebSocket(page.webSocketDebuggerUrl)
let id = 0
const pending = new Map()
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) } }
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })) })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result.result.value
await new Promise((r) => (ws.onopen = r))
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
await send('Page.navigate', { url: 'http://127.0.0.1:5199/?s=01' })
await sleep(2000)
console.log('samples:', await evaluate(`(async () => {
  [...document.querySelectorAll('button')].find((b) => b.textContent.includes('卓を開く')).click()
  const out = []
  for (const t of [0, 60, 120, 200, 400]) {
    await new Promise((r) => setTimeout(r, t === 0 ? 0 : 60))
    const d = document.querySelector('[role="dialog"]')
    out.push([t, d ? Math.round(d.getBoundingClientRect().y) : 'none'])
  }
  await new Promise((r) => setTimeout(r, 300))
  const d = document.querySelector('[role="dialog"]')
  out.push(['end', Math.round(d.getBoundingClientRect().y)])
  return JSON.stringify(out)
})()`))
ws.close()
