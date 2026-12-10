import fs from 'node:fs'
const version = await (await fetch('http://127.0.0.1:9222/json/version')).json()
const ws = new WebSocket(version.webSocketDebuggerUrl)
let nextId = 0
const pending = new Map()
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) } }
await new Promise((r) => (ws.onopen = r))
const send = (method, params = {}, sessionId) => { const id = ++nextId; ws.send(JSON.stringify({ id, method, params, sessionId })); return new Promise((r) => pending.set(id, r)) }
const { result: { targetId } } = await send('Target.createTarget', { url: 'about:blank' })
const { result: { sessionId } } = await send('Target.attachToTarget', { targetId, flatten: true })
const call = (m, p) => send(m, p, sessionId)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
await call('Page.enable'); await call('Runtime.enable')
await call('Page.addScriptToEvaluateOnNewDocument', { source: `
  try { localStorage.setItem('palm.install.room','1') } catch (e) {}
  Object.defineProperty(navigator, 'share', { value: () => Promise.resolve(), configurable: true })
` })
await call('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', platform: 'iPhone' })
await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
await call('Page.navigate', { url: 'http://localhost:5173/' })
await sleep(2500)
const evaluate = async (expression) => {
  const out = await call('Runtime.evaluate', { expression, returnByValue: true })
  return out.result?.result?.value ?? out.result?.exceptionDetails
}
await evaluate(`[...document.querySelectorAll('button')].find((b) => b.textContent.includes('ホーム画面に追加'))?.click()`)
await sleep(600)
console.log('buttons', await evaluate(`[...document.querySelectorAll('[role=dialog] button')].map((b) => b.textContent)`))
console.log('box', await evaluate(`(() => {
  const d = document.querySelector('[role=dialog]')
  const r = d.getBoundingClientRect()
  const share = [...d.querySelectorAll('button')].find((b) => b.textContent.includes('共有を開く'))
  const s = share.getBoundingClientRect()
  const svg = d.querySelector('svg').getBoundingClientRect()
  return { dialog: { y: r.y, h: r.height }, share: { y: s.y, w: s.width, h: s.height }, svg: { y: svg.y, w: svg.width, h: svg.height } }
})()`))
const shot = await call('Page.captureScreenshot', { format: 'png' })
fs.writeFileSync('/tmp/atomaton-workspace/ios-sheet2.png', Buffer.from(shot.result.data, 'base64'))
ws.close()
