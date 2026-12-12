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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
await new Promise((r) => (ws.onopen = r))

await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
await send('Runtime.enable')
await send('Page.navigate', { url: 'http://127.0.0.1:5199/?s=01' })
await sleep(2000)

// The sandbox has no Japanese font installed; the design was drawn in Noto Sans
// JP, so the page is given it for the screenshot only.
await send('Runtime.evaluate', {
  expression: `(() => {
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = 'https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;600&display=swap'
    document.head.appendChild(link)
    return 'link added'
  })()`,
  returnByValue: true,
})
await sleep(4000)

await send('Runtime.evaluate', {
  expression: `(() => {
    const card = [...document.querySelectorAll('button')].find((b) => b.textContent.includes('卓を開く'))
    card.click()
    return 'opened'
  })()`,
  returnByValue: true,
})
await sleep(1200)

const shot = await send('Page.captureScreenshot', { format: 'png' })
const fs = await import('node:fs')
fs.writeFileSync('/tmp/atomaton-workspace/169/sheet-font.png', Buffer.from(shot.result.data, 'base64'))
console.log('saved')
ws.close()
