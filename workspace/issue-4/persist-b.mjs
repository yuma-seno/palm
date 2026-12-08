// Step 2 of two: with the dev server restarted, the room must come back from
// its storage — the same phase, the same stack and the same two cards.
import { readFileSync } from 'node:fs'

const record = JSON.parse(readFileSync('/tmp/atomaton-workspace/persist-record.json', 'utf8'))
const base = (process.env.BASE ?? 'http://localhost:5173').replace('http', 'ws')
const url = `${base}/api/rooms/persist-check/ws`
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const ws = new WebSocket(url)
const seen = []
ws.addEventListener('message', (event) => seen.push(JSON.parse(event.data)))
await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve)
  ws.addEventListener('error', reject)
})

async function waitFor(predicate, timeout = 15000) {
  const deadline = Date.now() + timeout
  for (;;) {
    const found = [...seen].reverse().find(predicate)
    if (found !== undefined) return found
    if (Date.now() > deadline) throw new Error('timed out')
    await sleep(50)
  }
}

const first = await waitFor((m) => m.type === 'state')
console.log(`phase after restart: ${first.state.phase}`)
if (first.state.phase !== record.phase) throw new Error('FAILED: the phase did not come back')

ws.send(JSON.stringify({ type: 'join', seat: 0 }))
const rejoined = await waitFor((m) => m.type === 'state' && m.state.seat === 0)
const hole = JSON.stringify(rejoined.state.holeCards)
console.log(`hole cards after restart: ${hole}`)
if (hole !== JSON.stringify(record.seat0.hole)) throw new Error('FAILED: the hole cards did not come back')
if (rejoined.state.stack !== record.seat0.stack) throw new Error('FAILED: the stack did not come back')
if (rejoined.state.bet !== record.seat0.bet) throw new Error('FAILED: the bet did not come back')
console.log('ok   the room was rebuilt from storage after the restart')
ws.close()
process.exit(0)
