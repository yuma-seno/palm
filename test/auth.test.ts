import { env } from 'cloudflare:test'
import { expect, test } from 'vitest'
import { readSession } from '../worker/auth/token'
import { ORIGIN, loginOptions, post, register, registerOptions, signIn } from './account'
import { assertPasskey, createPasskey } from './authenticator'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

test('a new passkey becomes an account and a session token', async () => {
  const { body } = await register('Alice')

  expect(body.user.id).toMatch(UUID)
  expect(body.user.displayName).toBe('Alice')
  expect(await readSession(body.token, env.AUTH_SECRET)).toEqual({ userId: body.user.id })
})

test('a registration with no name gets a default one', async () => {
  const { body } = await register()
  expect(body.user.displayName).toMatch(/^Player [0-9A-F]{4}$/)
})

test('the home screen can post no body at all', async () => {
  const response = await post('/api/auth/register/options')
  expect(response.status).toBe(200)
})

test('the same passkey signs the same account back in', async () => {
  const registered = await register('Bob')
  const signedIn = await signIn(registered.passkey, registered.body.user.id)

  expect(signedIn.user).toEqual(registered.body.user)
  expect(await readSession(signedIn.token, env.AUTH_SECRET)).toEqual({
    userId: registered.body.user.id,
  })
})

test('a passkey the server has never seen cannot sign in', async () => {
  const { options } = await registerOptions()
  const { passkey } = await createPasskey(options, ORIGIN)

  const { options: login, challengeToken } = await loginOptions()
  const response = await assertPasskey(login, ORIGIN, passkey, 'nobody')

  const verifyResponse = await post('/api/auth/login/verify', { response, challengeToken })
  expect(verifyResponse.status).toBe(400)
})

test('an attestation for a challenge other than the one issued is refused', async () => {
  const first = await registerOptions()
  const second = await registerOptions()
  const { response } = await createPasskey(second.options, ORIGIN)

  const verifyResponse = await post('/api/auth/register/verify', {
    response,
    challengeToken: first.challengeToken,
  })
  expect(verifyResponse.status).toBe(400)
})

test('an assertion made on another origin is refused', async () => {
  const registered = await register('Carol')
  const { options, challengeToken } = await loginOptions()
  const response = await assertPasskey(
    options,
    'https://palm-poker.example',
    registered.passkey,
    registered.body.user.id,
  )

  const verifyResponse = await post('/api/auth/login/verify', { response, challengeToken })
  expect(verifyResponse.status).toBe(400)
})

test('a challenge token that did not come from us is refused', async () => {
  const { options } = await registerOptions()
  const { response } = await createPasskey(options, ORIGIN)

  const verifyResponse = await post('/api/auth/register/verify', {
    response,
    challengeToken: 'made.up',
  })
  expect(verifyResponse.status).toBe(400)
})

test('a login challenge cannot be used to register', async () => {
  const { challengeToken } = await loginOptions()
  const { options } = await registerOptions()
  const { response } = await createPasskey(options, ORIGIN)

  const verifyResponse = await post('/api/auth/register/verify', { response, challengeToken })
  expect(verifyResponse.status).toBe(400)
})

test('a request with no body is a bad request, not a crash', async () => {
  const verifyResponse = await post('/api/auth/register/verify')
  expect(verifyResponse.status).toBe(400)
})
