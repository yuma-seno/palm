// Print the accessibility nodes of a gallery screen that carry a name or a seat.
// usage: node ax.mjs <key>
const [, , key] = process.argv
const targets = await (await fetch('http://127.0.0.1:9222/json/list')).json()
const page = targets.find((t) => t.type === 'page')
const ws = new WebSocket(page.webSocketDebuggerUrl)
let id = 0
const pending = new Map()
const send = (method, params = {}) =>
  new Promise((resolve) => {
    const n = ++id
    pending.set(n, resolve)
    ws.send(JSON.stringify({ id: n, method, params }))
  })
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data)
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m)
    pending.delete(m.id)
  }
})
await new Promise((r) => ws.addEventListener('open', r))
await send('Page.enable')
await send('Accessibility.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
await send('Page.navigate', { url: `http://localhost:5173/dev/?s=${key}` })
await new Promise((r) => setTimeout(r, 1200))
const tree = await send('Accessibility.getFullAXTree')
const nodes = tree.result.nodes.filter((n) => n.role?.value === 'group' || /人が着席/.test(n.name?.value ?? '') || n.role?.value === 'button')
for (const n of nodes.slice(0, 16)) {
  console.log(JSON.stringify({ role: n.role?.value, name: n.name?.value, disabled: n.properties?.find((p) => p.name === 'disabled')?.value?.value }))
}
ws.close()
