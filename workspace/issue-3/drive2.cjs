// Scratch: drive the merged dev server through CDP and print what each route renders.
const ORIGIN = 'http://localhost:5173'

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

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function main() {
  const created = await fetch('http://127.0.0.1:9224/json/new?about:blank', { method: 'PUT' })
  const page = cdp((await created.json()).webSocketDebuggerUrl)
  await page.ready
  await page.send('Page.enable')
  await page.send('Runtime.enable')
  await page.send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  })

  const evaluate = async (expression) =>
    (await page.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }))
      .result.value

  const visit = async (pathname) => {
    await page.send('Page.navigate', { url: `${ORIGIN}${pathname}` })
    await sleep(1500)
  }

  const text = () => evaluate('document.body.innerText')
  const click = async (label) => {
    await evaluate(
      `[...document.querySelectorAll('button')].find(b => b.innerText.trim() === ${JSON.stringify(label)}).click()`,
    )
    await sleep(600)
  }

  await visit('/')
  await evaluate('localStorage.clear()')
  await visit('/')
  console.log('A  /            ', JSON.stringify(await text()))

  await click('ルームに参加する')
  console.log('F  path         ', await evaluate('location.pathname'))
  console.log('F  scan         ', JSON.stringify(await text()))

  await visit('/new')
  console.log('G  /new         ', JSON.stringify(await text()))

  await evaluate(
    `localStorage.setItem('palm.session', JSON.stringify({token:'t', user:{id:'u', displayName:'P'}}))`,
  )
  await visit('/')
  console.log('B  / (session)  ', JSON.stringify(await text()))
  await visit('/me')
  console.log('B  /me (sess)   ', JSON.stringify(await text()))

  await evaluate(`localStorage.removeItem('palm.session'); localStorage.setItem('palm.afterGame','1')`)
  await visit('/')
  console.log('C  / (after)    ', JSON.stringify(await text()))

  await click('あとで')
  console.log('D  / (later)    ', JSON.stringify(await text()))
  console.log('D  mark         ', JSON.stringify(await evaluate(`localStorage.getItem('palm.afterGame')`)))

  await click('ルームを作る')
  console.log('E  / (create)   ', JSON.stringify(await text()))

  page.close()
}

main().catch((error) => {
  console.error('FAILED', error)
  process.exit(1)
})
