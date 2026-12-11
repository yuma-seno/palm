/**
 * Installing the app to the home screen (issue #2).
 *
 * Chrome fires `beforeinstallprompt` once the app qualifies; the event has to
 * be caught with `preventDefault()` and can be replayed once, from a tap. It can
 * fire before React mounts, so the listener is registered here, at import.
 * iOS never fires it — the only install is "ホーム画面に追加" inside the share
 * sheet — so there the bar's button opens the steps instead of a prompt.
 */

/** Chrome's event; the DOM lib does not know its shape. */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

/**
 * What the bar at the foot of Home does when it is pressed: replay the browser's
 * prompt, walk through the share sheet, or stay away.
 */
export type InstallState = 'prompt' | 'steps' | 'none'

/** What Home remembers between visits. */
export interface InstallSignals {
  standalone: boolean
  ios: boolean
  hasPrompt: boolean
  dismissedAt: number | null
}

/**
 * A closed bar stays away for a week: long enough not to nag, short enough that
 * someone who changes their mind meets it again.
 */
export const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000

const DISMISS_KEY = 'palm.install.dismissed'

/** Just the slice of localStorage the flag needs, so tests can pass a map. */
type Store = Pick<Storage, 'getItem' | 'setItem'>

let held: BeforeInstallPromptEvent | null = null
let installedNow = false
const listeners = new Set<() => void>()

function changed() {
  for (const listener of listeners) listener()
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    held = event as BeforeInstallPromptEvent
    changed()
  })
  window.addEventListener('appinstalled', () => {
    held = null
    // `display-mode` does not flip until the installed app is launched, and the
    // offer must not survive the install that just happened.
    installedNow = true
    changed()
  })
}

/**
 * What the bar should do, decided from the signals alone. Pure so the rule can
 * be read — and tested — without a browser.
 */
export function installState(signals: InstallSignals, now: number): InstallState {
  // An installed app never asks to be installed, whatever else is true.
  if (signals.standalone) return 'none'
  if (signals.dismissedAt !== null && now - signals.dismissedAt < SNOOZE_MS) return 'none'
  // iOS has no prompt to replay, so its route is always the steps. A browser
  // that has not said it can install has no route to offer, and the bar waits
  // for it rather than opening a dialog that leads nowhere.
  if (signals.ios) return 'steps'
  return signals.hasPrompt ? 'prompt' : 'none'
}

export function isIos(): boolean {
  // iPadOS 13 and later send a Macintosh user agent; the touch points are what
  // tell them apart from a Mac.
  return (
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1)
  )
}

function isStandalone(): boolean {
  return (
    installedNow ||
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

export function dismissInstall(store: Store = localStorage, now = Date.now()) {
  store.setItem(DISMISS_KEY, String(now))
  changed()
}

export function dismissedAt(store: Store = localStorage): number | null {
  const raw = store.getItem(DISMISS_KEY)
  if (raw === null) return null
  const at = Number(raw)
  return Number.isFinite(at) ? at : null
}

/** Replays Chrome's prompt. The event is single-use, so it is dropped first. */
export async function promptInstall(): Promise<void> {
  const event = held
  if (event === null) return
  held = null
  changed()
  try {
    await event.prompt()
    await event.userChoice
  } catch {
    // A withdrawn prompt (already installed, policy) rejects; the offer is
    // gone either way.
  }
}

export function subscribeInstall(onChange: () => void): () => void {
  listeners.add(onChange)
  return () => {
    listeners.delete(onChange)
  }
}

/** The one value Home renders from, stable between notifications. */
export function installSnapshot(): InstallState {
  return installState(
    {
      standalone: isStandalone(),
      ios: isIos(),
      hasPrompt: held !== null,
      dismissedAt: dismissedAt(),
    },
    Date.now(),
  )
}
