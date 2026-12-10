/**
 * The mark a hand leaves for the top screen.
 *
 * A player who has just played and still has no account is the one the top
 * offers an account to, and the server cannot say who that is: a room forgets
 * who sat at it the moment it is left, and a guest leaves no row behind. So the
 * room that is walked out of writes this down and the top reads it. Nothing
 * else writes it, which is what keeps an ordinary visit — the app opened cold
 * on `/` — free of the invitation.
 */
const KEY = 'palm.afterGame'

export function markAfterGame() {
  localStorage.setItem(KEY, '1')
}

export function afterGamePending(): boolean {
  return localStorage.getItem(KEY) !== null
}

export function clearAfterGame() {
  localStorage.removeItem(KEY)
}
