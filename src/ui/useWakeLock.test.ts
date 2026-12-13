import { describe, expect, it } from 'vitest'
import { keepScreenAwake, type ScreenLock, type Visibility, type WakeLockApi } from './useWakeLock'

/** A lock as the platform hands it out, and what the test reads back off it. */
interface StubLock extends ScreenLock {
  released: boolean
}

/**
 * A browser with the Screen Wake Lock API, answering the way the test tells it
 * to: what was asked for and in what words, the locks it handed out and whether
 * each has been let go, and the visibility the page reports — moved by `hide`
 * and `show`, which fire the event the screen follows.
 *
 * The harness is a plain object rather than a DOM, because the suite runs in the
 * Workers runtime the shipped code runs in and there is no document there
 * (vitest.config.ts): what the screen needs from `document` is the two members
 * `Visibility` names, so that is what is handed to it.
 */
const browser = (options: { refuse?: boolean; slow?: boolean } = {}) => {
  const asked: { type: string; lock: StubLock }[] = []
  const waiting: (() => void)[] = []
  const listeners = new Set<() => void>()
  let visible = true

  const wakeLock: WakeLockApi = {
    request: (type) => {
      if (options.refuse === true) return Promise.reject(new Error('refused'))
      const lock: StubLock = {
        released: false,
        release: () => {
          lock.released = true
          return Promise.resolve()
        },
      }
      asked.push({ type, lock })
      if (options.slow === true) {
        return new Promise<ScreenLock>((resolve) =>
          waiting.push(() => resolve(lock)),
        )
      }
      return Promise.resolve(lock)
    },
  }

  const visibility: Visibility = {
    get visibilityState() {
      return visible ? 'visible' : 'hidden'
    },
    addEventListener: (_type, listener) => {
      listeners.add(listener)
    },
    removeEventListener: (_type, listener) => {
      listeners.delete(listener)
    },
  }

  const fire = (to: boolean) => {
    visible = to
    for (const listener of listeners) listener()
  }

  return {
    wakeLock,
    visibility,
    asked,
    listeners,
    hide: () => fire(false),
    show: () => fire(true),
    /** Answer a request the browser was slow to answer (`slow`). */
    answer: () => {
      for (const resolve of waiting.splice(0)) resolve()
    },
    /** Let the locks that were answered arrive. */
    settle: async () => {
      await Promise.resolve()
      await Promise.resolve()
    },
  }
}

/**
 * The dealer's screen is the table (issue #274): it is read from across it and
 * nobody presses it, so the screen is kept on for as long as the board is up. The
 * two halves the platform decides are the tab going behind another one — the
 * browser lets go of the lock itself there, and the screen asks again on the way
 * back — and the browser that has no lock to give at all.
 */
describe('the screen the board is drawn on', () => {
  it('asks the platform for the screen, and gives it back when the board is left', async () => {
    const browser_ = browser()
    const left = keepScreenAwake(browser_.wakeLock, browser_.visibility)
    await browser_.settle()

    expect(browser_.asked.map((ask) => ask.type)).toEqual(['screen'])
    expect(browser_.asked[0].lock.released).toBe(false)

    left()
    expect(browser_.asked[0].lock.released).toBe(true)
  })

  it('takes the lock again when the tab comes back to the front', async () => {
    const browser_ = browser()
    keepScreenAwake(browser_.wakeLock, browser_.visibility)
    await browser_.settle()

    // Behind another tab: the browser has let go of its own, and this asks for
    // nothing while the board is not being looked at.
    browser_.hide()
    await browser_.settle()
    expect(browser_.asked).toHaveLength(1)

    browser_.show()
    await browser_.settle()
    expect(browser_.asked).toHaveLength(2)
    expect(browser_.asked[1].lock.released).toBe(false)
  })

  it('holds one lock, however often the tab is looked at', async () => {
    const browser_ = browser()
    keepScreenAwake(browser_.wakeLock, browser_.visibility)
    await browser_.settle()

    browser_.show()
    await browser_.settle()
    expect(browser_.asked).toHaveLength(1)
  })

  it('stops following the tab once the board is left', async () => {
    const browser_ = browser()
    const left = keepScreenAwake(browser_.wakeLock, browser_.visibility)
    await browser_.settle()

    left()
    expect(browser_.listeners.size).toBe(0)

    browser_.hide()
    browser_.show()
    await browser_.settle()
    expect(browser_.asked).toHaveLength(1)
  })

  it('does nothing at all where the browser has no wake lock', () => {
    // Safari before 16.4, and the touch browsers that never had it: the board
    // draws the same, and nothing on it says a word about the screen.
    const browser_ = browser()
    expect(() => keepScreenAwake(undefined, browser_.visibility)()).not.toThrow()
    expect(browser_.asked).toHaveLength(0)
  })

  it('plays on when the platform refuses the lock', async () => {
    const browser_ = browser({ refuse: true })
    expect(() => keepScreenAwake(browser_.wakeLock, browser_.visibility)).not.toThrow()
    await browser_.settle()

    // A refusal is not the end of it: the tab coming back is asked again, and
    // nothing is thrown at the screen for either answer.
    browser_.hide()
    browser_.show()
    await browser_.settle()
    expect(browser_.asked).toHaveLength(0)
  })

  it('lets go a lock that arrives after the board was left', async () => {
    const browser_ = browser({ slow: true })
    const left = keepScreenAwake(browser_.wakeLock, browser_.visibility)
    expect(browser_.asked).toHaveLength(1)

    // The screen is left with the request still on its way: the lock it brings is
    // released rather than held by a screen that is no longer there.
    left()
    browser_.answer()
    await browser_.settle()
    expect(browser_.asked[0].lock.released).toBe(true)
  })
})
