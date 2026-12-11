import { describe, expect, it } from 'vitest'
import { dismissInstall, dismissedAt, installState, SNOOZE_MS, type InstallSignals } from './install'

/** A browser that qualifies on every count, varied by the case under test. */
function browser(over: Partial<InstallSignals> = {}): InstallSignals {
  return {
    standalone: false,
    ios: false,
    hasPrompt: true,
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

describe('installState', () => {
  it('offers the browser prompt on the first visit: the bar is not earned by playing', () => {
    expect(installState(browser(), 0)).toBe('prompt')
  })

  it('offers the share steps on iOS, which never fires the event', () => {
    expect(installState(browser({ ios: true, hasPrompt: false }), 0)).toBe('steps')
    expect(installState(browser({ ios: true, hasPrompt: true }), 0)).toBe('steps')
  })

  it('stays away in a browser with no route to offer', () => {
    expect(installState(browser({ hasPrompt: false }), 0)).toBe('none')
  })

  it('says nothing once the app is installed, whatever else holds', () => {
    expect(installState(browser({ standalone: true }), 0)).toBe('none')
    expect(
      installState(browser({ standalone: true, ios: true, hasPrompt: false }), 0),
    ).toBe('none')
  })

  it('stays quiet for a week after being closed, not a moment less', () => {
    const closedAt = 1_700_000_000_000
    expect(installState(browser({ dismissedAt: closedAt }), closedAt + SNOOZE_MS - 1)).toBe('none')
    expect(installState(browser({ dismissedAt: closedAt }), closedAt + SNOOZE_MS)).toBe('prompt')
  })

  it('asks the same of iOS: a closed bar stays away', () => {
    const closedAt = 1_700_000_000_000
    expect(installState(browser({ ios: true, dismissedAt: closedAt }), closedAt + 1000)).toBe('none')
  })
})

describe('what Home remembers', () => {
  it('writes the dismissal to the store it is given', () => {
    const store = memory()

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
