import { env, SELF } from 'cloudflare:test'
import { expect } from 'vitest'
import type { NextDeal, RoomMode } from '../game/engine'
import type { RoomSettings } from '../worker/room'
import { ORIGIN } from './account'

/** The snapshot a room sends a player. Only the fields a test reads back are named. */
export interface WireState {
  roomId: string
  phase: string
  seat: number | null
  seats: number
  /** The hand the room has dealt to: the result screen and the one after it differ here. */
  hand: number
  holeCards: { rank: number; suit: string }[]
  /** The board as far as it has been opened — public, so every seat has it. */
  community: { rank: number; suit: string }[]
  stack: number
  bet: number
  isTurn: boolean
  callAmount: number
  actionResult: unknown
  /** Whether this player has stepped away: the seat is held, the hands are not dealt to it. */
  away: boolean
  /** Come back to the seat, and the big blind has not reached it: dealt nothing until it does. */
  waitingForBigBlind: boolean
  /** Whether the seat is one this player may step away from now. */
  canAway: boolean
  /**
   * Whether this seat has been cleaned out and is choosing between buying back in
   * and giving the seat up. The seat is held either way, and is dealt nothing.
   */
  busted: boolean
  /** The seat this player asked to move to, waiting for the next deal; null when nothing is. */
  moveTo: number | null
  /**
   * Whether this seat may deal by hand: the first hand of a room with no dealer,
   * and the hand a showdown left standing (the winning seat's). Nothing else is a
   * seat's — the room opens every street itself.
   */
  dealer: { canDeal: boolean } | null
  /** Whether the room is run by a dealer: false for the table that deals itself. */
  hasDealer: boolean
  /** The room's own wait to the hand it deals itself, or null when a person starts it. */
  nextDeal: NextDeal | null
  /** What the hand paid this seat, and what it did to the stack: held until the result is read. */
  won: number
  delta: number
  /** The hand this seat turned up, as its category, once the table has read it. */
  handCategory: number | null
  /**
   * The open sequence the settled hand is running, with the room's clock on it.
   * Null between hands and for a hand a fold settled.
   */
  showdown: {
    since: number
    openAt: number
    resultSince: number | null
    resultAt: number | null
    /** Which seats have turned their hand up, and which have given it up. */
    opened: boolean[]
    mucked: boolean[]
    canOpen: boolean
    canMuck: boolean
    first: boolean
    revealed: boolean
  } | null
}

/**
 * The messages a player's socket receives: one shape carrying every field any of
 * them may hold, so a test that waits for one type reads the fields of that type.
 */
export interface Wire {
  type: 'state' | 'error' | 'room_closed' | 'move' | 'move_applied' | 'move_cancelled'
  code?: string
  state?: WireState
  /** What a move the player asked for became: made now, or waiting for the deal. */
  status?: 'applied' | 'pending'
  /** The seat a move was asked from. */
  from?: number
  /** The seat a move was asked for. */
  to?: number
}

/**
 * The snapshot the room sends its dealer. It is the whole table — the board as
 * far as it has been opened, and the chips in front of each seat — and never a
 * hand before the showdown names one.
 */
export interface DealerWireState {
  roomId: string
  phase: string
  seats: number
  hand: number
  button: number | null
  community: { rank: number; suit: string }[]
  awaitingReveal: boolean
  currentBet: number
  lastRaise: number
  pots: { amount: number; seats: number[]; winners: number[] }[]
  smallBlind: number
  bigBlind: number
  canDeal: boolean
  wentToShowdown: boolean
  players: {
    seat: number
    stack: number
    bet: number
    totalBet: number
    inHand: boolean
    folded: boolean
    allIn: boolean
    result: { action: string; amount: number } | null
    handCategory: number | null
  }[]
}

/** The messages the dealer's socket receives. */
export interface DealerWire {
  type: 'dealer_state' | 'error' | 'room_closed'
  code?: string
  state?: DealerWireState
}

/** A room made the way the screen makes one: through the API, with its settings. */
export async function newRoom(
  token: string,
  settings: { smallBlind: number; bigBlind: number; seats: number; mode?: RoomMode },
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

/**
 * A room at the code the test names. The API picks the code, so a test that opens
 * several sockets to one table wants a name it can say: this hands the room its
 * settings the way `createRoom` does, with the `/init` request.
 *
 * A socket to a code nobody made is refused (#280), so a test that wants a table
 * has to make one. What it makes is the table a test plays at by hand: dealerless,
 * with the default blinds and every seat.
 */
export async function roomAt(
  code: string,
  settings: Partial<RoomSettings> = {},
): Promise<string> {
  const response = await env.ROOM.getByName(code).fetch(
    new Request('https://room/init', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ mode: 'dealerless', ...settings }),
    }),
  )
  expect(response.status).toBe(201)
  return code
}

/**
 * A room socket that keeps everything it is sent, so a test can read back. What
 * arrives is decided by the connection: a player is sent `state`, and a
 * connection that asks for `view=dealer` is sent the table — as long as its
 * account is the room's dealer. Without the argument the connection is a
 * player's, whatever account it carries.
 */
export interface Client<M = Wire> {
  socket: WebSocket
  log: M[]
  send: (message: unknown) => void
}

export async function open<M = Wire>(
  token: string,
  room: string,
  view?: 'dealer',
): Promise<Client<M>> {
  const url = new URL(`${ORIGIN}/api/rooms/${room}/ws`)
  url.searchParams.set('token', token)
  if (view !== undefined) url.searchParams.set('view', view)
  const response = await SELF.fetch(url.toString(), {
    headers: { Upgrade: 'websocket' },
  })
  expect(response.status).toBe(101)
  const socket = response.webSocket
  if (socket === null) throw new Error('expected a WebSocket')

  const log: M[] = []
  socket.addEventListener('message', (event) => {
    log.push(JSON.parse(event.data as string) as M)
  })
  socket.accept()
  return { socket, log, send: (message: unknown) => socket.send(JSON.stringify(message)) }
}

/** How long a named wait is given before it reports what the room sent instead. */
const UNTIL_LIMIT_MS = 10_000

/**
 * The first message after `from` that matches, waiting for it to arrive.
 *
 * `what` names the wait, and turns waiting forever into failing: a room that never
 * sends the message is a bug, and the test's own timeout reports the test rather
 * than what the room did. The last message the client got is what says it.
 */
export async function until<M>(
  client: Client<M>,
  match: (message: M) => boolean,
  from = 0,
  what?: string,
): Promise<M> {
  const deadline = what === undefined ? Number.POSITIVE_INFINITY : Date.now() + UNTIL_LIMIT_MS
  let cursor = from
  for (;;) {
    while (cursor < client.log.length) {
      const message = client.log[cursor]
      cursor += 1
      if (match(message)) return message
    }
    if (Date.now() > deadline) {
      const last = client.log.at(-1)
      throw new Error(`waiting for ${what}: the last message was ${JSON.stringify(last ?? null)}`)
    }
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}
