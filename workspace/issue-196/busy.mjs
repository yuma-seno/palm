const CDP = 9333
async function run(width) {
  const targets = await (await fetch(`http://127.0.0.1:${CDP}/json/list`)).json()
  const page = targets.find((t) => t.type === 'page')
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  let id = 0
  const waiting = new Map()
  ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); const r = waiting.get(m.id); if (r) { waiting.delete(m.id); r(m) } })
  await new Promise((r) => ws.addEventListener('open', r))
  const send = (method, params = {}) => new Promise((r) => { const n = ++id; waiting.set(n, r); ws.send(JSON.stringify({ id: n, method, params })) })
  await send('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 2, mobile: true })
  await send('Page.navigate', { url: 'http://[::1]:5173/' })
  await new Promise((r) => setTimeout(r, 2500))
  const expr = `(() => {
    const b = [...document.querySelectorAll('button')].find(x => x.textContent.includes('ログイン'))
    b.textContent = '接続しています…'
    const r = b.getBoundingClientRect()
    const w = [...document.querySelectorAll('div')].find(d => d.textContent.trim() === 'PALM POKER' && d.children.length === 0).getBoundingClientRect()
    return JSON.stringify({ width: ${width}, button: { left: +r.left.toFixed(1), right: +r.right.toFixed(1), top: +r.top.toFixed(1), bottom: +r.bottom.toFixed(1), h: +r.height.toFixed(1), centre: +((r.top+r.bottom)/2).toFixed(1) }, wordRight: +w.right.toFixed(1), overlap: +(w.right - r.left).toFixed(1) })
  })()`
  const out = await send('Runtime.evaluate', { expression: expr, returnByValue: true })
  console.log(out.result?.result?.value ?? JSON.stringify(out))
  const shot = await send('Page.captureScreenshot', { format: 'png' })
  const fs = await import('node:fs/promises')
  await fs.writeFile(`/tmp/atomaton-workspace/busy-${width}.png`, Buffer.from(shot.result.data, 'base64'))
  ws.close()
}
await run(390)
await run(320)
