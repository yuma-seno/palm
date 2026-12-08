import { asAuthenticatedUser } from './auth/identity'
import { handleAuthRequest } from './auth/routes'
import { readSession, type Session } from './auth/token'
import type { Env } from './env'
import { Room } from './room'
import { createRoom } from './rooms'

export { Room }

const ROOM_SOCKET = /^\/api\/rooms\/([^/]+)\/ws$/

/** What the request is for: a room being created, or one being joined. */
type Target = { kind: 'create' } | { kind: 'room'; id: string }

export default {
  async fetch(request, env) {
    const url = new URL(request.url)

    if (url.pathname.startsWith('/api/auth/')) {
      return handleAuthRequest(request, env, url)
    }

    // The path decides first: an address nobody meant is a 404 whether or not it
    // carried a token.
    const target = targetOf(request, url)
    if (target === null) return new Response('Not found', { status: 404 })

    const session = await sessionOf(request, env)
    if (session === null) return new Response('Unauthorized', { status: 401 })

    if (target.kind === 'create') return createRoom(request, env)
    return env.ROOM.getByName(target.id).fetch(asAuthenticatedUser(request, session.userId))
  },
} satisfies ExportedHandler<Env>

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
