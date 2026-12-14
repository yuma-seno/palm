import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadSession, saveSession } from './session'

/**
 * The browser the module meets: the two calls it makes on it, kept in a map. The
 * session's own key is never repeated here — whatever `saveSession` writes is
 * what `loadSession` is given back.
 */
function memory(): Pick<Storage, 'getItem' | 'setItem'> {
  const values = new Map<string, string>()
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value)
    },
  }
}

/**
 * A token laid out the way the Worker signs one — `base64url(claims).base64url(signature)`
 * — with a signature that verifies against nothing, because this side only ever
 * reads the payload.
 */
function token(claims: Record<string, unknown>): string {
  const bytes = new TextEncoder().encode(JSON.stringify(claims))
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  const payload = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  return `${payload}.c2lnbmF0dXJl`
}

const USER = { id: 'user-1', displayName: 'Akari' }

/** An expiry the Worker would sign, counted from now in the seconds it uses. */
function expiringIn(seconds: number): number {
  return Math.floor(Date.now() / 1000) + seconds
}

/** The session a sign-in writes, with the claims its token carries. */
function session(claims: Record<string, unknown>) {
  return { token: token(claims), user: USER }
}

beforeEach(() => {
  vi.stubGlobal('localStorage', memory())
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('the session this browser holds', () => {
  it('is the session that was saved, while its token is still good', () => {
    const saved = session({ kind: 'session', sub: USER.id, exp: expiringIn(3600) })
    saveSession(saved)

    expect(loadSession()).toEqual(saved)
  })

  it('is signed out once the token has run out', () => {
    saveSession(session({ kind: 'session', sub: USER.id, exp: expiringIn(-1) }))

    expect(loadSession()).toBeNull()
  })

  it('is signed out when the token says nothing about when it ends', () => {
    saveSession(session({ kind: 'session', sub: USER.id }))

    expect(loadSession()).toBeNull()
  })

  it('is signed out when the payload in the token is not one it can read', () => {
    saveSession({ token: 'not-a-token', user: USER })

    expect(loadSession()).toBeNull()
  })

  it('is nobody at all on a browser that has never signed in', () => {
    expect(loadSession()).toBeNull()
  })
})
