const [url, out] = process.argv.slice(2)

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

await send('Emulation.setDeviceMetricsOverride', {
  width: 390,
  height: 844,
  deviceScaleFactor: 2,
  mobile: true,
})
await send('Runtime.enable')
await send('Page.enable')
await send('Page.navigate', { url: 'http://127.0.0.1:5199/?s=01' })
await new Promise((r) => setTimeout(r, 2500))

const click = await send('Runtime.evaluate', {
  expression: `(() => {
    const b = [...document.querySelectorAll('button')].find((b) => b.textContent.includes('卓を開く'))
    if (!b) return 'no card'
    b.click()
    return 'clicked'
  })()`,
  returnByValue: true,
})
console.log('click:', click.result.result.value)
await new Promise((r) => setTimeout(r, 800))

const geo = await send('Runtime.evaluate', {
  expression: `(() => {
    const rect = (el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } }
    const dialog = document.querySelector('[role="dialog"]')
    const buttons = dialog ? [...dialog.querySelectorAll('button')] : []
    const lines = dialog ? [...dialog.querySelectorAll('div')] : []
    return JSON.stringify({
      dialog: dialog && rect(dialog),
      buttons: buttons.map((b) => ({ text: b.textContent.trim().slice(0, 40), ...rect(b), described: b.getAttribute('aria-describedby') })),
      lines: lines.map((d) => ({ text: d.textContent.trim().slice(0, 40), ...rect(d) })),
      viewport: { w: innerWidth, h: innerHeight },
    })
  })()`,
  returnByValue: true,
})
console.log(geo.result.result.value)

const shot = await send('Page.captureScreenshot', { format: 'png' })
await import('node:fs').then((fs) => fs.writeFileSync(out, Buffer.from(shot.result.data, 'base64')))
console.log('saved', out)
ws.close()
