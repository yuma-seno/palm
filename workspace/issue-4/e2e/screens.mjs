// Drives the real dev server the way a phone does: create a room over HTTP, join
// it in a browser, play a hand against a second player over the socket, and
// photograph each screen the design gallery also renders.
import { mkdirSync, writeFileSync } from 'node:fs'
import puppeteer from 'puppeteer-core'
import { connect, createRoom, tokens } from './wire.mjs'

const BASE = 'http://localhost:5199'
const SHOTS = `${(process.env.SHOTS_DIR ?? new URL('./shots/', import.meta.url).pathname).replace(/\/$/, '')}/`
const ORIGIN = `${SHOTS}real/`
const GALLERY = `${SHOTS}gallery/`
mkdirSync(ORIGIN, { recursive: true })
mkdirSync(GALLERY, { recursive: true })

const record = {}
const say = (line) => console.log(line)
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const who = await tokens()
const created = await createRoom(who.host, { smallBlind: 25, bigBlind: 50, seats: 6 })
record.createRoom = { status: created.status, body: created.body }
say(`POST /api/rooms -> ${created.status} ${JSON.stringify(created.body)}`)
const code = created.body.code

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
  // A Japanese face, or every label in the design comes out as boxes.
  env: { ...process.env, FONTCONFIG_FILE: '/tmp/fonts/fonts.conf' },
  defaultViewport: { width: 390, height: 844, deviceScaleFactor: 2 },
})

const session = (token, id) => ({ token, user: { id, displayName: id } })

/** The design's frame is a phone with a 59px status bar and 34px home indicator; a
 * headless browser reports neither, so the run pins both the way the gallery does. */
const frame = (page) =>
  page.evaluate(() => {
    document.documentElement.style.setProperty('--safe-top', '59px')
    document.documentElement.style.setProperty('--safe-bottom', '34px')
  })

try {
  const host = await browser.newPage()
  host.on('pageerror', (error) => say(`page error: ${error.message}`))
  await host.evaluateOnNewDocument(
    (value) => {
      localStorage.setItem('palm.session', JSON.stringify(value))
      // The first-hand hint has been seen: it is the app's one-time overlay,
      // and it covers the felt this run is photographing.
      localStorage.setItem('palm.hint', 'seen')
    },
    session(who.host, 'e2e-host'),
  )
  await host.goto(`${BASE}/r/${code}`, { waitUntil: 'networkidle2' })
  await frame(host)

  // 04 — seated, waiting for the host to deal.
  await host.waitForFunction(() => document.body.innerText.includes('着席しました'), {
    timeout: 15000,
  })
  await wait(400)
  await host.screenshot({ type: 'jpeg', quality: 88, path: `${ORIGIN}04-seat-wait.jpg` })
  say('04 seat wait -> shot')

  // The second player joins over the socket, which is what the room deals on.
  const guest = connect(code, who.guest)
  await guest.opened
  await guest.next((message) => message.type === 'state')
  guest.send({ type: 'join', seat: 1 })
  await guest.next((message) => message.state?.seat === 1)

  await guest.next((message) => message.state?.phase === 'preflop', 25000)
  record.dealt = guest.state()
  say(
    `dealt -> guest callAmount ${record.dealt.callAmount}, bigBlind ${record.dealt.bigBlind}, smallBlind ${record.dealt.smallBlind}`,
  )

  // 06 — your turn, with the call chips out.
  await host.waitForFunction(() => document.body.innerText.includes('あなたの番'), {
    timeout: 15000,
  })
  await wait(500)
  await host.screenshot({ type: 'jpeg', quality: 88, path: `${ORIGIN}06-table-turn.jpg` })
  say('06 table (turn) -> shot')

  /** Drag the call chips past the confirm line: a call is the only chip answer. */
  const callChips = await host.evaluate(() => {
    const element = [...document.querySelectorAll('.gesture')].find((candidate) =>
      candidate.textContent.trim().startsWith('コール'),
    )
    if (!element) return null
    const rect = element.getBoundingClientRect()
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
  })
  if (callChips === null) throw new Error('no call chips on the screen')
  say(
    `call chips at ${JSON.stringify(callChips)}; on top: ${JSON.stringify(
      await host.evaluate(
        (point) => {
          const hit = document.elementFromPoint(point.x, point.y)
          return { tag: hit?.tagName, cls: hit?.className, html: hit?.outerHTML.slice(0, 160) }
        },
        callChips,
      ),
    )}`,
  )
  await host.mouse.move(callChips.x, callChips.y)
  await host.mouse.down()
  for (const y of [callChips.y - 80, callChips.y - 240, callChips.y - 430]) {
    await host.mouse.move(callChips.x + 8, y)
    await wait(40)
  }
  // 08 — the chips in the air, worth what the round would hold.
  await host.screenshot({ type: 'jpeg', quality: 88, path: `${ORIGIN}08-bet-drag.jpg` })
  await host.mouse.up()
  say('08 carried chips -> shot')

  await wait(1500)
  say(`host screen after the call -> ${JSON.stringify(await host.evaluate(() => document.body.innerText))}`)
  say(`guest log -> ${JSON.stringify(guest.log.slice(-2))}`)
  await guest.next((message) => message.state?.isTurn === true, 15000)
  record.afterCall = guest.state()
  say(`called -> guest owes ${record.afterCall.callAmount}`)

  // 05 — the table while the other player is the one to act.
  await wait(600)
  await host.screenshot({ type: 'jpeg', quality: 88, path: `${ORIGIN}05-table-wait.jpg` })
  say('05 table (waiting) -> shot')

  // The big blind's option closes preflop; from the flop on, the player left of
  // the button acts first, so the guest checks and the host knocks on each street.
  guest.send({ type: 'action', action: 'check' })
  await guest.next((message) => message.state?.phase === 'flop', 15000)
  say('flop -> open')

  const knock = async () => {
    await host.mouse.click(195, 430, { delay: 8 })
    await host.mouse.click(195, 430, { delay: 8 })
  }

  for (const phase of ['turn', 'river', 'showdown']) {
    guest.send({ type: 'action', action: 'check' })
    await guest.next((message) => message.state?.isTurn === false, 15000)
    await host.waitForFunction(() => document.body.innerText.includes('あなたの番'), {
      timeout: 15000,
    })
    await wait(250)
    await knock()
    await guest.next((message) => message.state?.phase === phase, 15000)
    say(`${phase} -> open`)
  }

  record.showdown = guest.state()
  say(`showdown state (guest) -> ${JSON.stringify(record.showdown)}`)

  // 09 — the showdown: your own hand named, and what it did to your stack.
  await host.waitForFunction(() => document.body.innerText.includes('まもなく次の手'), {
    timeout: 15000,
  })
  await wait(600)
  await host.screenshot({ type: 'jpeg', quality: 88, path: `${ORIGIN}09-showdown.jpg` })
  record.dom = await host.evaluate(() => document.body.innerText)
  say('09 showdown -> shot')
  say(`showdown screen text -> ${JSON.stringify(record.dom)}`)

  guest.close()

  // The gallery: the same screens with fixed data, straight from the design.
  const gallery = await browser.newPage()
  await gallery.evaluateOnNewDocument(
    (value) => localStorage.setItem('palm.session', JSON.stringify(value)),
    session(who.host, 'e2e-host'),
  )
  for (const screen of ['04', '05', '06', '09']) {
    await gallery.goto(`${BASE}/dev?s=${screen}`, { waitUntil: 'networkidle2' })
    await wait(400)
    await gallery.screenshot({ type: 'jpeg', quality: 88, path: `${GALLERY}${screen}.jpg` })
    say(`gallery ${screen} -> shot`)
  }
} finally {
  writeFileSync(`${SHOTS}record.json`, JSON.stringify(record, null, 2))
  await browser.close()
}
