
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

async function page({ ios = false, room = true, share = false, stored = {} } = {}) {
  const created = await send('Target.createTarget', { url: 'about:blank' })
  const attached = await send('Target.attachToTarget', { targetId: created.result.targetId, flatten: true })
  const session = attached.result.sessionId
  const call = (method, params) => send(method, params, session)
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  await call('Page.enable')
  await call('Runtime.enable')
  await call('Page.addScriptToEvaluateOnNewDocument', {
    source: `
      try {
        localStorage.clear()
        ${room ? "localStorage.setItem('palm.install.room','1')" : ''}
        ${Object.entries(stored).map(([k, v]) => `localStorage.setItem(${JSON.stringify(k)}, ${JSON.stringify(v)})`).join(';')}
      } catch (e) {}
      window.__share = 0
      window.__prompt = 0
      Object.defineProperty(navigator, 'share', {
        value: () => { window.__share += 1; return Promise.resolve() },
        configurable: true,
      })
    `,
  })
  if (ios) {
    await call('Emulation.setUserAgentOverride', {
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
      platform: 'iPhone',
    })
  }
  await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
  await call('Page.navigate', { url: 'http://localhost:5173/' })
  await sleep(2000)
  const evaluate = async (expression) => {
    const out = await call('Runtime.evaluate', { expression, returnByValue: true })
    if (out.result?.exceptionDetails) return { error: out.result.exceptionDetails.exception?.description }
    return out.result?.result?.value
  }
  return { call, sleep, evaluate }
}

const row = `[...document.querySelectorAll('button')].find((b) => b.textContent.includes('ホーム画面に追加'))`
const report = {}

// 1. Android: prompt event captured, row pressed, event replayed, row gone.
{
  const { sleep, evaluate } = await page()
  report.androidBefore = await evaluate(`!!${row}`)
  report.androidDispatch = await evaluate(`(() => {
    const event = new Event('beforeinstallprompt')
    event.prompt = () => { window.__prompt += 1; return Promise.resolve() }
    event.userChoice = Promise.resolve({ outcome: 'dismissed' })
    window.dispatchEvent(event)
    return true
  })()`)
  await sleep(300)
  report.androidRowAfterEvent = await evaluate(`!!${row}`)
  report.androidClick = await evaluate(`(() => { ${row}.click(); return true })()`)
  await sleep(300)
  report.androidPromptCalls = await evaluate(`window.__prompt`)
  report.androidRowAfterClick = await evaluate(`!!${row}`)
  report.androidFallback = await evaluate(`document.body.innerText.includes('ホーム画面に追加')`)
}

// 2. iOS: row opens the dialog, share opens and the offer sleeps.
{
  const { sleep, evaluate } = await page({ ios: true })
  report.iosRow = await evaluate(`!!${row}`)
  await evaluate(`(() => { ${row}.click(); return true })()`)
  await sleep(300)
  report.iosDialog = await evaluate(`document.querySelector('[role=dialog]')?.getAttribute('aria-label') ?? null`)
  report.iosShareButton = await evaluate(`[...document.querySelectorAll('[role=dialog] button')].map((b) => b.textContent)`)
  await evaluate(`(() => { [...document.querySelectorAll('[role=dialog] button')].find((b) => b.textContent.includes('共有を開く')).click(); return true })()`)
  await sleep(400)
  report.iosShareCalls = await evaluate(`window.__share`)
  report.iosDialogAfterShare = await evaluate(`!!document.querySelector('[role=dialog]')`)
  report.iosRowAfterShare = await evaluate(`!!${row}`)
  report.iosDismissed = await evaluate(`localStorage.getItem('palm.install.dismissed') !== null`)
}

// 3. Snoozed: a dismissal an hour old keeps the row away; eight days old brings it back.
for (const [label, days] of [['hour', 1 / 24], ['eightDays', 8]]) {
  const { evaluate } = await page({
    ios: true,
    stored: { 'palm.install.dismissed': String(Date.now() - days * 24 * 60 * 60 * 1000) },
  })
  report[`snooze_${label}`] = await evaluate(`!!${row}`)
}

// 4. First visit: no room yet, no offer, but the old line stays.
{
  const { evaluate } = await page({ ios: true, room: false })
  report.firstVisitRow = await evaluate(`!!${row}`)
  report.firstVisitLine = await evaluate(`document.body.innerText.includes('共有メニュー')`)
}

// 6. Dismissal round-trip: click あとで writes the timestamp and hides the row.
{
  const { sleep, evaluate } = await page({ ios: true })
  await evaluate(`(() => { ${row}.click(); return true })()`)
  await sleep(300)
  await evaluate(`(() => { [...document.querySelectorAll('[role=dialog] button')].find((b) => b.textContent.includes('あとで')).click(); return true })()`)
  await sleep(300)
  report.dismissDialogGone = await evaluate(`!!document.querySelector('[role=dialog]')`)
  report.dismissRowGone = await evaluate(`!!${row}`)
  report.dismissStored = await evaluate(`Number(localStorage.getItem('palm.install.dismissed')) > 0`)
}

console.log(JSON.stringify(report, null, 2))
ws.close()
