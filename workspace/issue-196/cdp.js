const http = require('http')
const WebSocket = require('/home/runner/work/palm/palm/node_modules/ws')

const url = process.argv[2]
const expr = process.argv[3]

function get(path) {
  return new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port: 9222, path }, (res) => {
      let body = ''
      res.on('data', (chunk) => (body += chunk))
      res.on('end', () => resolve(JSON.parse(body)))
    }).on('error', reject)
  })
}

async function main() {
  let targets = []
  for (let i = 0; i < 60; i += 1) {
    try {
      targets = await get('/json/list')
      if (targets.some((t) => t.type === 'page' && t.url.includes(url))) break
    } catch {}
    await new Promise((r) => setTimeout(r, 250))
  }
  const page = targets.find((t) => t.type === 'page' && t.url.includes(url))
  if (!page) throw new Error('no page for ' + url)
  const socket = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((r) => socket.on('open', r))
  const id = 1
  socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true } }))
  const answer = await new Promise((r) => socket.on('message', (data) => {
    const message = JSON.parse(data.toString())
    if (message.id === id) r(message)
  }))
  console.log(JSON.stringify(answer.result, null, 2))
  socket.close()
}

main().catch((error) => {
  console.error(String(error))
  process.exit(1)
})
