const CDP = 9333
const url = process.argv[2]
const targets = await (await fetch(`http://127.0.0.1:${CDP}/json/list`)).json()
const page = targets.find((t) => t.type === 'page')
const ws = new WebSocket(page.webSocketDebuggerUrl)
let id = 0
const waiting = new Map()
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data)
  const r = waiting.get(m.id)
  if (r) { waiting.delete(m.id); r(m) }
})
await new Promise((r) => ws.addEventListener('open', r))
const send = (method, params = {}) => new Promise((r) => { const n = ++id; waiting.set(n, r); ws.send(JSON.stringify({ id: n, method, params })) })
const nav = await send('Page.navigate', { url })
console.log('navigate', JSON.stringify(nav))
await new Promise((r) => setTimeout(r, 3000))
const out = await send('Runtime.evaluate', { expression: `JSON.stringify({href: location.href, title: document.title, buttons: [...document.querySelectorAll('button')].map(b=>b.textContent), h1: document.body.innerText.slice(0,120)})`, returnByValue: true })
console.log(out.result?.result?.value ?? JSON.stringify(out))
ws.close()
