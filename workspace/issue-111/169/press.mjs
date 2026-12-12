const list = await (await fetch('http://127.0.0.1:9222/json/list')).json()
const page = list.find((t) => t.type === 'page')
const ws = new WebSocket(page.webSocketDebuggerUrl)
let id = 0
const pending = new Map()
ws.onmessage = (e) => {
  const msg = JSON.parse(e.data)
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg)
    pending.delete(msg.id)
  }
}
const send = (method, params = {}) =>
  new Promise((res) => {
    const i = ++id
    pending.set(i, res)
    ws.send(JSON.stringify({ id: i, method, params }))
  })
await new Promise((r) => (ws.onopen = r))

await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
await send('Runtime.enable')
await send('Page.navigate', { url: 'http://127.0.0.1:5199/?s=01' })
await new Promise((r) => setTimeout(r, 2500))

const result = await send('Runtime.evaluate', {
  expression: `(() => {
    const card = [...document.querySelectorAll('button')].find((b) => b.textContent.includes('卓を開く'))
    if (!card) return 'no card'
    card.click()
    return 'sheet opened'
  })()`,
  returnByValue: true,
})
console.log('card:', result.result.result.value)
await new Promise((r) => setTimeout(r, 600))

const press = await send('Runtime.evaluate', {
  expression: `(() => {
    const calls = []
    window.open = (...args) => { calls.push(args); return null }
    const dialog = document.querySelector('[role="dialog"]')
    const row = [...dialog.querySelectorAll('button')].find((b) => b.textContent.includes('パスキーとは'))
    if (!row) return JSON.stringify({ pressed: false })
    row.click()
    return JSON.stringify({
      pressed: true,
      calls,
      sheetStillOpen: document.querySelector('[role="dialog"]') !== null,
      caption: document.getElementById(row.getAttribute('aria-describedby'))?.textContent ?? null,
    })
  })()`,
  returnByValue: true,
})
console.log(press.result.result.value)
ws.close()
