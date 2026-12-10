import { SELF } from 'cloudflare:test'
import { expect } from 'vitest'
import { ORIGIN } from './account'

/** The snapshot a room sends a player. Only the fields a test reads back are named. */
export interface WireState {
  roomId: string
  phase: string
  seat: number | null
  seats: number
  holeCards: { rank: number; suit: string }[]
  stack: number
  bet: number
  isTurn: boolean
  callAmount: number
  actionResult: unknown
}

export interface Wire {
  type: 'state' | 'error'
  code?: string
  state?: WireState
}

/** A room made the way the screen makes one: through the API, with its settings. */
export async function newRoom(
  token: string,
  settings: { smallBlind: number; bigBlind: number; seats: number },
): Promise<string> {
  const response = await SELF.fetch(`${ORIGIN}/api/rooms`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify(settings),
  })
  expect(response.status).toBe(201)
  const room = (await response.json()) as { code: string }
  return room.code
}

/** A room socket that keeps everything it is sent, so a test can read back. */
export interface Client {
  socket: WebSocket
  log: Wire[]
  send: (message: unknown) => void
}

export async function open(token: string, room: string): Promise<Client> {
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

/** The first message after `from` that matches, waiting for it to arrive. */
export async function until(
  client: Client,
  match: (message: Wire) => boolean,
  from = 0,
): Promise<Wire> {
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
