// Local smoke check: the page renders, the SPA fallback answers a deep link, and
// a WebSocket reaches the Room object and receives its one state message.
const BASE = process.env.BASE ?? 'http://localhost:5173'

function fail(message) {
  console.error(`FAIL ${message}`)
  process.exit(1)
}

const page = await fetch(`${BASE}/`)
const html = await page.text()
if (!page.ok) fail(`GET / -> ${page.status}`)
if (!html.includes('<div id="root">')) fail('GET / did not return the app shell')

const deep = await fetch(`${BASE}/lobby`)
const deepHtml = await deep.text()
if (!deepHtml.includes('<div id="root">')) fail('GET /lobby did not fall back to the app shell')

const state = await new Promise((resolve, reject) => {
  const socket = new WebSocket(`${BASE.replace('http', 'ws')}/api/rooms/smoke/ws`)
  const timer = setTimeout(() => reject(new Error('no message within 10s')), 10_000)
  socket.addEventListener('message', (event) => {
    clearTimeout(timer)
    socket.close()
    resolve(event.data)
  })
  socket.addEventListener('error', () => {
    clearTimeout(timer)
    reject(new Error('the socket reported an error'))
  })
})

console.log(`page:  ${page.status}, app shell present`)
console.log(`deep:  ${deep.status} /lobby -> app shell`)
console.log(`ws:    ${state}`)

const parsed = JSON.parse(state)
if (parsed.type !== 'state' || parsed.state.room !== 'smoke') {
  fail(`unexpected first message: ${state}`)
}
console.log('OK')
