// Review round verification: the knock gate, and reduced motion reaching Motion.
import puppeteer from '/tmp/pup/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js'

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
})

async function open(query, reduced) {
  const page = await browser.newPage()
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  if (reduced) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }])
  const log = []
  page.on('console', (m) => log.push(m.text()))
  await page.goto(`http://localhost:5173/dev/?s=${query}`, { waitUntil: 'networkidle0' })
  await new Promise((r) => setTimeout(r, 400))
  return { page, log }
}

// 1. A knock with chips to call sends nothing; with nothing to call it checks.
for (const [screen, expected] of [['06', []], ['06n', ['action check']]]) {
  const { page, log } = await open(screen, false)
  const zone = { x: 195, y: 310 }
  const tap = async () => {
    await page.touchscreen.tap(zone.x, zone.y)
    await new Promise((r) => setTimeout(r, 90))
  }
  await tap()
  await tap()
  await new Promise((r) => setTimeout(r, 500))
  const actions = log.filter((line) => line.startsWith('action'))
  console.log(`knock on ${screen}:`, JSON.stringify(actions), 'expected', JSON.stringify(expected))
  await page.close()
}

// 2. With reduced motion the cards change place without travelling: the
//    transform is already at its destination one frame in, and the face still
//    crossfades in. Without the setting the same sample is mid-flight.
const sample = async (reduced) => {
  const { page } = await open('06', reduced)
  const box = { x: 130, y: 640 }
  const client = await page.createCDPSession()
  await client.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: box.x, y: box.y, id: 1 }],
  })
  await new Promise((r) => setTimeout(r, 40))
  const early = await page.evaluate(() => {
    const hand = [...document.querySelectorAll('.gesture')].find((el) => el.style.width === '96px')
    const card = hand?.firstElementChild
    const face = card?.children[1]
    return {
      transform: getComputedStyle(card).transform,
      faceOpacity: getComputedStyle(face).opacity,
    }
  })
  await new Promise((r) => setTimeout(r, 400))
  const late = await page.evaluate(() => {
    const hand = [...document.querySelectorAll('.gesture')].find((el) => el.style.width === '96px')
    const card = hand?.firstElementChild
    const face = card?.children[1]
    return {
      transform: getComputedStyle(card).transform,
      faceOpacity: getComputedStyle(face).opacity,
    }
  })
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await page.close()
  return { early, late }
}

const fast = await sample(false)
const still = await sample(true)
console.log('normal motion @40ms:', JSON.stringify(fast.early))
console.log('normal motion @440ms:', JSON.stringify(fast.late))
console.log('reduced motion @40ms:', JSON.stringify(still.early))
console.log('reduced motion @440ms:', JSON.stringify(still.late))

await browser.close()
