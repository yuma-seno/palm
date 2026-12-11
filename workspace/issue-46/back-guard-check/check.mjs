// A real browser check of the room's back guard.
//
// Serves the built client from dist/client, drives headless Chromium over CDP, and
// records what the history stack and the URL do when the back button is pressed.
// The room's socket has no Worker here, so the room screen shows its "not
// connected" state — the guard does not depend on the socket.
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

const ROOT = '/home/runner/work/palm/palm/dist/client'
const PORT = 4321
const DEBUG_PORT = 9333
const CHROME = '/usr/bin/chromium'

const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`)
  let file = join(ROOT, normalize(url.pathname))
  try {
    if ((await stat(file)).isDirectory()) file = join(file, 'index.html')
  } catch {
    file = join(ROOT, 'index.html') // the app's history routes are all index.html
  }
  try {
    const body = await readFile(file)
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' })
    res.end(body)
  } catch {
    res.writeHead(404).end('no')
  }
})
await new Promise((done) => server.listen(PORT, '127.0.0.1', done))

const chrome = spawn(CHROME, [
  '--headless=new',
  '--no-sandbox',
  '--disable-gpu',
  '--disable-dev-shm-usage',
  `--remote-debugging-port=${DEBUG_PORT}`,
  '--user-data-dir=/tmp/atomaton-workspace/back-guard-check/profile',
  'about:blank',
])
chrome.stderr.on('data', () => {})

async function waitFor(fn, label, timeout = 15000) {
  const until = Date.now() + timeout
  for (;;) {
    try {
      return await fn()
    } catch (error) {
      if (Date.now() > until) throw new Error(`${label}: ${error.message}`)
      await sleep(100)
    }
  }
}
const sleep = (ms) => new Promise((done) => setTimeout(done, ms))

const target = await waitFor(async () => {
  const res = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`)
  const pages = (await res.json()).filter((t) => t.type === 'page')
  if (pages.length === 0) throw new Error('no page target yet')
  return pages[0]
}, 'devtools')

const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((done, fail) => {
  ws.onopen = done
  ws.onerror = fail
})

let nextId = 1
const waiting = new Map()
ws.onmessage = (event) => {
  const message = JSON.parse(event.data)
  if (message.id !== undefined && waiting.has(message.id)) {
    const { done, fail } = waiting.get(message.id)
    waiting.delete(message.id)
    if (message.error) fail(new Error(JSON.stringify(message.error)))
    else done(message.result)
  }
}
function send(method, params = {}) {
  const id = nextId++
  ws.send(JSON.stringify({ id, method, params }))
  return new Promise((done, fail) => waiting.set(id, { done, fail }))
}

async function evaluate(expression) {
  const result = await send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  })
  if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails))
  return result.result.value
}

await send('Page.enable')
const results = []
function check(name, ok, detail) {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${detail}`)
}

// The app's own `go()`: push, then dispatch the popstate it uses to tell the app.
const go = (path) => `history.pushState({}, '', ${JSON.stringify(path)});
  dispatchEvent(new PopStateEvent('popstate'));`

await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/` })
await waitFor(() => evaluate(`!!document.querySelector('button')`), 'home rendered')
await sleep(300)
const homeDepth = await evaluate('history.length')

// ── entering a room the way the app does, from the top screen ────────────────
await evaluate(go('/r/ABCD'))
await waitFor(
  () => evaluate(`document.body.innerText.includes('着席しています') ||
                 document.body.innerText.includes('つながりを待っています') ||
                 document.body.innerText.includes('入室できませんでした')`),
  'room rendered',
)
await sleep(300)
const armed = await evaluate(`({ depth: history.length, path: location.pathname,
  roomOnScreen: document.body.innerText.includes('ルームを出る') })`)
check(
  'the room arms exactly one guard entry on entry',
  armed.depth === homeDepth + 2 && armed.roomOnScreen,
  `home ${homeDepth} -> room ${JSON.stringify(armed)}`,
)

// ── the back button, five times ─────────────────────────────────────────────
let last = armed
for (let press = 1; press <= 5; press++) {
  await evaluate('history.back()')
  await sleep(250)
  last = await evaluate(`({ depth: history.length, path: location.pathname,
    roomOnScreen: document.body.innerText.includes('ルームを出る') })`)
  check(
    `back press ${press} stays in the room`,
    last.path === '/r/ABCD' && last.roomOnScreen,
    JSON.stringify(last),
  )
}
check(
  'five back presses did not grow the history',
  last.depth === armed.depth,
  `${armed.depth} -> ${last.depth}`,
)

// ── the exit the app's own button offers ────────────────────────────────────
await evaluate(`[...document.querySelectorAll('button')]
  .find((b) => b.innerText.trim() === 'ルームを出る').click()`)
await sleep(300)
const left = await evaluate(`({ depth: history.length, path: location.pathname,
  roomOnScreen: document.body.innerText.includes('ルームを出る') })`)
check('the in-app exit leaves the room', left.path === '/' && !left.roomOnScreen, JSON.stringify(left))

// ── another screen's back button is untouched ───────────────────────────────
await evaluate(go('/stats'))
await sleep(300)
await sleep(300)
const statsDepth = await evaluate('history.length')
await evaluate('history.back()')
await sleep(300)
const backFromStats = await evaluate(`({ depth: history.length, path: location.pathname })`)
check(
  'back from another screen still goes back',
  backFromStats.path !== '/stats' && backFromStats.depth === statsDepth,
  JSON.stringify(backFromStats),
)

// ── a reload on the guard entry adds no second one ──────────────────────────
await evaluate(go('/r/WXYZ'))
await waitFor(() => evaluate(`document.body.innerText.includes('ルームを出る')`), 'room again')
await sleep(300)
const beforeReload = await evaluate('history.length')
await send('Page.reload')
await waitFor(() => evaluate(`document.body.innerText.includes('ルームを出る')`), 'room after reload')
await sleep(300)
const afterReload = await evaluate('history.length')
check(
  'a reload adds no second guard',
  afterReload === beforeReload,
  `${beforeReload} -> ${afterReload}`,
)

ws.close()
chrome.kill()
server.close()
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`)
process.exit(results.every((r) => r.ok) ? 0 : 1)
