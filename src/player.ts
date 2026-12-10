import { useEffect, useState } from 'react'
import { requestGuestToken } from './api'
import { loadGuestToken, saveGuestToken, type Session } from './session'

/**
 * The token this device plays under.
 *
 * An account comes first: a signed-in player is their account, whatever guest
 * token this browser happens to hold. With no account there is still a seat to
 * take, so a guest token is fetched — before the room is connected, because the
 * socket is authorized once, when it opens — and kept, which is what makes the
 * next visit the same player and puts them back in the seat they left.
 */
export function usePlayerToken(session: Session | null): {
  token: string | null
  failed: boolean
} {
  const [guest, setGuest] = useState<string | null>(() => loadGuestToken()?.token ?? null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    // An account needs nothing fetched, and a token already in hand is the one
    // that keeps a guest on their seat.
    if (session !== null || guest !== null) return

    let cancelled = false
    requestGuestToken()
      .then((provided) => {
        if (cancelled) return
        saveGuestToken(provided)
        setGuest(provided.token)
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [session, guest])

  return { token: session?.token ?? guest, failed }
}
