import { env, SELF } from 'cloudflare:test'
import { expect, test, vi } from 'vitest'
import { readSession } from '../worker/auth/token'
import { ORIGIN, guest } from './account'

test('a guest is an id the Worker signs, and nothing written down', async () => {
  const { token, expiresAt } = await guest()

  const session = await readSession(token, env.AUTH_SECRET)
  expect(session?.userId).toMatch(
    /^guest:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
  )

  // No account: a room trusts the id in the token, so the token is the whole of
  // who this player is. Nothing about them reaches D1.
  const row = await env.DB.prepare('SELECT id FROM users WHERE id = ?')
    .bind(session?.userId)
    .first()
  expect(row).toBeNull()

  // The browser is told when to throw the token away, because a guest has no
  // passkey to sign in with and no other way back to a seat. A guest keeps a
  // session's month, not an hour: an hour lost their seat between hands.
  expect(expiresAt).toBeGreaterThan(Date.now() + 29 * 24 * 60 * 60 * 1000)
})

test('a guest token stops being a way in when it expires', async () => {
  vi.useFakeTimers()
  try {
    const { token } = await guest()
    vi.setSystemTime(Date.now() + 31 * 24 * 60 * 60 * 1000)
    expect(await readSession(token, env.AUTH_SECRET)).toBeNull()
  } finally {
    vi.useRealTimers()
  }
})

test('a guest can sit at a table but cannot start one', async () => {
  const { token } = await guest()

  const response = await SELF.fetch(`${ORIGIN}/api/rooms`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ smallBlind: 25, bigBlind: 50, seats: 6 }),
  })
  expect(response.status).toBe(403)
})

test('only a POST mints a guest token', async () => {
  const response = await SELF.fetch(`${ORIGIN}/api/guest`)
  expect(response.status).toBe(404)
})
