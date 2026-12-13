import { SELF } from 'cloudflare:test'
import { expect, test, vi } from 'vitest'
import { ORIGIN, guest, loginOptions, register } from './account'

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

test('a socket without a token is refused', async () => {
  const response = await upgrade('/api/rooms/demo/ws')
  expect(response.status).toBe(401)
  expect(response.webSocket).toBeNull()
})

test('a signed-in player reaches the room with the token in the query string', async () => {
  const { body } = await register('Alice')

  const response = await upgrade(`/api/rooms/demo/ws?token=${body.token}`)
  expect(response.status).toBe(101)

  const socket = response.webSocket
  if (socket === null) throw new Error('expected a WebSocket')
  // The contract the game engine delivers: the room, the phase, and this
  // player's own information — never another player's cards.
  expect(await firstMessage(socket)).toEqual({
    type: 'state',
    state: {
      roomId: 'demo',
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
      handName: null,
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

  const response = await upgrade(`/api/rooms/demo/ws?token=${token}`)
  expect(response.status).toBe(101)
  const socket = response.webSocket
  if (socket === null) throw new Error('expected a WebSocket')
  // Same contract as any other player: the room, the phase, and their own seat.
  expect(await firstMessage(socket)).toMatchObject({ type: 'state', state: { seat: null } })
})

test('a signed-in player reaches the room with a bearer token', async () => {
  const { body } = await register('Bob')

  const response = await upgrade('/api/rooms/demo/ws', {
    Authorization: `Bearer ${body.token}`,
  })
  expect(response.status).toBe(101)
  expect(response.webSocket).not.toBeNull()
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
