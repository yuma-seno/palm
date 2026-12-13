import { chromium } from '/tmp/shot/node_modules/playwright-core/index.mjs'

const out = process.argv[2]
const browser = await chromium.launch({
  executablePath: '/usr/bin/chromium',
  args: ['--no-sandbox'],
})
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
await page.goto('http://localhost:5199/dev?s=01m', { waitUntil: 'networkidle' })
await page.evaluate(() => document.fonts.ready)
await page.waitForTimeout(600)
const card = page.locator('button', { hasText: '成績' })
await card.screenshot({ path: out })
await page.screenshot({ path: out.replace(/\.png$/, '-full.png') })
console.log('wrote', out)
await browser.close()
