// Opens a gallery screen in headless chromium and reports the boxes that matter:
// the mark, the wordmark and the login button, at 390x844.
const url = process.argv[2] ?? 'http://127.0.0.1:5173/?s=01'
const shot = process.argv[3] ?? ''

const CDP = 9333

async function main() {
  const targets = await (await fetch(`http://127.0.0.1:${CDP}/json/list`)).json()
  const page = targets.find((t) => t.type === 'page')
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  let id = 0
  const waiting = new Map()
  ws.addEventListener('message', (event) => {
    const message = JSON.parse(event.data)
    const resolve = waiting.get(message.id)
    if (resolve) {
      waiting.delete(message.id)
      resolve(message)
    }
  })
  await new Promise((resolve) => ws.addEventListener('open', resolve))
  const send = (method, params = {}) =>
    new Promise((resolve) => {
      const n = ++id
      waiting.set(n, resolve)
      ws.send(JSON.stringify({ id: n, method, params }))
    })

  await send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 2,
    mobile: true,
  })
  await send('Page.enable')
  await send('Page.navigate', { url })
  await new Promise((resolve) => setTimeout(resolve, 2500))

  const expression = `(() => {
    const box = (el) => {
      if (!el) return null
      const r = el.getBoundingClientRect()
      return { top: +r.top.toFixed(2), bottom: +r.bottom.toFixed(2), left: +r.left.toFixed(2), right: +r.right.toFixed(2), height: +r.height.toFixed(2), centre: +((r.top + r.bottom) / 2).toFixed(2) }
    }
    // The mark is the svg the header draws; the button is the one that says ログイン.
    const mark = document.querySelector('svg')
    const word = [...document.querySelectorAll('div')].find((d) => d.textContent.trim() === 'PALM POKER' && d.children.length === 0)
    const button = [...document.querySelectorAll('button')].find((b) => b.textContent.includes('ログイン'))
    const row = button ? button.parentElement : (mark ? mark.parentElement.parentElement : null)
    return { mark: box(mark), word: box(word), button: box(button), row: box(row) }
  })()`
  const result = await send('Runtime.evaluate', { expression, returnByValue: true })
  console.log(JSON.stringify(result.result?.result?.value ?? result, null, 2))

  if (shot) {
    const image = await send('Page.captureScreenshot', { format: 'png' })
    const fs = await import('node:fs/promises')
    await fs.writeFile(shot, Buffer.from(image.result.data, 'base64'))
    console.log('wrote', shot)
  }
  ws.close()
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
