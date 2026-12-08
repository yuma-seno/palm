import { SELF } from 'cloudflare:test'
import { expect, test } from 'vitest'
import { ORIGIN, register } from './account'

interface Card {
  rank: number
  suit: string
}

interface WireState {
  roomId: string
  phase: string
  seat: number | null
  holeCards: Card[]
  stack: number
  bet: number
  isTurn: boolean
  callAmount: number
  actionResult: unknown
}

interface Wire {
  type: 'state' | 'error'
  code?: string
  state?: WireState
}

/** A room socket that keeps everything it is sent, so a test can read back. */
async function open(token: string, room: string) {
  const response = await SELF.fetch(`${ORIGIN}/api/rooms/${room}/ws?token=${token}`, {
    headers: { Upgrade: 'websocket' },
  })
  expect(response.status).toBe(101)
  const socket = response.webSocket
  if (socket === null) throw new Error('expected a WebSocket')

  const log: Wire[] = []
  socket.addEventListener('message', (event) => {
    log.push(JSON.parse(event.data as string) as Wire)
  })
  socket.accept()
  return { socket, log, send: (message: unknown) => socket.send(JSON.stringify(message)) }
}

type Client = Awaited<ReturnType<typeof open>>

/** The first message after `from` that matches, waiting for it to arrive. */
async function until(client: Client, match: (message: Wire) => boolean, from = 0): Promise<Wire> {
  let cursor = from
  for (;;) {
    while (cursor < client.log.length) {
      const message = client.log[cursor]
      cursor += 1
      if (match(message)) return message
    }
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}

/** Send an action and hand back the snapshot the room answered with. */
async function act(client: Client, action: Record<string, unknown>): Promise<WireState> {
  const mark = client.log.length
  client.send({ type: 'action', ...action })
  const answer = await until(client, (message) => message.type !== undefined, mark)
  if (answer.type === 'error') throw new Error(`${String(action.action)}: ${answer.code}`)
  return answer.state as WireState
}

/** Long enough for the close of a socket to be seen by the object. */
const settled = () => new Promise((resolve) => setTimeout(resolve, 50))

test('a seat holding chips belongs to the player in it, not to whoever asks next', async () => {
  const alice = await register('Alice')
  const bob = await register('Bob')

  const owner = await open(alice.body.token, 'seats')
  expect((await until(owner, () => true)).state?.seat).toBeNull()
  owner.send({ type: 'join', seat: 3 })
  expect((await until(owner, (m) => m.state?.seat === 3)).state).toMatchObject({ holeCards: [] })

  // A closed socket leaves the seat behind. That must not hand the cards in it
  // to the next person who asks for the same seat.
  owner.socket.close()
  await settled()

  const intruder = await open(bob.body.token, 'seats')
  await until(intruder, (m) => m.type === 'state')
  intruder.send({ type: 'join', seat: 3 })
  expect(await until(intruder, (m) => m.type !== 'state')).toEqual({
    type: 'error',
    code: 'seat_taken',
  })

  // The player who holds it comes back on a new socket and lands on the seat.
  const again = await open(alice.body.token, 'seats')
  expect((await until(again, () => true)).state).toMatchObject({ seat: 3 })
})

test(
  'a hand is dealt by the room itself and plays through to the showdown',
  async () => {
    const alice = await register('Alice')
    const bob = await register('Bob')

    const table: Client[] = []
    for (const [seat, account] of [alice, bob].entries()) {
      const client = await open(account.body.token, 'hand')
      await until(client, (m) => m.type === 'state')
      client.send({ type: 'join', seat })
      await until(client, (m) => m.state?.seat === seat)
      table.push(client)
    }

    // Nothing here asks for a deal: the room deals on its own alarm once it has
    // been quiet for a moment, and this waits for that.
    const dealt = await until(table[0], (m) => m.state?.phase === 'preflop')
    expect(dealt.state?.isTurn).toBe(true)
    // Heads-up the button is the small blind, so it owes the other 10 to call.
    expect(dealt.state?.callAmount).toBe(10)

    const hands = [] as Card[][]
    for (const client of table) {
      const state = await until(client, (m) => m.state?.phase === 'preflop')
      expect(state.state?.holeCards).toHaveLength(2)
      hands.push(state.state?.holeCards as Card[])
    }
    const dealtCards = hands.flat().map((card) => `${card.rank}${card.suit}`)
    expect(new Set(dealtCards).size).toBe(dealtCards.length)

    // Heads-up: the button is the small blind and acts first before the flop,
    // and the other player is first after it.
    expect(await act(table[0], { action: 'call' })).toMatchObject({ phase: 'preflop' })
    // The big blind takes its option, which closes preflop, and from then on the
    // player left of the button acts first on every street.
    expect((await act(table[1], { action: 'check' })).phase).toBe('flop')
    const streets = ['flop', 'turn', 'river'] as const
    for (const [index, phase] of streets.entries()) {
      expect((await act(table[1], { action: 'check' })).phase).toBe(phase)
      const closed = streets[index + 1] ?? 'showdown'
      expect((await act(table[0], { action: 'check' })).phase).toBe(closed)
    }

    // Neither player was ever sent the other's cards.
    for (const [seat, client] of table.entries()) {
      const foreign = hands
        .filter((_, other) => other !== seat)
        .flat()
        .map((card) => `"rank":${card.rank},"suit":"${card.suit}"`)
      for (const message of client.log) {
        if (message.type !== 'state') continue
        const body = JSON.stringify(message.state?.holeCards)
        for (const signature of foreign) expect(body).not.toContain(signature)
      }
    }
  },
  30000,
)

test('a taken seat is refused, and the next one round the table is taken instead', async () => {
  const alice = await register('Alice')
  const bob = await register('Bob')

  const first = await open(alice.body.token, 'fallback')
  await until(first, (m) => m.type === 'state')
  first.send({ type: 'join', seat: 0 })
  await until(first, (m) => m.state?.seat === 0)

  const second = await open(bob.body.token, 'fallback')
  await until(second, (m) => m.type === 'state')
  second.send({ type: 'join', seat: 0 })
  // The word the screen acts on: it is the wire's, and it means "try the next".
  expect(await until(second, (m) => m.type !== 'state')).toEqual({
    type: 'error',
    code: 'seat_taken',
  })

  second.send({ type: 'join', seat: 1 })
  expect((await until(second, (m) => m.state?.seat === 1)).state).toMatchObject({ seat: 1 })
})
