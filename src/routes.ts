/**
 * The URL grammar, kept apart from the browser: which path is which screen, and
 * how a QR's payload becomes a room code. Nothing here touches `window`, so the
 * rules can be tested where the poker rules are.
 */
export type Route =
  | { name: 'home' }
  | { name: 'me' }
  | { name: 'stats' }
  | { name: 'create' }
  | { name: 'scan' }
  | { name: 'room'; code: string }
  | { name: 'dealer'; code: string }

export const path = {
  home: '/',
  me: '/me',
  stats: '/stats',
  create: '/new',
  scan: '/scan',
  room: (code: string) => `/r/${code}`,
  /** The room creator's own screen: the board on the table, not a seat at it. */
  dealer: (code: string) => `/r/${code}/dealer`,
}

/** Everything the app serves is a route here; an unknown path is the home. */
export function parseRoute(pathname: string): Route {
  const parts = pathname.split('/').filter(Boolean)
  if (parts.length === 0) return { name: 'home' }
  if (parts[0] === 'me') return { name: 'me' }
  if (parts[0] === 'stats') return { name: 'stats' }
  if (parts[0] === 'new') return { name: 'create' }
  if (parts[0] === 'scan') return { name: 'scan' }
  if (parts[0] === 'r' && parts[1] && parts[2] === 'dealer') {
    return { name: 'dealer', code: decodeURIComponent(parts[1]) }
  }
  if (parts[0] === 'r' && parts[1]) return { name: 'room', code: decodeURIComponent(parts[1]) }
  return { name: 'home' }
}

/** The four-character code a QR carries, from a link or typed by hand. */
export function roomCodeFrom(text: string): string | null {
  const match = /\/r\/([a-z0-9]{4,8})/i.exec(text) ?? /^([a-z0-9]{4,8})$/i.exec(text.trim())
  return match?.[1] ? match[1].toUpperCase() : null
}
