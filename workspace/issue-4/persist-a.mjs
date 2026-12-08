// Step 1 of two: seat two players in a room and record what they were dealt,
// so a restarted dev server (an evicted object, from the object's point of
// view) can be checked against it.
import { writeFileSync } from 'node:fs'

const base = (process.env.BASE ?? 'http://localhost:5173').replace('http', 'ws')
const url = `${base}/api/rooms/persist-check/ws`
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function connect() {
  const ws = new WebSocket(url)
  const seen = []
  ws.addEventListener('message', (event) => seen.push(JSON.parse(event.data)))
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve)
    ws.addEventListener('error', reject)
  })
  return { ws, seen, send: (m) => ws.send(JSON.stringify(m)) }
}

async function waitFor(client, predicate, timeout = 30000) {
  const deadline = Date.now() + timeout
  for (;;) {
    const found = [...client.seen].reverse().find(predicate)
    if (found !== undefined) return found
    if (Date.now() > deadline) throw new Error('timed out')
    await sleep(50)
  }
}

const one = await connect()
await waitFor(one, (m) => m.type === 'state')
one.send({ type: 'join', seat: 0 })
const two = await connect()
await waitFor(two, (m) => m.type === 'state')
two.send({ type: 'join', seat: 1 })

const dealt = await waitFor(one, (m) => m.type === 'state' && m.state.phase === 'preflop')
const record = {
  phase: dealt.state.phase,
  seat0: { hole: dealt.state.holeCards, stack: dealt.state.stack, bet: dealt.state.bet },
  seat1: { stack: (await waitFor(two, (m) => m.type === 'state' && m.state.phase === 'preflop')).state.stack },
}
writeFileSync('/tmp/atomaton-workspace/persist-record.json', JSON.stringify(record, null, 2))
console.log(JSON.stringify(record))
one.ws.close()
two.ws.close()
process.exit(0)
