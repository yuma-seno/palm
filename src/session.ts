export interface Session {
  token: string
  user: { id: string; displayName: string }
}

const KEY = 'palm.session'

/**
 * When the token stops working, as `Date.now()` milliseconds, or null when the
 * payload cannot be read at all.
 *
 * A token is `base64url(claims).base64url(signature)` and the claims are JSON
 * anyone holding it can decode — see `worker/auth/token.ts` — so what this says
 * is taken as a hint about which screen to show, never as a permission. The
 * Worker answers every call on its own signature check, and a token this side
 * trusts too long is refused there.
 */
function expiresAt(token: string): number | null {
  const separator = token.indexOf('.')
  if (separator < 1) return null
  try {
    const binary = atob(token.slice(0, separator).replace(/-/g, '+').replace(/_/g, '/'))
    const bytes = new Uint8Array(binary.length)
    for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index)
    const claims = JSON.parse(new TextDecoder().decode(bytes)) as { exp?: unknown }
    return typeof claims.exp === 'number' ? claims.exp * 1000 : null
  } catch {
    return null
  }
}

/**
 * The session this browser holds, unless its token has already run out.
 *
 * A session token lasts a month (`worker/auth/token.ts`), so a device that comes
 * back later in the month holds one the Worker accepts without signing in again.
 * A device that comes back after that holds one the Worker refuses, and reading
 * it as signed in leaves no way out: the room cannot be made, and the sign-in
 * screen that would renew the token is never shown again. A token with no
 * readable expiry is treated the same way, because nothing here can tell that it
 * is still good.
 */
export function loadSession(): Session | null {
  const raw = localStorage.getItem(KEY)
  if (raw === null) return null
  try {
    const parsed = JSON.parse(raw) as Session
    if (typeof parsed.token !== 'string' || parsed.token === '') return null
    const expiry = expiresAt(parsed.token)
    return expiry !== null && expiry > Date.now() ? parsed : null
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
