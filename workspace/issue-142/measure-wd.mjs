// Drives the dev gallery in a real browser through chromedriver, so the
// safe-area change is measured rather than reasoned about. The gallery sets
// --safe-top to 59px (the phone the mock-ups are drawn on), and the same page is
// read again with the inset taken back to 0.
import { writeFileSync } from 'node:fs'

const WD = 'http://127.0.0.1:9515'

const call = async (method, path, body) => {
  const res = await fetch(WD + path, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  const json = await res.json()
  if (json.value && json.value.error) throw new Error(`${json.value.error}: ${json.value.message}`)
  return json.value
}

const session = await call('POST', '/session', {
  capabilities: {
    alwaysMatch: {
      browserName: 'chrome',
      'goog:chromeOptions': {
        binary: '/usr/bin/chromium',
        args: ['--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
      },
      'goog:chromeOptions2': undefined,
      pageLoadStrategy: 'normal',
    },
  },
})
const id = session.sessionId
const run = (script, args = []) => call('POST', `/session/${id}/execute/sync`, { script, args })
const resize = (width, height) =>
  call('POST', `/session/${id}/window/rect`, { width, height, x: 0, y: 0 })
const visit = async (url) => {
  await call('POST', `/session/${id}/url`, { url })
  await new Promise((r) => setTimeout(r, 1500))
}
const shot = async (name) => {
  const b64 = await call('GET', `/session/${id}/screenshot`)
  writeFileSync(`/tmp/atomaton-workspace/${name}.png`, Buffer.from(b64, 'base64'))
}

await resize(390, 844)
// The headless window carries a bar the phone does not: grow it until the page
// itself is the mock-up's 390x844.
for (let i = 0; i < 4; i++) {
  const h = await run('return window.innerHeight')
  if (h === 844) break
  await resize(390, 844 + (844 - h))
}
console.log('viewport', await run('return ({w: innerWidth, h: innerHeight})'))

const read = `return (() => {
  const root = document.documentElement
  root.style.setProperty('--safe-top', arguments[0])
  const screen = document.querySelector('.screen')
  if (!screen) return { error: 'no .screen' }
  const box = screen.getBoundingClientRect()
  const edge = [...screen.children].find((el) => el.getBoundingClientRect().height === 2)
  const code = screen.querySelector('span[style*="0.06em"]')
  const pill = screen.querySelector('button')
  return {
    safeTop: getComputedStyle(root).getPropertyValue('--safe-top').trim(),
    screen: { top: +box.top.toFixed(1), height: +box.height.toFixed(1), bottom: +box.bottom.toFixed(1) },
    css: { height: getComputedStyle(screen).height, marginTop: getComputedStyle(screen).marginTop },
    edgeTop: edge ? +edge.getBoundingClientRect().top.toFixed(1) : null,
    codeTop: code ? +code.getBoundingClientRect().top.toFixed(1) : null,
    pillTop: pill ? +pill.getBoundingClientRect().top.toFixed(1) : null,
    viewport: { w: window.innerWidth, h: window.innerHeight },
  }
})()`

const out = {}

await visit('http://localhost:5173/dev?s=04')
out['04@59'] = await run(read, ['59px'])
await shot('04-safe59')
await run(read, ['0px'])
out['04@0'] = await run(`return (() => {
  const screen = document.querySelector('.screen')
  const box = screen.getBoundingClientRect()
  const edge = [...screen.children].find((el) => el.getBoundingClientRect().height === 2)
  const code = screen.querySelector('span[style*="0.06em"]')
  return {
    screen: { top: +box.top.toFixed(1), height: +box.height.toFixed(1) },
    css: { height: getComputedStyle(screen).height, marginTop: getComputedStyle(screen).marginTop },
    edgeTop: edge ? +edge.getBoundingClientRect().top.toFixed(1) : null,
    codeTop: code ? +code.getBoundingClientRect().top.toFixed(1) : null,
  }
})()`)

await visit('http://localhost:5173/dev?s=01')
out['01@59'] = await run(read, ['59px'])
await shot('01-safe59')
out['01@0'] = await run(read, ['0px'])

// The dealer's board, turned into an upright phone: the box is pinned to the
// glass, so the inset must not move the middle it turns about.
await visit('http://localhost:5173/dev?s=dealer')
out.dealer = await run(`return (() => {
  document.documentElement.style.setProperty('--safe-top', '59px')
  const screen = document.querySelector('.screen')
  const box = screen.getBoundingClientRect()
  return {
    class: screen.className,
    marginTop: getComputedStyle(screen).marginTop,
    box: { top: +box.top.toFixed(1), left: +box.left.toFixed(1), width: +box.width.toFixed(1), height: +box.height.toFixed(1) },
    viewport: { w: window.innerWidth, h: window.innerHeight },
  }
})()`)
await shot('dealer-safe59')

// The screen with a marker across the inset, for the picture in the pull request.
await visit('http://localhost:5173/dev?s=04')
await run(`return (() => {
  document.documentElement.style.setProperty('--safe-top', '59px')
  const mark = document.createElement('div')
  mark.style.cssText = 'position:fixed;left:0;right:0;top:0;height:59px;outline:1px solid rgba(238,90,60,0.55);outline-offset:-1px;pointer-events:none;z-index:9'
  document.body.appendChild(mark)
  return true
})()`)
await shot('04-safe59-marked')

writeFileSync('/tmp/measure.json', JSON.stringify(out, null, 2))
await call('DELETE', `/session/${id}`)
