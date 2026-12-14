import { env, runInDurableObject, SELF } from 'cloudflare:test'
import { expect, test, vi } from 'vitest'
import { MAX_SOCKETS } from '../worker/room'
import { ORIGIN, guest, loginOptions, register } from './account'
import { newRoom } from './table'

async function upgrade(path: string, headers: Record<string, string> = {}): Promise<Response> {
  return SELF.fetch(`${ORIGIN}${path}`, { headers: { Upgrade: 'websocket', ...headers } })
}

/** The `state` message every room sends the moment a socket opens. */
function firstMessage(socket: WebSocket): Promise<unknown> {
  return new Promise((resolve) => {
    socket.addEventListener('message', (event) => resolve(JSON.parse(event.data as string)))
    socket.accept()
  })
}

/**
 * A room for the sockets below to reach. A code nobody made is refused, so a
 * connection comes with one: this is the table the handshake tests are let into.
 */
async function madeRoom(): Promise<string> {
  const host = await register('Host')
  return newRoom(host.body.token, {
    smallBlind: 10,
    bigBlind: 20,
    seats: 10,
    mode: 'dealerless',
  })
}

test('a socket without a token is refused', async () => {
  const response = await upgrade('/api/rooms/demo/ws')
  expect(response.status).toBe(401)
  expect(response.webSocket).toBeNull()
})

test('a socket to a code nobody made is refused, and nothing is kept for it', async () => {
  const { token } = await guest()

  const response = await upgrade(`/api/rooms/ZZZZ/ws?token=${token}`)
  expect(response.status).toBe(404)
  expect(response.webSocket).toBeNull()
  expect(await response.text()).toBe('room_not_found')

  // What a table nobody sits at would cost is what it keeps: a refused handshake
  // writes none of it and arms no clock behind it, so the code stays free.
  const kept = await runInDurableObject(env.ROOM.getByName('ZZZZ'), async (_room, state) => ({
    keys: [...(await state.storage.list()).keys()],
    alarm: await state.storage.getAlarm(),
  }))
  expect(kept).toEqual({ keys: [], alarm: null })
})

test('a signed-in player reaches the room with the token in the query string', async () => {
  const { body } = await register('Alice')
  const code = await madeRoom()

  const response = await upgrade(`/api/rooms/${code}/ws?token=${body.token}`)
  expect(response.status).toBe(101)

  const socket = response.webSocket
  if (socket === null) throw new Error('expected a WebSocket')
  // The contract the game engine delivers: the room, the phase, and this
  // player's own information — never another player's cards.
  expect(await firstMessage(socket)).toEqual({
    type: 'state',
    state: {
      roomId: code,
      phase: 'waiting',
      seat: null,
      hand: 0,
      seats: 10,
      taken: [false, false, false, false, false, false, false, false, false, false],
      hasDealer: false,
      dealer: null,
      holeCards: [],
      community: [],
      stack: 0,
      bet: 0,
      pot: 0,
      currentBet: 0,
      isTurn: false,
      toAct: null,
      callAmount: 0,
      minBet: 0,
      smallBlind: 10,
      bigBlind: 20,
      ante: 0,
      post: null,
      actionResult: null,
      handCategory: null,
      wentToShowdown: false,
      delta: 0,
      won: 0,
      away: false,
      waitingForBigBlind: false,
      canAway: false,
      busted: false,
      moveTo: null,
      nextDeal: null,
      showdown: null,
    },
  })
})

test('a guest with no account reaches the room with the token in the query string', async () => {
  const { token } = await guest()
  const code = await madeRoom()

  const response = await upgrade(`/api/rooms/${code}/ws?token=${token}`)
  expect(response.status).toBe(101)
  const socket = response.webSocket
  if (socket === null) throw new Error('expected a WebSocket')
  // Same contract as any other player: the room, the phase, and their own seat.
  expect(await firstMessage(socket)).toMatchObject({ type: 'state', state: { seat: null } })
})

test('a signed-in player reaches the room with a bearer token', async () => {
  const { body } = await register('Bob')
  const code = await madeRoom()

  const response = await upgrade(`/api/rooms/${code}/ws`, {
    Authorization: `Bearer ${body.token}`,
  })
  expect(response.status).toBe(101)
  expect(response.webSocket).not.toBeNull()
})

test('a room holds only so many sockets, and the next handshake is refused', async () => {
  const { token } = await guest()
  const code = await madeRoom()

  const held: WebSocket[] = []
  let refusal: Response | null = null
  for (let attempt = 0; attempt <= MAX_SOCKETS; attempt += 1) {
    const response = await upgrade(`/api/rooms/${code}/ws?token=${token}`)
    if (response.status !== 101) {
      refusal = response
      break
    }
    const socket = response.webSocket
    if (socket === null) throw new Error('expected a WebSocket')
    // A client that keeps its end open, as a phone does: the room counts the
    // sockets it holds, whether or not anybody is sitting behind them.
    socket.accept()
    held.push(socket)
  }

  expect(held).toHaveLength(MAX_SOCKETS)
  expect(refusal?.status).toBe(429)
  expect(await refusal?.text()).toBe('too_many_connections')
})

test('a forged token is refused', async () => {
  const { body } = await register('Mallory')
  // Same shape, different signature bytes: the last four characters carry three
  // whole bytes of the MAC, so this cannot decode to the same signature.
  const forged = `${body.token.slice(0, -4)}AAAA`

  const response = await upgrade(`/api/rooms/demo/ws?token=${forged}`)
  expect(response.status).toBe(401)
})

test('an expired token is refused', async () => {
  const { body } = await register('Dave')

  vi.useFakeTimers()
  try {
    vi.setSystemTime(Date.now() + 31 * 24 * 60 * 60 * 1000)
    const response = await upgrade(`/api/rooms/demo/ws?token=${body.token}`)
    expect(response.status).toBe(401)
  } finally {
    vi.useRealTimers()
  }
})

test('a login challenge is not a session token', async () => {
  const { challengeToken } = await loginOptions()
  const response = await upgrade(`/api/rooms/demo/ws?token=${challengeToken}`)
  expect(response.status).toBe(401)
})
