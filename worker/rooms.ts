import { cryptoRandom } from '../game/cards'
import {
  DEFAULT_BIG_BLIND,
  DEFAULT_SMALL_BLIND,
  MAX_SEATS,
  MIN_PLAYERS,
} from '../game/engine'
import type { Env } from './env'
import type { RoomSettings } from './room'

/**
 * The four characters a room is called by: #6's design 02 prints the code beside
 * the QR, so it is short enough to say across a table, and the alphabet leaves
 * out the characters a person reads aloud wrong (0/O, 1/I/L).
 */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const CODE_LENGTH = 4

/** A collision is a room already at that name, and each one costs an attempt. */
const CODE_ATTEMPTS = 8

export function newRoomCode(): string {
  let code = ''
  for (let index = 0; index < CODE_LENGTH; index += 1) {
    code += ALPHABET[cryptoRandom(ALPHABET.length)]
  }
  return code
}

/**
 * Create a room, and answer with its code and the settings it will play by. The
 * room decides whether the code was free: this asks the Durable Object to take
 * the settings, and a name already in use refuses, so the next code is tried
 * instead of a live table's blinds being overwritten under its players.
 *
 * `dealer` is the verified creator, taken from the request's session rather than
 * from its body: the one who made the room is the one who deals at it. A request
 * that asks for a dealerless table names the creator all the same — `createGame`
 * keeps no dealer for that mode — because making the room is still the account's.
 */
export async function createRoom(
  request: Request,
  env: Env,
  dealer: string,
): Promise<Response> {
  const table = readSettings(await readJson(request))
  if (table === null) return Response.json({ error: 'invalid_settings' }, { status: 400 })
  const settings: RoomSettings = { ...table, dealer }

  for (let attempt = 0; attempt < CODE_ATTEMPTS; attempt += 1) {
    const code = newRoomCode()
    const created = await env.ROOM.getByName(code).fetch(
      new Request('https://room/init', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(settings),
      }),
    )
    if (created.ok) return created
    // Anything but a taken name is a room failing to start, not a collision.
    if (created.status !== 409) {
      return Response.json({ error: 'room_not_created' }, { status: 502 })
    }
  }
  return Response.json({ error: 'no_room_code' }, { status: 503 })
}

/** The table a create request asks for, or null when it names one we cannot play. */
function readSettings(body: Record<string, unknown> | null): RoomSettings | null {
  if (body === null) return null
  const smallBlind = body.smallBlind ?? DEFAULT_SMALL_BLIND
  const bigBlind = body.bigBlind ?? DEFAULT_BIG_BLIND
  const seats = body.seats ?? MAX_SEATS
  const ante = body.ante ?? 0
  const mode = body.mode ?? 'dealer'
  if (!positiveInteger(smallBlind) || !positiveInteger(bigBlind)) return null
  if (bigBlind < smallBlind) return null
  if (!positiveInteger(seats) || seats < MIN_PLAYERS || seats > MAX_SEATS) return null
  // An ante is chips like any other: a whole positive number, or none at all.
  if (ante !== 0 && !positiveInteger(ante)) return null
  // The two ways a table is run are the ones the room knows how to be: it has no
  // meaning for a third, and guessing one would create a table nobody asked for.
  if (mode !== 'dealer' && mode !== 'dealerless') return null
  return { smallBlind, bigBlind, seats, ante, mode }
}

function positiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0
}

async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  const text = await request.text()
  if (text.trim() === '') return {}
  try {
    const value: unknown = JSON.parse(text)
    return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null
  } catch {
    return null
  }
}
