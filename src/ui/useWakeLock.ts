import { useEffect } from 'react'

/**
 * The screen staying lit while the board is on it (issue #274).
 *
 * The dealer's device lies on the table and is read from across it: the cards and
 * the pot are the whole of what the table is set to, and a screen that dims
 * because nobody has touched it takes the game with it — nobody presses a dealer
 * board. The Screen Wake Lock API is what asks the platform not to sleep:
 * `navigator.wakeLock.request('screen')` answers with a lock, and the screen stays
 * on until that lock is released.
 *
 * Two things the platform decides rather than this screen. The lock needs a
 * secure context, and the browser drops it the moment the tab goes behind another
 * one — so it is taken again on the way back to the front, which is what
 * `visibilitychange` is for. A browser without the API, or one that refuses (a
 * hidden tab, a platform policy), is left alone: the board plays the same
 * without it, and a word about the screen is not worth a line on it.
 */

/**
 * What a held lock can do: let the screen go again. The `WakeLockSentinel` of the
 * platform, less every part of it this screen does not read.
 */
export interface ScreenLock {
  release(): Promise<void>
}

/** `navigator.wakeLock`, or nothing at all on a browser without the API. */
export interface WakeLockApi {
  request(type: 'screen'): Promise<ScreenLock>
}

/**
 * The part of `document` the lock follows: whether the tab is in front, and the
 * event that says it changed.
 */
export interface Visibility {
  readonly visibilityState: DocumentVisibilityState
  addEventListener(type: 'visibilitychange', listener: () => void): void
  removeEventListener(type: 'visibilitychange', listener: () => void): void
}

/**
 * The screen kept on until the returned function is called — the screen is left,
 * or the table on it is over.
 *
 * One lock is held at a time, and it is the one the page can still rely on: the
 * browser lets go of its own when the tab goes behind another, before the event
 * reaches this, so the lock is forgotten on the way out and asked for again on
 * the way back rather than released a second time. A request that is still on its
 * way when the tab goes away is let go when it lands, and one that lands after
 * the screen was left with it: a lock nobody is holding is a lock nobody can
 * release.
 */
export function keepScreenAwake(wakeLock: WakeLockApi | undefined, visibility: Visibility): () => void {
  // A browser without the API has nothing to ask, and the board plays the same.
  if (wakeLock === undefined) return () => undefined

  let held: ScreenLock | null = null
  // A request on its way: a second one while it waits would be a second lock.
  let asking = false
  let gone = false

  const letGo = (lock: ScreenLock) => {
    // A lock the platform has already let go refuses here, and there is nothing
    // left to do about it either way.
    void lock.release().catch(() => undefined)
  }

  const take = () => {
    if (asking || held !== null) return
    asking = true
    wakeLock.request('screen').then(
      (lock) => {
        asking = false
        // The tab went behind another one, or the screen was left, while this was
        // on its way. Either way the lock it brought is not one to hold on to.
        if (gone || visibility.visibilityState !== 'visible') letGo(lock)
        else held = lock
      },
      () => {
        // Refused: a page that is not visible, a policy, a platform that has said
        // no. What the board draws does not change for it.
        asking = false
      },
    )
  }

  const onVisibility = () => {
    if (visibility.visibilityState === 'visible') take()
    // The browser's own release does not wait for this to notice: the lock is
    // gone by the time the event arrives, and the way back asks for a new one.
    else held = null
  }

  take()
  visibility.addEventListener('visibilitychange', onVisibility)

  return () => {
    gone = true
    visibility.removeEventListener('visibilitychange', onVisibility)
    if (held !== null) {
      letGo(held)
      held = null
    }
  }
}

/**
 * The screen on for as long as the component that asks is mounted: what the
 * dealer's board needs while the table is on it, and what a screen that is being
 * left gives back.
 */
export function useWakeLock(): void {
  useEffect(() => keepScreenAwake(navigator.wakeLock, document), [])
}
