/**
 * The calls the app makes to its own Worker.
 *
 * The passkey flow is #11's, exactly: `options` hands the authenticator a
 * request and a signed `challengeToken`, and `verify` trades the answer for
 * `{ token, user }`. A room is created here and nowhere else; what it plays by
 * is then the room's own state, not a second copy kept on this side.
 */
import { startAuthentication, startRegistration } from '@simplewebauthn/browser'
import type { RoomMode } from '../game/engine'
import type { PlayerStats } from '../game/stats'
import type { GuestToken, Session } from './session'

export class ApiError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string) {
    super(`${status} ${code}`)
    this.status = status
    this.code = code
  }
}

type RequestOptions = Parameters<typeof startAuthentication>[0]['optionsJSON']
type CreationOptions = Parameters<typeof startRegistration>[0]['optionsJSON']

async function post(path: string, body: unknown, token?: string): Promise<Response> {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  return fetch(path, { method: 'POST', headers, body: JSON.stringify(body) })
}

/** The server's refusal, carrying the word it refused with when it gave one. */
async function failure(response: Response): Promise<ApiError> {
  const body = (await response.json().catch(() => null)) as { error?: unknown } | null
  const code = typeof body?.error === 'string' ? body.error : response.statusText
  return new ApiError(response.status, code)
}

async function challenge<T>(path: string, body: unknown): Promise<{ options: T; challengeToken: string }> {
  const response = await post(path, body)
  if (!response.ok) throw await failure(response)
  return (await response.json()) as { options: T; challengeToken: string }
}

async function verified(path: string, answer: unknown, challengeToken: string): Promise<Session> {
  const response = await post(path, { response: answer, challengeToken })
  if (!response.ok) throw await failure(response)
  return (await response.json()) as Session
}

/**
 * One screen, one operation (design 01): the passkey this device holds is the
 * sign-in, and a device that holds none registers one in the same tap.
 *
 * The browser does not say whether an authenticator has a usable passkey, so
 * asking is the only way to find out: a passkey that answers signs in, and an
 * authenticator with nothing to offer refuses. Cancelling that sheet looks the
 * same as having none, which is the one cost of putting both behind one button
 * — the next thing such a player sees is the registration prompt, and
 * cancelling again lands back on the button.
 *
 * The refusal arrives as simplewebauthn's own `WebAuthnError`, which keeps the
 * spec's `name` but is not a `DOMException`: a check against that type would
 * read as "never refused" and leave a new device with no way in.
 */
export async function continueWithPasskey(displayName?: string): Promise<Session> {
  const login = await challenge<RequestOptions>('/api/auth/login/options', {})

  let answer
  try {
    answer = await startAuthentication({ optionsJSON: login.options })
  } catch (error) {
    if (!(error instanceof Error && error.name === 'NotAllowedError')) throw error
    const registration = await challenge<CreationOptions>(
      '/api/auth/register/options',
      displayName === undefined ? {} : { displayName },
    )
    const attestation = await startRegistration({ optionsJSON: registration.options })
    return verified('/api/auth/register/verify', attestation, registration.challengeToken)
  }

  return verified('/api/auth/login/verify', answer, login.challengeToken)
}

/**
 * A token for a player with no account. The Worker signs one and writes nothing
 * down; this browser keeps it, which is what brings the guest back to the seat
 * they left when the page reloads.
 */
export async function requestGuestToken(): Promise<GuestToken> {
  const response = await post('/api/guest', {})
  if (!response.ok) throw await failure(response)
  return (await response.json()) as GuestToken
}

export interface Room {
  /** The four characters the QR carries: `/r/<code>`. */
  code: string
  smallBlind: number
  bigBlind: number
  seats: number
}

export async function createRoom(
  settings: {
    smallBlind: number
    bigBlind: number
    seats: number
    ante?: number
    /**
     * Who runs the table. Omitted: this account does, and it is handed the
     * dealer's board. `dealerless` is the phone-only room, which deals itself and
     * has no board to open.
     */
    mode?: RoomMode
  },
  token: string,
): Promise<Room> {
  const response = await post('/api/rooms', settings, token)
  if (!response.ok) throw await failure(response)
  return (await response.json()) as Room
}

/** The statistics of the account the token names, and nobody else's. */
export async function fetchStats(token: string): Promise<PlayerStats> {
  const response = await fetch('/api/stats', {
    headers: { authorization: `Bearer ${token}` },
  })
  if (!response.ok) throw await failure(response)
  return (await response.json()) as PlayerStats
}
