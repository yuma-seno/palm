/**
 * Who the Worker says is calling, once it has verified a session token.
 *
 * The header is the whole handoff to a Durable Object: a room may trust it,
 * because the Worker removes whatever the client put there and writes the
 * verified user id in its place.
 */
export const USER_ID_HEADER = 'X-User-Id'

/** The verified caller of a request that reached a room. */
export function authenticatedUserId(request: Request): string | null {
  return request.headers.get(USER_ID_HEADER)
}

/** The same request, marked with the verified caller — not whoever the client claimed to be. */
export function asAuthenticatedUser(request: Request, userId: string): Request {
  const headers = new Headers(request.headers)
  headers.delete(USER_ID_HEADER)
  headers.set(USER_ID_HEADER, userId)
  return new Request(request, { headers })
}
