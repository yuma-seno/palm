// Drives headless chromium over CDP and reports, for each viewport, the order of
// the buttons in the DOM and what sits under the point the title occupies.
const base = 'http://127.0.0.1:9222'
const url = process.argv[2] ?? 'http://localhost:5199/dev?s=12'

const targets = await (await fetch(base + '/json/list')).json()
const page = targets.find((t) => t.type === 'page')
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((resolve, reject) => {
  ws.onopen = resolve
  ws.onerror = reject
})

let id = 0
const pending = new Map()
const events = []
ws.onmessage = (event) => {
  const message = JSON.parse(event.data)
  if (message.id !== undefined) {
    pending.get(message.id)?.(message)
    pending.delete(message.id)
  } else {
    events.push(message.method)
  }
}
const send = (method, params = {}) =>
  new Promise((resolve) => {
    const mine = ++id
    pending.set(mine, resolve)
    ws.send(JSON.stringify({ id: mine, method, params }))
  })
const waitFor = async (name, ms = 20000) => {
  const started = Date.now()
  while (!events.includes(name)) {
    if (Date.now() - started > ms) throw new Error(`no ${name}`)
    await new Promise((r) => setTimeout(r, 50))
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

await send('Page.enable')
await send('Runtime.enable')

for (const [width, height] of [
  [375, 667],
  [390, 844],
]) {
  events.length = 0
  await send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 2,
    mobile: true,
  })
  await send('Page.navigate', { url: `${url}&t=${Date.now()}` })
  await waitFor('Page.loadEventFired')
  await sleep(2500)
  const result = await send('Runtime.evaluate', {
    returnByValue: true,
    expression: `(() => {
      const buttons = [...document.querySelectorAll('button')]
      const hit = document.elementFromPoint(60, 60)
      const screen = document.querySelector('.screen')
      return JSON.stringify({
        viewport: '${width}x${height}',
        buttonCount: buttons.length,
        first: buttons[0]?.textContent,
        firstThree: buttons.slice(0, 3).map((b) => b.textContent),
        hit: hit ? hit.tagName + ':' + hit.textContent : null,
        screenHeight: screen?.clientHeight,
        scrollHeight: screen?.scrollHeight,
      })
    })()`,
  })
  console.log(result.result?.result?.value ?? JSON.stringify(result))
}

ws.close()
