import { useSyncExternalStore } from 'react'

const QUERY = '(prefers-reduced-motion: reduce)'

const subscribe = (onChange: () => void) => {
  const query = window.matchMedia(QUERY)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

const snapshot = () => window.matchMedia(QUERY).matches

/**
 * The same preference the CSS rule in app.css reads (spec §5, rule 6), asked
 * directly.
 *
 * Motion's `MotionConfig reducedMotion="user"` is not enough here: measured in
 * Chromium with the preference on, the cards still travelled for 240ms, so the
 * rule is applied where the movement is rather than through the library.
 *
 * The third answer is for a render with no window — a screen written out as
 * markup, as `Table.test.ts` does — where there is no preference to read and the
 * movement is left at its design speed.
 */
export const usePrefersReducedMotion = (): boolean =>
  useSyncExternalStore(subscribe, snapshot, () => false)
