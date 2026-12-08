import { SELF } from 'cloudflare:test'
import { expect, test } from 'vitest'
import { asAuthenticatedUser, authenticatedUserId } from '../worker/auth/identity'

const ORIGIN = 'https://example.com'

test('a room path with a malformed escape is a 404, not a 500', async () => {
  const response = await SELF.fetch(`${ORIGIN}/api/rooms/%E0%A4%A/ws`, {
    headers: { Upgrade: 'websocket' },
  })
  expect(response.status).toBe(404)
})

test('anything that is not a room socket is a 404', async () => {
  for (const path of ['/api/rooms/demo', '/api/rooms/demo/ws/extra', '/api/nothing']) {
    const response = await SELF.fetch(`${ORIGIN}${path}`)
    expect(response.status).toBe(404)
  }
})

test('an unknown auth route is a 404', async () => {
  const response = await SELF.fetch(`${ORIGIN}/api/auth/register`, { method: 'POST' })
  expect(response.status).toBe(404)
})

test('a forwarded request carries the verified caller, not the client claim', () => {
  const request = new Request(`${ORIGIN}/api/rooms/demo/ws`, {
    headers: { Upgrade: 'websocket', 'X-User-Id': 'someone-else' },
  })

  const forwarded = asAuthenticatedUser(request, 'user-1')

  expect(authenticatedUserId(forwarded)).toBe('user-1')
  expect(forwarded.headers.get('Upgrade')).toBe('websocket')
})
