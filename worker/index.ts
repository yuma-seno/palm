import { asAuthenticatedUser } from './auth/identity'
import { handleAuthRequest } from './auth/routes'
import { readSession } from './auth/token'
import type { Env } from './env'
import { Room } from './room'

export { Room }

const ROOM_SOCKET = /^\/api\/rooms\/([^/]+)\/ws$/

export default {
  async fetch(request, env) {
    const url = new URL(request.url)

    if (url.pathname.startsWith('/api/auth/')) {
      return handleAuthRequest(request, env, url)
    }

    const roomId = roomIdFromPath(url.pathname)
    if (roomId === undefined) {
      return new Response('Not found', { status: 404 })
    }

    const token = bearerToken(request) ?? url.searchParams.get('token')
    const session = token === null ? null : await readSession(token, env.AUTH_SECRET)
    if (session === null) {
      return new Response('Unauthorized', { status: 401 })
    }

    return env.ROOM.getByName(roomId).fetch(asAuthenticatedUser(request, session.userId))
  },
} satisfies ExportedHandler<Env>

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
