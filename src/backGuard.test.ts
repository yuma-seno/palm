import { describe, expect, it } from 'vitest'
import { GUARD, holdBack, type RoomHistory } from './backGuard'
import { path } from './routes'

const code = 'ABCD'
const room = path.room(code)

type Entry = { path: string; state: unknown }

/**
 * A history stack the way the browser keeps one: `pushState` drops whatever the
 * back button had left in front of the current entry, and with no URL argument it
 * keeps the URL the page is on. Both matter — the first is what keeps the guard at
 * one entry however often back is pressed, the second is why the guard entry
 * carries the room's own path.
 */
function fakeBrowser() {
  const entries: Entry[] = []
  let at = -1

  const pathname = () => (at >= 0 ? entries[at].path : path.home)
  const push = (state: unknown, entryPath: string) => {
    entries.length = at + 1
    entries.push({ path: entryPath, state })
    at = entries.length - 1
  }

  const history: RoomHistory = {
    get state() {
      return at >= 0 ? entries[at].state : null
    },
    pushState(state: unknown) {
      push(state, pathname())
    },
  }

  return {
    history,
    get pathname() {
      return pathname()
    },
    get depth() {
      return entries.length
    },
    get here() {
      return entries[at]
    },
    /** `go()`: a screen the app moved to, and the popstate it dispatches with it. */
    go(to: string) {
      push({}, to)
      holdBack(history, pathname(), code)
    },
    /** The browser's own back button, edge swipe or system gesture. */
    back() {
      at -= 1
      holdBack(history, pathname(), code)
    },
  }
}

describe('holdBack', () => {
  it('gives the back button the room to move back onto', () => {
    const browser = fakeBrowser()
    browser.go(path.home)

    browser.go(room)

    expect(browser.depth).toBe(3)
    expect(browser.here).toEqual({ path: room, state: GUARD })
  })

  it('stays on the room however many times back is pressed', () => {
    const browser = fakeBrowser()
    browser.go(path.scan)
    browser.go(room)

    for (let press = 0; press < 5; press++) {
      browser.back()
      expect(browser.pathname).toBe(room)
    }
  })

  it('does not grow the history as it holds', () => {
    const browser = fakeBrowser()
    browser.go(path.scan)
    browser.go(room)
    const depth = browser.depth

    for (let press = 0; press < 5; press++) browser.back()

    expect(browser.depth).toBe(depth)
  })

  it('holds a room opened straight from a link, which has nowhere to go back to', () => {
    const browser = fakeBrowser()
    browser.go(room)

    expect(browser.depth).toBe(2)

    browser.back()

    expect(browser.pathname).toBe(room)
    expect(browser.depth).toBe(2)
  })

  it('holds the dealer’s board the same way as a player’s table', () => {
    const board = path.dealer(code)
    const browser = fakeBrowser()
    browser.go(path.home)
    browser.go(board)

    expect(browser.here).toEqual({ path: board, state: GUARD })

    for (let press = 0; press < 3; press++) {
      browser.back()
      expect(browser.pathname).toBe(board)
    }
    expect(browser.depth).toBe(3)
  })

  it('adds nothing when the entry it is already on is the guard', () => {
    // A reload keeps `history.state`, and coming back to a room left earlier in
    // this tab lands on the guard entry, so both arrive already held.
    const browser = fakeBrowser()
    browser.go(room)
    const depth = browser.depth

    holdBack(browser.history, room, code)

    expect(browser.depth).toBe(depth)
  })

  it('leaves the exit the in-app button took alone', () => {
    const browser = fakeBrowser()
    browser.go(room)
    const depth = browser.depth

    browser.go(path.home)

    expect(browser.pathname).toBe(path.home)
    expect(browser.depth).toBe(depth + 1)
  })

  it('leaves every screen that is not this room alone', () => {
    const elsewhere = [
      path.home,
      path.me,
      path.stats,
      path.scan,
      path.room('WXYZ'),
      // Another room's board is another room: this guard is not its keeper.
      path.dealer('WXYZ'),
    ]
    for (const screen of elsewhere) {
      const browser = fakeBrowser()
      browser.go(screen)
      const depth = browser.depth

      holdBack(browser.history, screen, code)

      expect(browser.depth, screen).toBe(depth)
    }
  })
})
