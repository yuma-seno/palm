import { SELF } from 'cloudflare:test'
import { expect, test } from 'vitest'
import { ORIGIN, register } from './account'

interface Created {
  code: string
  smallBlind: number
  bigBlind: number
  seats: number
}

interface Wire {
  type: 'state' | 'dealer_state' | 'error'
  code?: string
  state?: { roomId: string; smallBlind: number; bigBlind: number }
}

function create(token: string, body: unknown): Promise<Response> {
  return SELF.fetch(`${ORIGIN}/api/rooms`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  })
}

/** The message a socket is sent the moment it opens. */
async function firstMessage(code: string, token: string): Promise<Wire> {
  const response = await SELF.fetch(`${ORIGIN}/api/rooms/${code}/ws?token=${token}`, {
    headers: { Upgrade: 'websocket' },
  })
  expect(response.status).toBe(101)
  const socket = response.webSocket
  if (socket === null) throw new Error('expected a WebSocket')
  return new Promise<Wire>((resolve) => {
    socket.addEventListener('message', (event) => resolve(JSON.parse(event.data as string) as Wire))
    socket.accept()
  })
}

test('a room is created for a signed-in player, and for nobody else', async () => {
  const anonymous = await SELF.fetch(`${ORIGIN}/api/rooms`, {
    method: 'POST',
    body: JSON.stringify({ smallBlind: 25, bigBlind: 50, seats: 6 }),
  })
  expect(anonymous.status).toBe(401)
})

test('a room is created with four characters that can be said out loud', async () => {
  const { body: session } = await register('Alice')
  const response = await create(session.token, { smallBlind: 25, bigBlind: 50, seats: 6 })
  expect(response.status).toBe(201)

  const room = (await response.json()) as Created
  expect(room.code).toMatch(/^[A-Z2-9]{4}$/)
  // The code is read across a table, so the ambiguous characters are not in it.
  expect(room.code).not.toMatch(/[01ILO]/)
  expect(room).toMatchObject({ smallBlind: 25, bigBlind: 50, seats: 6 })
})

test('the room plays the blinds it was created with, not the ones a socket asks for', async () => {
  const { body: session } = await register('Bob')
  const created = (await (
    await create(session.token, { smallBlind: 5, bigBlind: 10, seats: 4 })
  ).json()) as Created

  // Bob made the room, so the shared link is Bob's own screen: a player's state,
  // playing the blinds the room was created with.
  const first = await firstMessage(created.code, session.token)
  expect(first.type).toBe('state')
  expect(first.state).toMatchObject({ roomId: created.code, smallBlind: 5, bigBlind: 10 })
})

test('a table that cannot be played is refused', async () => {
  const { body: session } = await register('Mallory')
  for (const body of [
    { smallBlind: 50, bigBlind: 10, seats: 6 }, // a big blind below the small one
    { smallBlind: 25, bigBlind: 50, seats: 11 }, // more seats than a table has
    { smallBlind: 25, bigBlind: 50, seats: 1 }, // fewer than two players
    { smallBlind: 0, bigBlind: 50, seats: 6 }, // chips are counted in whole numbers above zero
  ]) {
    expect((await create(session.token, body)).status).toBe(400)
  }
})

test('a room is created in one of the two modes, and in no other', async () => {
  const { body: session } = await register('Dean')
  const table = { smallBlind: 25, bigBlind: 50, seats: 6 }

  // A room without a mode is a dealer's, which is what every room made before
  // the mode existed is; the other mode is asked for by name.
  for (const mode of [undefined, 'dealer', 'dealerless']) {
    const response = await create(session.token, { ...table, mode })
    expect(response.status).toBe(201)
  }

  // A third word names no table this server knows how to run.
  for (const mode of ['host', 'Dealerless', 3, true]) {
    expect((await create(session.token, { ...table, mode })).status).toBe(400)
  }
})
