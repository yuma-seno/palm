import { describe, expect, it } from 'vitest'
import { installState, type InstallSignals } from './install'

/** A browser that qualifies on every count, varied by the case under test. */
function browser(over: Partial<InstallSignals> = {}): InstallSignals {
  return {
    standalone: false,
    ios: false,
    hasPrompt: true,
    ...over,
  }
}

describe('installState', () => {
  it('offers the browser prompt on the first visit: the bar is not earned by playing', () => {
    expect(installState(browser())).toBe('prompt')
  })

  it('offers the share steps on iOS, which never fires the event', () => {
    expect(installState(browser({ ios: true, hasPrompt: false }))).toBe('steps')
    expect(installState(browser({ ios: true, hasPrompt: true }))).toBe('steps')
  })

  it('stays away in a browser with no route to offer', () => {
    expect(installState(browser({ hasPrompt: false }))).toBe('none')
  })

  it('says nothing once the app is installed, whatever else holds', () => {
    expect(installState(browser({ standalone: true }))).toBe('none')
    expect(installState(browser({ standalone: true, ios: true, hasPrompt: false }))).toBe('none')
  })
})
