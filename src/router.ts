import { useEffect, useState } from 'react'

export type Route =
  | { name: 'home' }
  | { name: 'create' }
  | { name: 'scan' }
  | { name: 'room'; code: string }

export const path = {
  home: '/',
  create: '/new',
  scan: '/scan',
  room: (code: string) => `/r/${code}`,
}

/** Everything the app serves is a route here; an unknown path is the home. */
export function parseRoute(pathname: string): Route {
  const parts = pathname.split('/').filter(Boolean)
  if (parts.length === 0) return { name: 'home' }
  if (parts[0] === 'new') return { name: 'create' }
  if (parts[0] === 'scan') return { name: 'scan' }
  if (parts[0] === 'r' && parts[1]) return { name: 'room', code: decodeURIComponent(parts[1]) }
  return { name: 'home' }
}

/** The four-character code a QR carries, from a link or typed by hand. */
export function roomCodeFrom(text: string): string | null {
  const match = /\/r\/([a-z0-9]{4,8})/i.exec(text) ?? /^([a-z0-9]{4,8})$/i.exec(text.trim())
  return match?.[1] ? match[1].toUpperCase() : null
}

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
