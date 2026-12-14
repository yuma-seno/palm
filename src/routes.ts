/**
 * The URL grammar, kept apart from the browser: which path is which screen, how
 * a QR's payload becomes a room code, and which screen a made room opens. Nothing
 * here touches `window`, so the rules can be tested where the poker rules are.
 */
import type { RoomMode } from '../game/engine'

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

/**
 * Where the maker of a room lands once it exists: on the board if this device is
 * the dealer's screen, and on the room's own link otherwise. A room with no
 * dealer has no board screen to open, so nothing may send its maker to one — the
 * two answers are the two kinds of room, and picking the wrong one lands a player
 * in front of a screen that is not there.
 */
export function afterCreate(mode: RoomMode, code: string): string {
  return mode === 'dealer' ? path.dealer(code) : path.room(code)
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

/**
 * What the code field holds while it is being typed. A phone's keyboard can
 * still deliver full-width characters (and a paste can carry anything), so the
 * value is folded to half-width and cut down to what a code can be — before it
 * is stored, not at submit, where it would already be wrong on screen.
 *
 * The limit is applied here rather than through `maxLength`: that counts the
 * raw keystrokes, and one full-width character can normalise to several.
 */
export function roomCodeInput(value: string): string {
  // NFKC turns full-width letters and digits into ASCII; lowercasing first lets the one
  // filter keep both cases, and the codes' own uppercase is restored after.
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 8)
    .toUpperCase()
}
