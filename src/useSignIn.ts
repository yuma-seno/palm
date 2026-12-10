import { useState } from 'react'
import { continueWithPasskey } from './api'
import { saveSession, type Session } from './session'

const FAILED = 'パスキーを使えませんでした。もう一度お試しください'

/**
 * The one operation two screens share: a passkey this device already holds signs
 * in, and a device that holds none registers one in the same tap (design 01).
 * Both tops and the invitation after a hand offer it, so it is written once.
 */
export function useSignIn(onSession: (session: Session) => void) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const signIn = async () => {
    setBusy(true)
    setError(null)
    try {
      const next = await continueWithPasskey()
      saveSession(next)
      onSession(next)
    } catch {
      setError(FAILED)
    } finally {
      setBusy(false)
    }
  }

  return { busy, error, signIn }
}
