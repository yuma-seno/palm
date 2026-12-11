/**
 * Session and challenge tokens.
 *
 * A token is `base64url(payload).base64url(HMAC-SHA256(payload))`. The payload is
 * readable by anyone who holds the token; what makes it ours is the signature and
 * the expiry inside the signed payload. Nothing is stored server-side, so a token
 * past its `exp` is refused rather than found and discarded.
 */

/**
 * Thirty days. A session is not refreshed: nothing but another passkey tap puts
 * a new token in the browser, so this is how long a player who comes back the
 * next day — or the next week — is recognised without signing in again.
 *
 * An hour was the earlier choice, on the reasoning that a leaked token stops
 * working within it. That cost has not gone away: nothing can revoke a token, so
 * one that leaks now works for a month. It is paid on purpose — a token reaches a
 * chair at a table and its holder's own stats, and asking for a passkey on every
 * visit is stricter than this game needs.
 *
 * Guests ride the same lifetime and need it more: their token is the whole of who
 * they are, and no passkey can give an expired one back to them.
 */
const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60

/** Five minutes to complete Face ID / fingerprint is plenty; a day is not. */
const CHALLENGE_TTL_SECONDS = 5 * 60

const MIN_SECRET_LENGTH = 32

const encoder = new TextEncoder()

/** What a session token says once it has been verified. */
export interface Session {
  userId: string
}

/** What a challenge token carries from the options call to the verify call. */
export interface Challenge {
  challenge: string
  /** Registration only: the account the passkey being created will belong to. */
  user?: { id: string; displayName: string }
}

interface SessionClaims {
  kind: 'session'
  sub: string
  exp: number
}

interface ChallengeClaims {
  kind: 'challenge'
  ch: string
  uid?: string
  name?: string
  exp: number
}

type Claims = SessionClaims | ChallengeClaims

export async function issueSession(userId: string, secret: string): Promise<string> {
  return sign({ kind: 'session', sub: userId, exp: now() + SESSION_TTL_SECONDS }, secret)
}

export async function readSession(token: string, secret: string): Promise<Session | null> {
  const claims = await read<SessionClaims>(token, secret, 'session')
  if (claims === null || typeof claims.sub !== 'string') return null
  return { userId: claims.sub }
}

/**
 * A guest is a player with no account. Their id is signed and kept nowhere, and
 * a room treats it as it treats any other player — which is why a guest can sit
 * down, reconnect to their seat and play without a row in `users`. The prefix is
 * the whole of what marks them out, and it is what lets the one endpoint that
 * needs an account refuse a guest.
 */
const GUEST_PREFIX = 'guest:'

export function isGuest(userId: string): boolean {
  return userId.startsWith(GUEST_PREFIX)
}

/** A guest token, and when it stops working as a `Date.now()` value. */
export interface GuestToken {
  token: string
  expiresAt: number
}

/**
 * The token a player with no account plays under. It is a session token in every
 * way a room cares about — same signature, same lifetime — because the room only
 * ever sees the id the Worker verified.
 */
export async function issueGuest(secret: string): Promise<GuestToken> {
  const exp = now() + SESSION_TTL_SECONDS
  const token = await sign(
    { kind: 'session', sub: `${GUEST_PREFIX}${crypto.randomUUID()}`, exp },
    secret,
  )
  return { token, expiresAt: exp * 1000 }
}

export async function issueChallenge(challenge: Challenge, secret: string): Promise<string> {
  return sign(
    {
      kind: 'challenge',
      ch: challenge.challenge,
      uid: challenge.user?.id,
      name: challenge.user?.displayName,
      exp: now() + CHALLENGE_TTL_SECONDS,
    },
    secret,
  )
}

export async function readChallenge(token: string, secret: string): Promise<Challenge | null> {
  const claims = await read<ChallengeClaims>(token, secret, 'challenge')
  if (claims === null || typeof claims.ch !== 'string') return null
  return {
    challenge: claims.ch,
    user:
      claims.uid === undefined
        ? undefined
        : { id: claims.uid, displayName: claims.name ?? '' },
  }
}

function now(): number {
  return Math.floor(Date.now() / 1000)
}

async function sign(claims: Claims, secret: string): Promise<string> {
  const payload = toBase64url(encoder.encode(JSON.stringify(claims)))
  const signature = await crypto.subtle.sign('HMAC', await key(secret), encoder.encode(payload))
  return `${payload}.${toBase64url(new Uint8Array(signature))}`
}

/**
 * The claims, only if this token was signed by `secret`, is of `kind`, and has
 * not expired. Everything else — a bad signature, a different token type, a
 * malformed payload — is the same answer: not ours.
 */
async function read<ClaimsType extends Claims>(
  token: string,
  secret: string,
  kind: ClaimsType['kind'],
): Promise<ClaimsType | null> {
  const separator = token.indexOf('.')
  if (separator < 1 || separator === token.length - 1) return null

  const payload = token.slice(0, separator)
  const signature = fromBase64url(token.slice(separator + 1))
  if (signature === null) return null

  const valid = await crypto.subtle.verify(
    'HMAC',
    await key(secret),
    signature,
    encoder.encode(payload),
  )
  if (!valid) return null

  const decoded = fromBase64url(payload)
  if (decoded === null) return null

  let claims: ClaimsType
  try {
    claims = JSON.parse(new TextDecoder().decode(decoded)) as ClaimsType
  } catch {
    return null
  }
  if (typeof claims.exp !== 'number' || claims.exp <= now()) return null
  if (claims.kind !== kind) return null
  return claims
}

async function key(secret: string): Promise<CryptoKey> {
  if (secret.length < MIN_SECRET_LENGTH) {
    throw new Error(`AUTH_SECRET must be at least ${MIN_SECRET_LENGTH} characters`)
  }
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  )
}

function toBase64url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64url(value: string): Uint8Array | null {
  try {
    const binary = atob(value.replace(/-/g, '+').replace(/_/g, '/'))
    const bytes = new Uint8Array(binary.length)
    for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index)
    return bytes
  } catch {
    return null
  }
}
