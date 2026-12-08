export interface Identity {
  /** Stable per person, so a reconnect can find the seat they already hold. */
  playerId: string
}

/**
 * Who is asking. This is the one place a player's identity is decided, and the
 * call the passkey token check (#11) fills in: that body verifies the token and
 * returns the player behind it. Nothing else in the Worker reads a credential
 * or decides who a caller is, so the two can be built and merged apart.
 */
export function identify(_request: Request): Identity | null {
  // No token check yet, so every connection is anonymous and a seat belongs to
  // the socket that took it.
  return null
}
