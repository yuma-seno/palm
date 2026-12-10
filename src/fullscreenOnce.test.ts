import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const request = vi.fn(async () => undefined)

/**
 * The module as a page load meets it. `asked` lives in the module, so a fresh
 * instance is the only way to be a player who has not tapped yet.
 */
async function freshAsk() {
  vi.resetModules()
  const { enterFullscreenOnce } = await import('./fullscreenOnce')
  return enterFullscreenOnce
}

beforeEach(() => {
  request.mockClear()
  vi.stubGlobal('document', { documentElement: { requestFullscreen: request } })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('enterFullscreenOnce', () => {
  it('takes the whole screen on the first tap', async () => {
    const ask = await freshAsk()

    ask()

    expect(request).toHaveBeenCalledTimes(1)
  })

  it('does not ask again, so the bar a player put back stays where it was put', async () => {
    const ask = await freshAsk()

    ask()
    ask()
    ask()

    expect(request).toHaveBeenCalledTimes(1)
  })

  it('does nothing on a browser that has no fullscreen to give', async () => {
    const ask = await freshAsk()
    vi.stubGlobal('document', { documentElement: {} })

    expect(() => ask()).not.toThrow()
  })

  it('says nothing to a browser that refuses the ask', async () => {
    const ask = await freshAsk()
    vi.stubGlobal('document', {
      documentElement: { requestFullscreen: () => Promise.reject(new Error('refused')) },
    })

    expect(() => ask()).not.toThrow()
    // The rejection is swallowed in `enterFullscreen`, so it must not surface as
    // an unhandled one once the microtask queue drains.
    await Promise.resolve()
    await Promise.resolve()
  })
})
