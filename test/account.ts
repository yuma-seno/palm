import { SELF } from 'cloudflare:test'
import type {
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/server'
import { expect } from 'vitest'
import type { GuestToken } from '../worker/auth/token'
import { assertPasskey, createPasskey, type Passkey } from './authenticator'

export const ORIGIN = 'https://example.com'

export interface AuthBody {
  token: string
  user: { id: string; displayName: string }
}

export async function post(path: string, body?: unknown): Promise<Response> {
  return SELF.fetch(`${ORIGIN}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

export async function registerOptions(displayName?: string) {
  const response = await post(
    '/api/auth/register/options',
    displayName === undefined ? {} : { displayName },
  )
  expect(response.status).toBe(200)
  return response.json<{
    options: PublicKeyCredentialCreationOptionsJSON
    challengeToken: string
  }>()
}

export async function loginOptions() {
  const response = await post('/api/auth/login/options', {})
  expect(response.status).toBe(200)
  return response.json<{
    options: PublicKeyCredentialRequestOptionsJSON
    challengeToken: string
  }>()
}

export interface Account {
  body: AuthBody
  passkey: Passkey
}

/** Registers a fresh passkey and returns the account it now belongs to. */
export async function register(displayName?: string): Promise<Account> {
  const { options, challengeToken } = await registerOptions(displayName)
  const { passkey, response } = await createPasskey(options, ORIGIN)
  const verifyResponse = await post('/api/auth/register/verify', { response, challengeToken })
  expect(verifyResponse.status).toBe(200)
  return { body: await verifyResponse.json<AuthBody>(), passkey }
}

export async function signIn(passkey: Passkey, userId: string): Promise<AuthBody> {
  const { options, challengeToken } = await loginOptions()
  const response = await assertPasskey(options, ORIGIN, passkey, userId)
  const verifyResponse = await post('/api/auth/login/verify', { response, challengeToken })
  expect(verifyResponse.status).toBe(200)
  return verifyResponse.json<AuthBody>()
}

/** A player with no account: the token the Worker signs is the whole of them. */
export async function guest(): Promise<GuestToken> {
  const response = await post('/api/guest')
  expect(response.status).toBe(200)
  return response.json<GuestToken>()
}
