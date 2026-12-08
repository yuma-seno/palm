// Design-vs-app pairs, 390 wide each, side by side at 2x. Saved to shot/side-*.jpg
import puppeteer from '/tmp/pup/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js'
import { readFileSync } from 'node:fs'

const D = '/tmp/atomaton-workspace/design/svg'
const S = '/tmp/shots'
const O = '/tmp/atomaton-workspace/shot'
const pairs = [
  ['01', '01-home.svg', '01.png'],
  ['02', '02-room-create.svg', '02.png'],
  ['03', '03-join-scan.svg', '03.png'],
  ['04', '04-seat-wait.svg', '04.png'],
  ['05', '05-table-idle.svg', '05.png'],
  ['06', '06-table-turn.svg', '06.png'],
  ['07-peek', '07-peek.svg', '07-peek.png'],
  ['08-drag', '08-bet-drag.svg', '08-drag.png'],
  ['08-past', '08-bet-drag.svg', '08-drag-past.png'],
  ['09', '09-showdown.svg', '09.png'],
  ['10', '10-first-hint.svg', '10.png'],
]

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'],
})
const page = await browser.newPage()
await page.setViewport({ width: 792, height: 844, deviceScaleFactor: 2 })

for (const [name, svg, png] of pairs) {
  const left = 'data:image/svg+xml;base64,' + readFileSync(`${D}/${svg}`).toString('base64')
  const right = 'data:image/png;base64,' + readFileSync(`${S}/${png}`).toString('base64')
  await page.setContent(
    `<body style="margin:0;background:#000;display:flex;gap:12px">
       <img src="${left}" style="width:390px;height:844px">
       <img src="${right}" style="width:390px;height:844px">
     </body>`,
    { waitUntil: 'load' },
  )
  await new Promise((r) => setTimeout(r, 250))
  await page.screenshot({ path: `${O}/side-${name}.jpg`, type: 'jpeg', quality: 82 })
  console.log('side-' + name)
}
// The app alone, full size, for the screens the design has no frame for.
for (const png of ['fold.png', 'knock.png']) {
  const raw = readFileSync(`${S}/${png}`).toString('base64')
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 })
  await page.setContent(
    `<body style="margin:0"><img src="data:image/png;base64,${raw}" style="width:390px;height:844px"></body>`,
    { waitUntil: 'load' },
  )
  await new Promise((r) => setTimeout(r, 200))
  await page.screenshot({ path: `${O}/app-${png.replace('.png', '')}.jpg`, type: 'jpeg', quality: 82 })
  console.log('app-' + png)
}
await browser.close()
