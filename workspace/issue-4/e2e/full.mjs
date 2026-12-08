// The seventh player at a six-seat table: the walk has to end in 満席, not in a
// wire code stuck on the seat screen.
import { mkdirSync, writeFileSync } from 'node:fs'
import puppeteer from 'puppeteer-core'
import { connect, createRoom, signSession, tokens } from './wire.mjs'

const BASE = 'http://localhost:5199'
const SHOTS = `${process.env.SHOTS_DIR.replace(/\/$/, '')}/real/`
mkdirSync(SHOTS, { recursive: true })
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const who = await tokens()
const SEATS = Number(process.env.SEATS ?? '2')
const created = await createRoom(who.host, { smallBlind: 5, bigBlind: 10, seats: SEATS })
console.log(`POST /api/rooms -> ${created.status} ${JSON.stringify(created.body)}`)
const code = created.body.code

const seated = []
for (let seat = 0; seat < SEATS; seat += 1) {
  const socket = connect(code, await signSession(`e2e-seat-${seat}`))
  await socket.opened
  await socket.next((message) => message.type === 'state')
  socket.send({ type: 'join', seat })
  await socket.next((message) => message.state?.seat === seat)
  seated.push(socket)
}
console.log(`all ${SEATS} seats taken`)

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
  env: { ...process.env, FONTCONFIG_FILE: '/tmp/fonts/fonts.conf' },
  defaultViewport: { width: 390, height: 844, deviceScaleFactor: 2 },
})

try {
  const page = await browser.newPage()
  page.on('pageerror', (error) => console.log(`page error: ${error.message}`))
  await page.evaluateOnNewDocument(
    (token) =>
      localStorage.setItem(
        'palm.session',
        JSON.stringify({ token, user: { id: 'e2e-third', displayName: 'e2e-third' } }),
      ),
    await signSession('e2e-third'),
  )
  await page.goto(`${BASE}/r/${code}`, { waitUntil: 'networkidle2' })
  await page.evaluate(() => {
    document.documentElement.style.setProperty('--safe-top', '59px')
    document.documentElement.style.setProperty('--safe-bottom', '34px')
  })

  await page.waitForFunction(() => document.body.innerText.includes('満席です'), { timeout: 15000 })
  await wait(400)
  await page.screenshot({ type: 'jpeg', quality: 88, path: `${SHOTS}seat-full-${SEATS}.jpg` })
  const text = await page.evaluate(() => document.body.innerText)
  console.log(`third player's screen -> ${JSON.stringify(text)}`)

  // The way out of a full room: the same control screen 04 offers.
  const left = await page.evaluate(() => {
    const button = [...document.querySelectorAll('button')].find((b) => b.textContent === 'ルームを出る')
    if (!button) return 'no leave button'
    button.click()
    return 'clicked'
  })
  await wait(400)
  console.log(`leave -> ${left}, now at ${await page.evaluate(() => location.pathname)}`)
  writeFileSync(`${process.env.SHOTS_DIR.replace(/\/$/, '')}/full-${SEATS}.json`, JSON.stringify({ code, text }, null, 2))
} finally {
  for (const socket of seated) socket.close()
  await browser.close()
}
