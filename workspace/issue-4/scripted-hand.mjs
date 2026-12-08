// Drives one hand through the real Room Durable Object over WebSocket:
// three players join, a hand is dealt, betting runs preflop -> showdown, and
// the snapshots are checked for the contract and for card leaks.
const base = process.env.BASE ?? 'http://localhost:5173'
const room = `e2e-${Date.now()}`
const url = `${base.replace('http', 'ws')}/api/rooms/${room}/ws?sb=10&bb=20`

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const signature = (card) => `"rank":${card.rank},"suit":"${card.suit}"`
const label = (card) => `${card.rank}${card.suit}`

function connection(name) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url)
    const seen = []
    ws.addEventListener('message', (event) => seen.push(JSON.parse(event.data)))
    ws.addEventListener('error', () => reject(new Error(`${name}: socket error`)))
    ws.addEventListener('open', () =>
      resolve({
        name,
        ws,
        seen,
        send: (message) => ws.send(JSON.stringify(message)),
        state: () => [...seen].reverse().find((m) => m.type === 'state')?.state,
      }),
    )
  })
}

async function waitForAfter(client, mark, predicate, timeout = 30000) {
  const deadline = Date.now() + timeout
  for (;;) {
    const found = [...client.seen.slice(mark)].reverse().find(predicate)
    if (found !== undefined) return found
    if (Date.now() > deadline) throw new Error(`${client.name}: timed out waiting for a later message`)
    await sleep(50)
  }
}

async function waitFor(client, predicate, timeout = 30000) {
  const deadline = Date.now() + timeout
  for (;;) {
    const found = [...client.seen].reverse().find(predicate)
    if (found !== undefined) return found
    if (Date.now() > deadline) throw new Error(`${client.name}: timed out waiting`)
    await sleep(50)
  }
}

function check(condition, message) {
  if (!condition) throw new Error(`FAILED: ${message}`)
  console.log(`ok   ${message}`)
}

const CONTRACT_KEYS = [
  'actionResult',
  'bet',
  'callAmount',
  'holeCards',
  'isTurn',
  'phase',
  'roomId',
  'seat',
  'stack',
]

async function main() {
  const clients = []
  for (const seat of [0, 1, 2]) {
    const client = await connection(`seat${seat}`)
    const first = await waitFor(client, (m) => m.type === 'state')
    check(first.state.phase === 'waiting', `seat ${seat}: the first message is a state, phase waiting`)
    check(first.state.seat === null, `seat ${seat}: nobody is seated before it asks`)
    check(
      JSON.stringify(Object.keys(first.state).sort()) === JSON.stringify(CONTRACT_KEYS),
      `seat ${seat}: the snapshot carries exactly the contract's fields`,
    )
    client.send({ type: 'join', seat })
    const seated = await waitFor(client, (m) => m.type === 'state' && m.state.seat === seat)
    check(seated.state.holeCards.length === 0, `seat ${seat}: has no cards before the deal`)
    clients.push(client)
  }

  // The first hand is dealt once the table has been quiet for its delay.
  const dealt = await waitFor(clients[0], (m) => m.type === 'state' && m.state.phase === 'preflop')
  check(dealt.state.isTurn === true, 'preflop: the button acts first three-handed, so seat 0 is up')
  check(dealt.state.callAmount === 20, 'preflop: a call costs the big blind, 20')
  for (const client of clients) {
    const state = client.state()
    check(state.holeCards.length === 2, `${client.name}: dealt two cards`)
  }

  // An action out of turn changes nothing and comes back as an error.
  clients[1].send({ type: 'action', action: 'call' })
  const refused = await waitFor(clients[1], (m) => m.type === 'error')
  check(refused.code === 'not_your_turn', `out-of-turn call refused: ${refused.code}`)

  // An amount below the minimum raise is refused the same way.
  clients[0].send({ type: 'action', action: 'bet', amount: 25 })
  const smallRaise = await waitFor(clients[0], (m) => m.type === 'error' && m.code !== 'not_your_turn')
  check(smallRaise.code === 'invalid_amount', `a raise below the minimum refused: ${smallRaise.code}`)
  check(clients[0].state().bet === 0, 'the refused raise left the chips where they were')

  async function act(seat, action) {
    const marks = clients.map((client) => client.seen.length)
    clients[seat].send({ type: 'action', ...action })
    await Promise.all(
      clients.map(async (client, index) => {
        const deadline = Date.now() + 15000
        while (client.seen.length <= marks[index]) {
          if (Date.now() > deadline) throw new Error(`${client.name}: no snapshot after ${action.action}`)
          await sleep(50)
        }
      }),
    )
    return clients.map((client) => client.seen.at(-1).state)
  }

  const streets = [clients[0].state().phase]
  await act(0, { action: 'call' })
  await act(1, { action: 'call' })
  const flop = await act(2, { action: 'check' })
  streets.push(flop[0].phase)
  for (const phase of ['flop', 'turn', 'river']) {
    for (const seat of [1, 2, 0]) streets.push((await act(seat, { action: 'check' }))[0].phase)
    console.log(`     -> ${phase} betting round done, phase now "${streets.at(-1)}"`)
  }
  check(streets.includes('flop') && streets.includes('turn'), 'preflop, flop and turn all ran')
  check(clients[0].state().phase === 'showdown', `the hand reached the showdown (phase ${clients[0].state().phase})`)
  console.log(`     phases seen: ${streets.join(' -> ')}`)

  // No client was ever sent anyone else's hole cards: the three hands are
  // disjoint, and every snapshot holds at most the player's own two cards.
  const hands = clients.map((client) => client.state().holeCards)
  const flat = hands.flat().map(label)
  check(new Set(flat).size === flat.length, `the three hands are disjoint: ${hands.map((h) => h.map(label).join(' ')).join(' | ')}`)
  for (const [seat, client] of clients.entries()) {
    const foreign = hands.filter((_, index) => index !== seat).flat().map(signature)
    const snapshots = client.seen.filter((m) => m.type === 'state')
    const leaked = snapshots.some((message) => {
      const body = JSON.stringify(message.state.holeCards)
      return foreign.some((card) => body.includes(card))
    })
    check(
      !leaked && snapshots.every((message) => message.state.holeCards.length <= 2),
      `${client.name}: no other player's cards in any of its ${snapshots.length} snapshots`,
    )
  }

  // The next hand is dealt on its own after the table's delay.
  const mark = clients[0].seen.length
  const redealt = await waitForAfter(
    clients[0],
    mark,
    (m) => m.type === 'state' && m.state.phase === 'preflop',
  )
  const nextHand = redealt.state.holeCards.map(label).join(' ')
  check(nextHand !== hands[0].map(label).join(' '), `the next hand dealt itself: ${nextHand}`)

  // The room lives in storage: a fresh socket is handed the state that is there.
  const late = await connection('late')
  const lateState = await waitFor(late, (m) => m.type === 'state')
  check(lateState.state.phase === 'preflop', `a new connection is handed the current state (${lateState.state.phase})`)
  check(lateState.state.seat === null && lateState.state.holeCards.length === 0, 'a new connection is a spectator')
  late.send({ type: 'join', seat: 0 })
  const taken = await waitFor(late, (m) => m.type === 'error')
  check(taken.code === 'seat_taken', `a live seat cannot be taken twice: ${taken.code}`)

  for (const client of [...clients, late]) client.ws.close()
  console.log('\nThe whole hand ran: preflop -> flop -> turn -> river -> showdown, then the next hand dealt itself.')
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error.message)
    process.exit(1)
  },
)
