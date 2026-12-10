import { describe, expect, it } from 'vitest'
import {
  dismissInstall,
  dismissedAt,
  installOffer,
  markRoomVisited,
  SNOOZE_MS,
  visitedRoom,
  type InstallSignals,
} from './install'

/** A browser that qualifies on every count, varied by the case under test. */
function browser(over: Partial<InstallSignals> = {}): InstallSignals {
  return {
    standalone: false,
    ios: false,
    hasPrompt: true,
    playedRoom: true,
    dismissedAt: null,
    ...over,
  }
}

function memory(): Pick<Storage, 'getItem' | 'setItem'> {
  const values = new Map<string, string>()
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value)
    },
  }
}

describe('installOffer', () => {
  it('offers the browser prompt once a room has been played', () => {
    expect(installOffer(browser(), 0)).toBe('prompt')
  })

  it('stays away until a room has been played', () => {
    expect(installOffer(browser({ playedRoom: false }), 0)).toBeNull()
  })

  it('stays away once the app is installed', () => {
    expect(installOffer(browser({ standalone: true }), 0)).toBeNull()
  })

  it('offers the share steps on iOS without waiting for an event', () => {
    expect(installOffer(browser({ ios: true, hasPrompt: false }), 0)).toBe('ios')
    expect(installOffer(browser({ ios: true }), 0)).toBe('ios')
  })

  it('has nothing to offer where the browser cannot prompt', () => {
    expect(installOffer(browser({ hasPrompt: false }), 0)).toBeNull()
  })

  it('returns a week after being closed, not a moment before', () => {
    const closedAt = 1_700_000_000_000
    expect(installOffer(browser({ dismissedAt: closedAt }), closedAt + SNOOZE_MS - 1)).toBeNull()
    expect(installOffer(browser({ dismissedAt: closedAt }), closedAt + SNOOZE_MS)).toBe('prompt')
  })
})

describe('what Home remembers', () => {
  it('writes the room and the dismissal to the store it is given', () => {
    const store = memory()

    expect(visitedRoom(store)).toBe(false)
    markRoomVisited(store)
    expect(visitedRoom(store)).toBe(true)

    expect(dismissedAt(store)).toBeNull()
    dismissInstall(store, 1_700_000_000_000)
    expect(dismissedAt(store)).toBe(1_700_000_000_000)
  })

  it('reads a refusal to answer as no dismissal at all', () => {
    const garbage: Pick<Storage, 'getItem' | 'setItem'> = {
      getItem: () => 'not a time',
      setItem: () => undefined,
    }
    expect(dismissedAt(garbage)).toBeNull()
  })
})
