// Scratch: screenshot the Home screen in a given install state.
// Usage: node shot.mjs <android|ios|ios-sheet|plain|installed> <out.png>
import fs from 'node:fs'

const mode = process.argv[2]
const out = process.argv[3]

const version = await (await fetch('http://127.0.0.1:9222/json/version')).json()
const ws = new WebSocket(version.webSocketDebuggerUrl)
let nextId = 0
const pending = new Map()
ws.onmessage = (event) => {
  const message = JSON.parse(event.data)
  if (message.id && pending.has(message.id)) {
    pending.get(message.id)(message)
    pending.delete(message.id)
  }
}
await new Promise((resolve) => (ws.onopen = resolve))

function send(method, params = {}, sessionId) {
  const id = ++nextId
  ws.send(JSON.stringify({ id, method, params, sessionId }))
  return new Promise((resolve) => pending.set(id, resolve))
}

const created = await send('Target.createTarget', { url: 'about:blank' })
const attached = await send('Target.attachToTarget', { targetId: created.result.targetId, flatten: true })
const session = attached.result.sessionId
const call = (method, params) => send(method, params, session)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

await call('Page.enable')
await call('Runtime.enable')

const room = mode === 'plain' ? '' : `localStorage.setItem('palm.install.room','1')`
await call('Page.addScriptToEvaluateOnNewDocument', {
  source: `try { ${room} } catch (e) {}`,
})

if (mode === 'ios' || mode === 'ios-sheet') {
  await call('Emulation.setUserAgentOverride', {
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
    platform: 'iPhone',
    acceptLanguage: 'ja',
  })
}
await call('Emulation.setDeviceMetricsOverride', {
  width: 390,
  height: 844,
  deviceScaleFactor: 2,
  mobile: true,
})

await call('Page.navigate', { url: 'http://localhost:5173/' })
await sleep(2200)

if (mode === 'android') {
  await call('Runtime.evaluate', {
    expression: `(() => {
      const event = new Event('beforeinstallprompt')
      event.prompt = () => Promise.resolve()
      event.userChoice = Promise.resolve({ outcome: 'dismissed' })
      window.dispatchEvent(event)
      return true
    })()`,
  })
  await sleep(400)
}

if (mode === 'ios-sheet') {
  await call('Runtime.evaluate', {
    expression: `[...document.querySelectorAll('button')].find((b) => b.textContent.includes('ホーム画面に追加'))?.click()`,
  })
  await sleep(500)
}

const shot = await call('Page.captureScreenshot', { format: 'png' })
if (!shot.result) {
  console.log(JSON.stringify(shot))
  process.exit(1)
}
fs.writeFileSync(out, Buffer.from(shot.result.data, 'base64'))
console.log('wrote', out)
ws.close()
