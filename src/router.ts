import { useEffect, useState } from 'react'
import { holdBack } from './backGuard'
import { parseRoute, type Route } from './routes'

export function go(pathname: string) {
  window.history.pushState({}, '', pathname)
  window.dispatchEvent(new PopStateEvent('popstate'))
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(window.location.pathname))
  useEffect(() => {
    const onPop = () => setRoute(parseRoute(window.location.pathname))
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])
  return route
}

/**
 * Keep the room's screen put when the browser's back button is pressed.
 *
 * Called on entry and on every `popstate`, because the two ask the same question:
 * is the entry the browser is on already the room's guard, or does it need
 * another. See `src/backGuard.ts` for why that is what holds the screen, and why
 * the app's own exit still works — by then the path is no longer the room's.
 *
 * Both of the room's screens carry it: the players' table and the dealer's board.
 * Re-registered when the code changes, which is the room this screen is showing.
 */
export function useRoomBackGuard(code: string) {
  useEffect(() => {
    const hold = () => holdBack(window.history, window.location.pathname, code)
    hold()
    window.addEventListener('popstate', hold)
    return () => window.removeEventListener('popstate', hold)
  }, [code])
}
