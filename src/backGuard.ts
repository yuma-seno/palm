import { parseRoute } from './routes'

/**
 * The room's grip on the browser's back button.
 *
 * A room is meant to be left from inside the app — the screen's own way out — but
 * the browser offers a second, undocumented one: the back button, the edge swipe
 * in iOS Safari, the system gesture in Android. All of them arrive as `popstate`,
 * after the history has already moved, and none of them can be cancelled. What
 * can be done is to give the back button something to move back onto: the room
 * pushes a second copy of its own URL when it is entered, and pushes another one
 * whenever a `popstate` leaves it sitting on an entry that is not that copy.
 *
 * A push drops whatever the back button had left in front of the current entry,
 * so pressing back again and again returns to the same stack rather than building
 * one — the guard is one entry, however long the player insists. The entry is
 * marked with `GUARD` so the two moments that find the player already on one — a
 * reload, and coming back to a room left earlier in this tab — push nothing more.
 *
 * Nothing here reaches for `window`: the pushing is `src/router.ts`'s job, and
 * this is the decision, so it can be tested where the poker rules are.
 */

/** What the room's own history entry carries, so it is recognisable as the guard. */
export const GUARD = { palm: 'room-guard' } as const

/** A history as the room needs it: what this entry carries, and how to add one. */
export type RoomHistory = {
  state: unknown
  pushState(state: unknown, unused: string): void
}

function isRoomGuard(state: unknown): boolean {
  return (
    typeof state === 'object' && state !== null && (state as { palm?: unknown }).palm === GUARD.palm
  )
}

/**
 * Whether the room has to put another entry on the stack right now: it is showing
 * on screen — as a player's table or as the dealer's board — and the entry
 * underneath the browser's cursor is not already a guard. A `popstate` onto
 * another screen — the exit the app's own button took — asks for nothing, which
 * is how walking out stays walking out.
 */
function needsBackGuard(pathname: string, code: string, state: unknown): boolean {
  const route = parseRoute(pathname)
  const inRoom = (route.name === 'room' || route.name === 'dealer') && route.code === code
  if (!inRoom) return false
  return !isRoomGuard(state)
}

/** Hold the room against the browser's back button, if it needs holding now. */
export function holdBack(history: RoomHistory, pathname: string, code: string): void {
  if (needsBackGuard(pathname, code, history.state)) history.pushState(GUARD, '')
}
