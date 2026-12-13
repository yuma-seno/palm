import { asAuthenticatedUser } from './auth/identity'
import { handleAuthRequest } from './auth/routes'
import { isGuest, issueGuest, readSession, type Session } from './auth/token'
import type { Env } from './env'
import { Room } from './room'
import { createRoom } from './rooms'
import { readStats } from './stats'

export { Room }

const ROOM_SOCKET = /^\/api\/rooms\/([^/]+)\/ws$/

/** What the request is for: a room being created, or one being joined. */
type Target = { kind: 'create' } | { kind: 'room'; id: string }

export default {
  async fetch(request, env) {
    const url = new URL(request.url)

    // Ahead of every route: what a scripted loop costs is the request itself, so
    // an over-limit caller must not reach D1 or a room to be expensive.
    if (url.pathname.startsWith('/api/')) {
      const refused = await overLimit(request, env)
      if (refused !== null) return refused
    }

    if (url.pathname.startsWith('/api/auth/')) {
      return handleAuthRequest(request, env, url)
    }

    // A player's record is their own: the token names the account, and the query
    // reads nothing but that account's rows.
    if (request.method === 'GET' && url.pathname === '/api/stats') {
      const session = await sessionOf(request, env)
      if (session === null) return new Response('Unauthorized', { status: 401 })
      return Response.json(await readStats(env.DB, session.userId))
    }

    // A guest is a player with no account: a token signed here is the whole of
    // who they are, and nothing about them is written down. That is what makes
    // the QR on a friend's phone enough to sit down with.
    if (request.method === 'POST' && url.pathname === '/api/guest') {
      return Response.json(await issueGuest(env.AUTH_SECRET))
    }

    // The path decides first: an address nobody meant is a 404 whether or not it
    // carried a token.
    const target = targetOf(request, url)
    if (target === null) return new Response('Not found', { status: 404 })

    const session = await sessionOf(request, env)
    if (session === null) return new Response('Unauthorized', { status: 401 })

    // A guest sits at somebody else's table, but a room — and the four
    // characters that name it — belongs to an account. The app sends a
    // signed-out visitor to sign in instead, so only a hand-made request lands
    // here.
    if (target.kind === 'create' && isGuest(session.userId)) {
      return new Response('Forbidden', { status: 403 })
    }

    if (target.kind === 'create') return createRoom(request, env, session.userId)
    return env.ROOM.getByName(target.id).fetch(asAuthenticatedUser(request, session.userId))
  },
} satisfies ExportedHandler<Env>

/** The window the binding counts over, so a refused caller is told how long to wait. */
const RETRY_AFTER = '60'

/**
 * The 429 for a caller past their per-IP budget, or `null` to let the request on.
 *
 * `CF-Connecting-IP` is the address the edge saw, and a client cannot set it, so it
 * is the key. A request carrying none never came through the edge, and is let
 * through rather than counted under one shared key: the budget belongs to an
 * address, and one key would spend it for every caller at once.
 */
async function overLimit(request: Request, env: Env): Promise<Response | null> {
  const key = request.headers.get('CF-Connecting-IP')
  if (key === null) return null
  const { success } = await env.RATE_LIMITER.limit({ key })
  if (success) return null
  return new Response('Too many requests', {
    status: 429,
    headers: { 'Retry-After': RETRY_AFTER },
  })
}

function targetOf(request: Request, url: URL): Target | null {
  if (request.method === 'POST' && url.pathname === '/api/rooms') return { kind: 'create' }
  const id = roomIdFromPath(url.pathname)
  return id === undefined ? null : { kind: 'room', id }
}

/** The verified caller, from the token the request carries. */
async function sessionOf(request: Request, env: Env): Promise<Session | null> {
  const url = new URL(request.url)
  const token = bearerToken(request) ?? url.searchParams.get('token')
  return token === null ? null : readSession(token, env.AUTH_SECRET)
}

/** A malformed escape (`/api/rooms/%E0%A4%A/ws`) is a path nobody meant, not a server error. */
function roomIdFromPath(pathname: string): string | undefined {
  const roomId = ROOM_SOCKET.exec(pathname)?.[1]
  if (roomId === undefined) return undefined
  try {
    return decodeURIComponent(roomId)
  } catch {
    return undefined
  }
}

/**
 * The token rides in the query string or as a bearer token. The query string is
 * the one every client can use: the browser's WebSocket API cannot set request
 * headers on the handshake.
 */
function bearerToken(request: Request): string | null {
  const header = request.headers.get('Authorization')
  if (header === null) return null
  return /^Bearer\s+(\S+)$/i.exec(header)?.[1] ?? null
}
