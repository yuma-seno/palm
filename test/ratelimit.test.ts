import { SELF } from 'cloudflare:test'
import { expect, test, vi } from 'vitest'
import type { Env } from '../worker/env'
import worker from '../worker/index'

const ORIGIN = 'https://example.com'

const ADDRESS = '203.0.113.7'

/** The header the edge adds: the address it saw, which a client cannot set. */
const EDGE = { 'CF-Connecting-IP': ADDRESS }

/** A limiter that answers the same way every time, and records what it was asked. */
function limiter(success: boolean) {
  return { limit: vi.fn<RateLimit['limit']>(async () => ({ success })) }
}

/** An env whose limiter is all a refused request can reach. */
function envWith(limit: ReturnType<typeof limiter>): Env {
  return { RATE_LIMITER: limit } as unknown as Env
}

function call(pathname: string, env: Env, init: RequestInit = {}) {
  // The runtime hands the Worker an incoming request, whose `cf` the edge fills
  // in; nothing here builds one, so the type is asserted rather than faked.
  const request = new Request(`${ORIGIN}${pathname}`, init) as Request<
    unknown,
    IncomingRequestCfProperties
  >
  return worker.fetch(request, env)
}

test('a caller past the per-address budget is refused, and told when to come back', async () => {
  const response = await call('/api/guest', envWith(limiter(false)), { headers: EDGE })

  expect(response.status).toBe(429)
  expect(response.headers.get('Retry-After')).toBe('60')
})

test('the address the edge saw is the key, on every API path', async () => {
  const limit = limiter(true)
  const env = envWith(limit)

  // The paths that reach a route, plus a WebSocket upgrade: the handshake is an
  // API request like any other, and a loop of them costs as much.
  await call('/api/guest', env, { headers: EDGE })
  await call('/api/stats', env, { headers: EDGE })
  await call('/api/rooms/7QF2/ws', env, { headers: { ...EDGE, Upgrade: 'websocket' } })
  await call('/api/auth/register', env, { method: 'POST', headers: EDGE })

  expect(limit.limit.mock.calls.map(([options]) => options.key)).toEqual([
    ADDRESS,
    ADDRESS,
    ADDRESS,
    ADDRESS,
  ])
})

test('the budget is spent before any route decides what the path means', async () => {
  const limit = limiter(false)
  const env = envWith(limit)

  // Each of these would be a 404, a 401 or a 200 were it allowed through.
  const paths = ['/api/guest', '/api/auth/register', '/api/rooms/7QF2/ws', '/api/nothing']
  for (const pathname of paths) {
    const response = await call(pathname, env, { method: 'POST', headers: EDGE })
    expect(response.status).toBe(429)
  }

  expect(limit.limit).toHaveBeenCalledTimes(4)
})

test('a path that is not the API spends no budget', async () => {
  const limit = limiter(false)

  const response = await call('/r/7QF2', envWith(limit), { headers: EDGE })

  expect(response.status).toBe(404)
  expect(limit.limit).not.toHaveBeenCalled()
})

test('a request that never came through the edge is not counted', async () => {
  const limit = limiter(false)

  const response = await call('/api/guest', envWith(limit))

  expect(response.status).toBe(404)
  expect(limit.limit).not.toHaveBeenCalled()
})

test('the configured binding counts one address and refuses the eleventh request', async () => {
  // The real binding, not a mock: this is the check that `wrangler.jsonc` carries
  // a rate limiter at all, and that one address may make ten requests a minute.
  const address = { 'CF-Connecting-IP': '198.51.100.9' }
  for (let attempt = 0; attempt < 10; attempt++) {
    const response = await SELF.fetch(`${ORIGIN}/api/nothing`, { headers: address })
    expect(response.status).toBe(404)
  }

  const refused = await SELF.fetch(`${ORIGIN}/api/nothing`, { headers: address })

  expect(refused.status).toBe(429)
  expect(refused.headers.get('Retry-After')).toBe('60')
})
