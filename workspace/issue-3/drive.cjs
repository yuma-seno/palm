// Scratch: drive the dev server through CDP to screenshot the real app's routes.
const fs = require('node:fs')

const OUT = '/tmp/atomaton-workspace/shots'
const ORIGIN = 'http://localhost:5173'

async function browserWs() {
  const res = await fetch('http://localhost:9222/json/version')
  return (await res.json()).webSocketDebuggerUrl
}

async function targetWs() {
  const res = await fetch('http://localhost:9222/json/new?about:blank', { method: 'PUT' })
  const json = await res.json()
  return json.webSocketDebuggerUrl
}

function cdp(url) {
  const ws = new WebSocket(url)
  let id = 0
  const pending = new Map()
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data)
    const slot = pending.get(msg.id)
    if (slot) {
      pending.delete(msg.id)
      msg.error ? slot.reject(new Error(JSON.stringify(msg.error))) : slot.resolve(msg.result)
    }
  }
  const ready = new Promise((resolve) => (ws.onopen = resolve))
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const n = ++id
      pending.set(n, { resolve, reject })
      ws.send(JSON.stringify({ id: n, method, params }))
    })
  return { ready, send, close: () => ws.close() }
}

async function shot(page, name) {
  const { data } = await page.send('Page.captureScreenshot', { format: 'png' })
  fs.writeFileSync(`${OUT}/app-${name}.png`, Buffer.from(data, 'base64'))
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function main() {
  await browserWs()
  const page = cdp(await targetWs())
  await page.ready
  await page.send('Page.enable')
  await page.send('Runtime.enable')
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  })

  const evaluate = (expression) =>
    page.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })

  const visit = async (pathname) => {
    await page.send('Page.navigate', { url: `${ORIGIN}${pathname}` })
    await sleep(1500)
  }

  // A: nothing in localStorage, `/` — the guest top.
  await visit('/')
  await evaluate(`localStorage.clear()`)
  await visit('/')
  console.log('A / url', (await evaluate('location.pathname')).result.value)
  console.log('A / text', JSON.stringify((await evaluate('document.body.innerText')).result.value))
  await shot(page, 'a-guest-home')

  // B: an account, `/` and `/me` — the signed-in top.
  await evaluate(
    `localStorage.setItem('palm.session', JSON.stringify({token:'t', user:{id:'u', displayName:'P'}}))`,
  )
  await visit('/')
  console.log('B / text', JSON.stringify((await evaluate('document.body.innerText')).result.value))
  await shot(page, 'b-signed-in-on-root')
  await visit('/me')
  console.log('B /me text', JSON.stringify((await evaluate('document.body.innerText')).result.value))
  await shot(page, 'b-signed-in-on-me')

  // C: a hand was played, no account — the invitation.
  await evaluate(`localStorage.removeItem('palm.session'); localStorage.setItem('palm.afterGame','1')`)
  await visit('/')
  console.log('C / text', JSON.stringify((await evaluate('document.body.innerText')).result.value))
  await shot(page, 'c-after-game')

  // D: あとで clears the mark and shows the ordinary guest top.
  await evaluate(
    `[...document.querySelectorAll('button')].find(b => b.innerText.trim() === 'あとで').click()`,
  )
  await sleep(500)
  console.log('D / text', JSON.stringify((await evaluate('document.body.innerText')).result.value))
  console.log('D mark', (await evaluate(`localStorage.getItem('palm.afterGame')`)).result.value)
  await shot(page, 'd-later')

  // E: ルームを作る on the guest top names the passkey.
  await evaluate(
    `[...document.querySelectorAll('button')].find(b => b.innerText.trim() === 'ルームを作る').click()`,
  )
  await sleep(400)
  console.log('E / text', JSON.stringify((await evaluate('document.body.innerText')).result.value))
  await shot(page, 'e-needs-account')

  page.close()
}

main().catch((error) => {
  console.error('FAILED', error)
  process.exit(1)
})
