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

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'

async function page({ ios = false, room = true, stored = {}, standalone = false, blockPrompt = false } = {}) {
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
        ${Object.entries(stored)
          .map(([k, v]) => `localStorage.setItem(${JSON.stringify(k)}, ${JSON.stringify(v)})`)
          .join(';')}
      } catch (e) {}
      ${
        standalone
          ? `const realMatchMedia = window.matchMedia.bind(window)
      window.matchMedia = (q) => q === '(display-mode: standalone)'
        ? { matches: true, addEventListener() {}, removeEventListener() {} }
        : realMatchMedia(q)`
          : ''
      }
      ${
        blockPrompt
          ? `window.addEventListener('beforeinstallprompt', (event) => event.stopImmediatePropagation(), true)`
          : ''
      }
    `,
  })
  if (ios) {
    await call('Emulation.setUserAgentOverride', { userAgent: IPHONE, platform: 'iPhone' })
  }
  await call('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 2,
    mobile: true,
  })
  await call('Page.navigate', { url: 'http://localhost:5173/' })
  await sleep(2500)
  const evaluate = async (expression) => {
    const out = await call('Runtime.evaluate', { expression, returnByValue: true })
    if (out.result?.exceptionDetails) return { error: out.result.exceptionDetails.exception?.description }
    return out.result?.result?.value
  }
  return { call, sleep, evaluate }
}

const OFFER_WORDS = ['ホーム画面に追加', '共有メニュー', 'アプリとして開けます']
const scan = `(() => {
  const text = document.querySelector('.screen')?.innerText ?? ''
  const words = ${JSON.stringify(OFFER_WORDS)}.filter((w) => text.includes(w))
  const buttons = [...document.querySelectorAll('.screen button')].map((b) => b.textContent.trim())
  return { words, buttons }
})()`

const report = {}

{
  const { evaluate } = await page({ ios: true, standalone: true })
  report.installedIos = await evaluate(scan)
}
{
  const { evaluate } = await page({ standalone: true })
  report.installedDesktop = await evaluate(scan)
}
{
  const { evaluate } = await page({ ios: true })
  report.iosPlayed = await evaluate(scan)
}
{
  const { evaluate } = await page()
  report.desktopPlayed = await evaluate(scan)
}
{
  const { evaluate } = await page({ ios: true, room: false })
  report.iosFirstVisit = await evaluate(scan)
}
{
  const { evaluate } = await page({ room: false })
  report.desktopFirstVisit = await evaluate(scan)
}
{
  const { evaluate } = await page({ room: false, blockPrompt: true })
  report.desktopFirstVisitNoRoute = await evaluate(scan)
}
{
  const { evaluate } = await page({
    ios: true,
    stored: { 'palm.install.dismissed': String(Date.now() - 60 * 60 * 1000) },
  })
  report.iosSnoozed = await evaluate(scan)
}
{
  const { sleep, evaluate } = await page({ ios: true })
  report.beforeInstallEvent = await evaluate(scan)
  await evaluate(`window.dispatchEvent(new Event('appinstalled'))`)
  await sleep(400)
  report.afterInstallEvent = await evaluate(scan)
}
{
  // The rows still do their jobs after the rule change.
  const { sleep, evaluate } = await page({ ios: true })
  await evaluate(
    `[...document.querySelectorAll('.screen button')].find((b) => b.textContent.includes('ホーム画面に追加')).click()`,
  )
  await sleep(400)
  report.iosDialog = await evaluate(
    `document.querySelector('[role=dialog]')?.getAttribute('aria-label') ?? null`,
  )
}
{
  const { sleep, evaluate } = await page()
  report.promptCalls = await (async () => {
    await evaluate(`(() => {
      const event = new Event('beforeinstallprompt')
      window.__prompt = 0
      event.prompt = () => { window.__prompt += 1; return Promise.resolve() }
      event.userChoice = Promise.resolve({ outcome: 'dismissed' })
      window.dispatchEvent(event)
      return true
    })()`)
    await sleep(300)
    await evaluate(
      `[...document.querySelectorAll('.screen button')].find((b) => b.textContent.includes('ホーム画面に追加')).click()`,
    )
    await sleep(300)
    return evaluate(`({ calls: window.__prompt, words: document.querySelector('.screen').innerText })`)
  })()
}

console.log(JSON.stringify(report, null, 2))
ws.close()
