// Captures the stats screen in two states — title after the column (HEAD) and
// title before it (this change) — at both viewports: the DOM order, what sits
// under (60,60), where the title box is, how tall the column is, and a PNG of
// the whole screen so the two states can be compared pixel for pixel.
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs'

const root = '/home/runner/work/palm/palm'
const work = '/tmp/atomaton-workspace'
const shots = `${work}/shots`
mkdirSync(shots, { recursive: true })

const base = 'http://127.0.0.1:9222'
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

for (const state of ['before', 'after']) {
  copyFileSync(`${work}/Stats.${state}.tsx`, `${root}/src/screens/Stats.tsx`)
  await sleep(2500)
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
    await send('Page.navigate', { url: `http://localhost:5199/dev?s=12&t=${Date.now()}` })
    await waitFor('Page.loadEventFired')
    await sleep(3000)
    const result = await send('Runtime.evaluate', {
      returnByValue: true,
      expression: `(() => {
        const buttons = [...document.querySelectorAll('button')]
        const hit = document.elementFromPoint(60, 60)
        const column = [...document.querySelectorAll('div')].find(
          (d) => d.style.overflowY === 'auto',
        )
        const title = buttons[0]?.getBoundingClientRect()
        return JSON.stringify({
          viewport: '${width}x${height}',
          buttons: buttons.length,
          first: buttons[0]?.textContent,
          hit: hit ? hit.tagName + ':' + hit.textContent : null,
          title: title ? [title.x, title.y, title.width, title.height].join(',') : null,
          column: column ? column.clientHeight + '/' + column.scrollHeight : null,
        })
      })()`,
    })
    console.log(state, result.result?.result?.value)
    const shot = await send('Page.captureScreenshot', { format: 'png' })
    writeFileSync(`${shots}/${state}-${width}x${height}.png`, Buffer.from(shot.result.data, 'base64'))
  }
}

ws.close()
