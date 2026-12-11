import { env } from 'cloudflare:test'
import { expect, test, vi } from 'vitest'
import { issueChallenge, issueSession, readChallenge, readSession } from '../worker/auth/token'
import { base64urlToBytes, bytesToBase64url } from './authenticator'

const SECRET = env.AUTH_SECRET
/** A secret the Worker was certainly not given. */
const OTHER_SECRET = `${crypto.randomUUID()}${crypto.randomUUID()}`

test('a session token reads back the user it was issued to', async () => {
  const token = await issueSession('user-1', SECRET)
  expect(await readSession(token, SECRET)).toEqual({ userId: 'user-1' })
})

test('a token signed with another secret is refused', async () => {
  const token = await issueSession('user-1', OTHER_SECRET)
  expect(await readSession(token, SECRET)).toBeNull()
})

test('a token whose payload was changed after signing is refused', async () => {
  const token = await issueSession('user-1', SECRET)
  const [payload, signature] = token.split('.')
  const claims = JSON.parse(new TextDecoder().decode(base64urlToBytes(payload)))
  claims.sub = 'user-2'
  const tampered = `${bytesToBase64url(new TextEncoder().encode(JSON.stringify(claims)))}.${signature}`
  expect(await readSession(tampered, SECRET)).toBeNull()
})

test('a session lasts a month, so a player who comes back is not asked again', async () => {
  vi.useFakeTimers()
  try {
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'))
    const token = await issueSession('user-1', SECRET)
    vi.setSystemTime(new Date('2026-01-30T23:59:59Z'))
    expect(await readSession(token, SECRET)).toEqual({ userId: 'user-1' })
  } finally {
    vi.useRealTimers()
  }
})

test('an expired token is refused', async () => {
  vi.useFakeTimers()
  try {
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'))
    const token = await issueSession('user-1', SECRET)
    vi.setSystemTime(new Date('2026-01-31T00:00:01Z'))
    expect(await readSession(token, SECRET)).toBeNull()
  } finally {
    vi.useRealTimers()
  }
})

test('a challenge token is not a session token', async () => {
  const token = await issueChallenge({ challenge: 'abc' }, SECRET)
  expect(await readSession(token, SECRET)).toBeNull()
  expect(await readChallenge(token, SECRET)).toEqual({ challenge: 'abc', user: undefined })
})

test('a session token is not a challenge token', async () => {
  const token = await issueSession('user-1', SECRET)
  expect(await readChallenge(token, SECRET)).toBeNull()
})

test('malformed tokens are refused rather than thrown', async () => {
  for (const token of ['', '.', 'a.', '.b', 'a.b', 'not a token', 'ä.ö']) {
    expect(await readSession(token, SECRET)).toBeNull()
  }
})

test('a secret below the minimum length is refused loudly', async () => {
  await expect(issueSession('user-1', 'too-short')).rejects.toThrow(/AUTH_SECRET/)
})
