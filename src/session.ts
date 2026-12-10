export interface Session {
  token: string
  user: { id: string; displayName: string }
}

const KEY = 'palm.session'

export function loadSession(): Session | null {
  const raw = localStorage.getItem(KEY)
  if (raw === null) return null
  try {
    const parsed = JSON.parse(raw) as Session
    return parsed.token ? parsed : null
  } catch {
    return null
  }
}

export function saveSession(session: Session) {
  localStorage.setItem(KEY, JSON.stringify(session))
}

export function clearSession() {
  localStorage.removeItem(KEY)
}

const GUEST_KEY = 'palm.guest'

/**
 * What a guest is: a token the Worker signed, and when it stops working. A guest
 * has no account and no passkey, so this browser is the whole of who they are,
 * and the token in it is the only way back to a seat.
 *
 * The expiry rides along so an old token is dropped rather than offered again. A
 * refused token would cost the guest their seat with no way to get a new one —
 * unlike a session, which the next passkey tap renews.
 */
export interface GuestToken {
  token: string
  expiresAt: number
}

/** The guest token this browser holds, unless it has already run out. */
export function loadGuestToken(): GuestToken | null {
  const raw = localStorage.getItem(GUEST_KEY)
  if (raw === null) return null
  try {
    const parsed = JSON.parse(raw) as GuestToken
    if (typeof parsed.token !== 'string' || parsed.token === '') return null
    if (typeof parsed.expiresAt !== 'number' || parsed.expiresAt <= Date.now()) return null
    return parsed
  } catch {
    return null
  }
}

export function saveGuestToken(guest: GuestToken) {
  localStorage.setItem(GUEST_KEY, JSON.stringify(guest))
}
