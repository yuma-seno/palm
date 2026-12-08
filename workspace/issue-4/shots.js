// Screenshots of the app, and the gestures driven through DevTools touch
// emulation — issue #13's verification. Run against `npm run dev -- --port 5173`:
//
//   node /tmp/atomaton-workspace/shots.js
//
// Writes PNGs to /tmp/shots. Needs a Japanese font in fontconfig, otherwise the
// labels render as boxes: /tmp/fonts/fonts.conf points fontconfig at
// /tmp/fonts/ipaexg.ttf (pip install --target /tmp/pyfont japanize-matplotlib).
const puppeteer = require('/tmp/pup/node_modules/puppeteer-core')
const fs = require('fs')

const OUT = '/tmp/shots'
const BASE = 'http://localhost:5173/dev/?s='

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function main() {
  fs.mkdirSync(OUT, { recursive: true })
  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/chromium',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'],
    env: { ...process.env, FONTCONFIG_FILE: '/tmp/fonts/fonts.conf' },
  })
  const page = await browser.newPage()
  await page.setViewport({
    width: 390,
    height: 844,
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  })

  const log = []
  page.on('console', (message) => log.push(message.text()))
  page.on('pageerror', (error) => log.push('PAGEERROR ' + error.message))

  const shot = async (name) => {
    await page.screenshot({ path: `${OUT}/${name}.png` })
    console.log('shot', name)
  }

  for (const screen of ['01', '02', '03', '04', '05', '06', '09', '10']) {
    await page.goto(BASE + screen, { waitUntil: 'networkidle0' })
    await sleep(700)
    await shot(screen)
  }

  // --- gestures, on the table with your turn --------------------------------
  await page.goto(BASE + '06', { waitUntil: 'networkidle0' })
  await sleep(600)

  // 07 — press and hold the cards
  await page.touchscreen.touchStart(132, 670)
  await sleep(320)
  await shot('07-peek')
  await page.touchscreen.touchEnd()
  await sleep(300)

  // 08 — carry chips from the stack: in flight, then past the confirm line
  await page.touchscreen.touchStart(298, 792)
  await sleep(60)
  for (const y of [760, 700, 640, 580, 520, 470, 450]) {
    await page.touchscreen.touchMove(300, y)
    await sleep(30)
  }
  await sleep(150)
  await shot('08-drag')
  for (const y of [420, 390, 360, 330, 305]) {
    await page.touchscreen.touchMove(300, y)
    await sleep(30)
  }
  await sleep(150)
  await shot('08-drag-past')
  await page.touchscreen.touchEnd()
  await sleep(400)

  // a release before the line commits nothing
  await page.touchscreen.touchStart(298, 792)
  await sleep(60)
  await page.touchscreen.touchMove(300, 600)
  await sleep(60)
  await page.touchscreen.touchEnd()
  await sleep(300)

  // knock twice on the felt
  await page.touchscreen.touchStart(195, 410)
  await page.touchscreen.touchEnd()
  await sleep(90)
  await page.touchscreen.touchStart(195, 410)
  await page.touchscreen.touchEnd()
  await sleep(240)
  await shot('knock')

  // swipe the cards up to fold
  await sleep(300)
  await page.touchscreen.touchStart(132, 670)
  await sleep(40)
  for (const y of [640, 600, 560, 520, 480]) {
    await page.touchscreen.touchMove(132, y)
    await sleep(25)
  }
  await page.touchscreen.touchEnd()
  await sleep(500)
  await shot('fold')

  console.log('--- console ---')
  for (const line of log) console.log(line)
  await browser.close()
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
