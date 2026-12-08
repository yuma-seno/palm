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
