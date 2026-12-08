import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server'
import type {
  AuthenticationResponseJSON,
  RegistrationResponseJSON,
} from '@simplewebauthn/server'
import type { Env } from '../env'
import { issueChallenge, issueSession, readChallenge } from './token'

const RP_NAME = 'Palm Poker'

/**
 * The home screen is one button and no name field (design 01), so a name is
 * optional here; the length limit is what keeps a name a label rather than a
 * paragraph.
 */
const MAX_DISPLAY_NAME = 24

/** What `passkey_credentials` holds, as D1 hands it back. */
interface StoredCredential {
  credential_id: string
  user_id: string
  public_key: ArrayBuffer
  counter: number
  transports: string
}

interface StoredUser {
  id: string
  display_name: string
}

/**
 * The auth API. Registering and signing in are two halves of one gesture: the
 * options call says what the authenticator should ask for, and the verify call
 * trades the signed answer for a session token. A successful verify is the only
 * response shape that matters to the client: `{ token, user }`.
 */
export async function handleAuthRequest(
  request: Request,
  env: Env,
  url: URL,
): Promise<Response> {
  switch (`${request.method} ${url.pathname}`) {
    case 'POST /api/auth/register/options':
      return registerOptions(request, env, url)
    case 'POST /api/auth/register/verify':
      return registerVerify(request, env, url)
    case 'POST /api/auth/login/options':
      return loginOptions(env, url)
    case 'POST /api/auth/login/verify':
      return loginVerify(request, env, url)
    default:
      return json({ error: 'not_found' }, 404)
  }
}

async function registerOptions(request: Request, env: Env, url: URL): Promise<Response> {
  const body = await readJson(request)
  if (body === null) return badRequest('body must be JSON')

  const given = typeof body.displayName === 'string' ? body.displayName.trim() : ''
  if (given.length > MAX_DISPLAY_NAME) {
    return badRequest(`displayName must be at most ${MAX_DISPLAY_NAME} characters`)
  }

  // Nothing is written yet: the account exists only once a passkey has answered
  // for it, and until then it lives in the signed challenge token.
  const userId = crypto.randomUUID()
  const displayName = given === '' ? `Player ${userId.slice(0, 4).toUpperCase()}` : given

  const options = await generateRegistrationOptions({
    rpName: RP_NAME,
    rpID: url.hostname,
    userID: new TextEncoder().encode(userId),
    userName: displayName,
    userDisplayName: displayName,
    attestationType: 'none',
    excludeCredentials: [],
    authenticatorSelection: {
      // A discoverable credential is what makes signing in one tap with no name:
      // the authenticator itself offers the passkey.
      residentKey: 'required',
      userVerification: 'required',
    },
  })

  return json({
    options,
    challengeToken: await issueChallenge(
      { challenge: options.challenge, user: { id: userId, displayName } },
      env.AUTH_SECRET,
    ),
  })
}

async function registerVerify(request: Request, env: Env, url: URL): Promise<Response> {
  const body = await readJson(request)
  if (body === null) return badRequest('body must be JSON')
  if (typeof body.challengeToken !== 'string') return badRequest('challengeToken is required')
  const response = asRegistrationResponse(body.response)
  if (response === null) return badRequest('response is required')

  const challenge = await readChallenge(body.challengeToken, env.AUTH_SECRET)
  if (challenge === null) return badRequest('challengeToken is invalid or expired')
  const user = challenge.user
  if (user === undefined) return badRequest('challengeToken is not a registration challenge')

  let credential
  try {
    const verification = await verifyRegistrationResponse({
      response,
      expectedChallenge: challenge.challenge,
      expectedOrigin: url.origin,
      expectedRPID: url.hostname,
    })
    if (!verification.verified) return badRequest('registration could not be verified')
    credential = verification.registrationInfo.credential
  } catch {
    return badRequest('registration could not be verified')
  }

  const existing = await env.DB.prepare(
    'SELECT user_id FROM passkey_credentials WHERE credential_id = ?',
  )
    .bind(credential.id)
    .first<{ user_id: string }>()
  if (existing !== null) return json({ error: 'passkey_already_registered' }, 409)

  const createdAt = Date.now()
  await env.DB.batch([
    env.DB.prepare('INSERT INTO users (id, display_name, created_at) VALUES (?, ?, ?)').bind(
      user.id,
      user.displayName,
      createdAt,
    ),
    env.DB.prepare(
      `INSERT INTO passkey_credentials
         (credential_id, user_id, public_key, counter, transports, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).bind(
      credential.id,
      user.id,
      credential.publicKey,
      credential.counter,
      JSON.stringify(credential.transports ?? []),
      createdAt,
    ),
  ])

  return json({ token: await issueSession(user.id, env.AUTH_SECRET), user })
}

async function loginOptions(env: Env, url: URL): Promise<Response> {
  const options = await generateAuthenticationOptions({
    rpID: url.hostname,
    // No `allowCredentials`: the passkey is discoverable, so the authenticator
    // can offer it without the player first saying who they are.
    userVerification: 'required',
  })

  return json({
    options,
    challengeToken: await issueChallenge({ challenge: options.challenge }, env.AUTH_SECRET),
  })
}

async function loginVerify(request: Request, env: Env, url: URL): Promise<Response> {
  const body = await readJson(request)
  if (body === null) return badRequest('body must be JSON')
  if (typeof body.challengeToken !== 'string') return badRequest('challengeToken is required')
  const response = asAuthenticationResponse(body.response)
  if (response === null) return badRequest('response is required')

  const challenge = await readChallenge(body.challengeToken, env.AUTH_SECRET)
  if (challenge === null) return badRequest('challengeToken is invalid or expired')

  const stored = await env.DB.prepare(
    `SELECT credential_id, user_id, public_key, counter, transports
       FROM passkey_credentials
      WHERE credential_id = ?`,
  )
    .bind(response.id)
    .first<StoredCredential>()
  if (stored === null) return badRequest('authentication could not be verified')

  const user = await env.DB.prepare('SELECT id, display_name FROM users WHERE id = ?')
    .bind(stored.user_id)
    .first<StoredUser>()
  if (user === null) return badRequest('authentication could not be verified')

  let verified
  try {
    verified = await verifyAuthenticationResponse({
      response,
      expectedChallenge: challenge.challenge,
      expectedOrigin: url.origin,
      expectedRPID: url.hostname,
      credential: {
        id: stored.credential_id,
        publicKey: new Uint8Array(stored.public_key),
        counter: stored.counter,
        transports: JSON.parse(stored.transports) as string[],
      },
    })
  } catch {
    return badRequest('authentication could not be verified')
  }
  if (!verified.verified) return badRequest('authentication could not be verified')

  // A counter that went backwards is a replayed assertion; the library refuses
  // it, and storing the new one is what keeps the next replay refused too.
  await env.DB.prepare('UPDATE passkey_credentials SET counter = ? WHERE credential_id = ?')
    .bind(verified.authenticationInfo.newCounter, stored.credential_id)
    .run()

  return json({
    token: await issueSession(user.id, env.AUTH_SECRET),
    user: { id: user.id, displayName: user.display_name },
  })
}

type JsonObject = Record<string, unknown>

/** An empty body is an empty object: the home screen sends no name at all. */
async function readJson(request: Request): Promise<JsonObject | null> {
  const text = await request.text()
  if (text.trim() === '') return {}
  try {
    const value: unknown = JSON.parse(text)
    return typeof value === 'object' && value !== null ? (value as JsonObject) : null
  } catch {
    return null
  }
}

function asRegistrationResponse(value: unknown): RegistrationResponseJSON | null {
  if (!isObject(value) || !isObject(value.response)) return null
  if (typeof value.id !== 'string' || typeof value.rawId !== 'string') return null
  return value as unknown as RegistrationResponseJSON
}

function asAuthenticationResponse(value: unknown): AuthenticationResponseJSON | null {
  if (!isObject(value) || !isObject(value.response)) return null
  if (typeof value.id !== 'string' || typeof value.rawId !== 'string') return null
  return value as unknown as AuthenticationResponseJSON
}

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null
}

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status })
}

function badRequest(error: string): Response {
  return json({ error }, 400)
}
