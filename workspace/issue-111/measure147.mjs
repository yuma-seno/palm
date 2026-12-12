import { spawn } from 'node:child_process'

const PORT = 5199
const BASE = `http://localhost:${PORT}`
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function waitFor(url, tries = 120) {
  for (let i = 0; i < tries; i += 1) {
    try {
      const r = await fetch(url)
      if (r.status < 500) return true
    } catch {}
    await sleep(500)
  }
  throw new Error(`never came up: ${url}`)
}

const MEASURE = `(() => {
  const r = (el) => { const b = el.getBoundingClientRect(); return { top: +b.top.toFixed(1), bottom: +b.bottom.toFixed(1), left: +b.left.toFixed(1), right: +b.right.toFixed(1) } }
  const slots = [...document.querySelectorAll('div')]
    .filter((d) => { const s = getComputedStyle(d); return s.position === 'relative' && d.style.flexShrink === '0' && ['184px','118px','148px'].includes(s.height) })
    .map(r)
  const block = [...document.querySelectorAll('div')].find((d) => { const s = getComputedStyle(d); return s.gap === '20px' && s.flexDirection === 'column' })
  const bar = [...document.querySelectorAll('div')].find((d) => { const s = getComputedStyle(d); return s.height === '68px' && s.position === 'absolute' })
  const column = [...document.querySelectorAll('div')].find((d) => getComputedStyle(d).overflowY === 'auto')
  return { slots, block: block ? r(block) : null, bar: bar ? r(bar) : null, column: column ? r(column) : null, viewport: { w: innerWidth, h: innerHeight } }
})()`

const SHEET = `(() => {
  const dialogs = [...document.querySelectorAll('[role=dialog]')]
  const r = (el) => { const b = el.getBoundingClientRect(); return { top: +b.top.toFixed(1), bottom: +b.bottom.toFixed(1) } }
  return {
    count: dialogs.length,
    rects: dialogs.map(r),
    buttons: dialogs.flatMap((d) => [...d.querySelectorAll('button')].map((b) => ({ text: b.textContent.trim(), ...r(b) }))),
  }
})()`

async function main() {
  const dev = spawn('npm', ['run', 'dev', '--', '--port', String(PORT), '--strictPort'], {
    cwd: '/tmp/verify',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let devlog = ''
  dev.stdout.on('data', (d) => (devlog += d))
  dev.stderr.on('data', (d) => (devlog += d))

  const chrome = spawn(
    'chromium',
    [
      '--headless=new',
      '--remote-debugging-port=9222',
      '--no-sandbox',
      '--disable-gpu',
      '--hide-scrollbars',
      '--window-size=390,844',
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'ignore'] },
  )

  const finish = () => {
    try {
      dev.kill('SIGKILL')
    } catch {}
    try {
      chrome.kill('SIGKILL')
    } catch {}
  }

  try {
    await waitFor(`${BASE}/dev`)
    const version = await (await fetch('http://127.0.0.1:9222/json/version')).json()
    const ws = new WebSocket(version.webSocketDebuggerUrl)
    await new Promise((res, rej) => {
      ws.onopen = res
      ws.onerror = rej
    })

    let id = 0
    const pending = new Map()
    ws.onmessage = (msg) => {
      const data = JSON.parse(msg.data)
      if (data.id && pending.has(data.id)) {
        pending.get(data.id)(data)
        pending.delete(data.id)
      }
    }
    const send = (method, params = {}, sessionId) =>
      new Promise((res) => {
        id += 1
        pending.set(id, res)
        ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }))
      })

    const { result: target } = await send('Target.createTarget', { url: 'about:blank' })
    const { result: attached } = await send('Target.attachToTarget', { targetId: target.targetId, flatten: true })
    const s = attached.sessionId

    await send('Page.enable', {}, s)
    await send('Runtime.enable', {}, s)
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, s)
    await send('Emulation.setUserAgentOverride', { userAgent: IPHONE }, s)

    const evaluate = async (expression) => {
      const out = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, s)
      if (out.result?.exceptionDetails) throw new Error(JSON.stringify(out.result.exceptionDetails).slice(0, 400))
      return out.result.result.value
    }

    const report = {}
    for (const key of ['01', '01m']) {
      await send('Page.navigate', { url: `${BASE}/dev?s=${key}` }, s)
      await sleep(2500)
      report[key] = await evaluate(MEASURE)
    }

    await send('Page.navigate', { url: `${BASE}/dev?s=01` }, s)
    await sleep(2500)
    const clickCard = `(() => {
      const card = [...document.querySelectorAll('button')].find((b) => b.textContent.includes('卓を開く') && !b.closest('[role=dialog]'))
      if (!card) return false
      card.click()
      return true
    })()`
    const clickSheet = (text) => `(() => {
      const b = [...document.querySelectorAll('[role=dialog] button')].find((x) => x.textContent.trim() === ${JSON.stringify(text)})
      if (!b) return false
      b.click()
      return true
    })()`

    const sheet = {}
    sheet.before = await evaluate(SHEET)
    sheet.opened = await evaluate(clickCard)
    await sleep(600)
    sheet.open = await evaluate(SHEET)
    sheet.clickedLater = await evaluate(clickSheet('あとで'))
    await sleep(600)
    sheet.afterLater = await evaluate(SHEET)
    sheet.reopened = await evaluate(clickCard)
    await sleep(600)
    sheet.clickedContinue = await evaluate(clickSheet('パスキーで続ける'))
    await sleep(600)
    sheet.afterContinue = await evaluate(SHEET)

    console.log(JSON.stringify({ report, sheet }, null, 1))
  } catch (error) {
    console.log('ERROR', String(error))
    console.log('devlog tail:\n' + devlog.slice(-2000))
    process.exitCode = 1
  } finally {
    finish()
    setTimeout(() => process.exit(process.exitCode ?? 0), 200)
  }
}

main()
