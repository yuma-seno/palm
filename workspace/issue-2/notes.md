# issue #2 — install offer

## What exists
- `src/install.ts` — beforeinstallprompt capture (module load), standalone/iOS detection, 7-day snooze + room flag in localStorage, the pure `installOffer` rule.
- `src/ui/Install.tsx` — the Home row and the iOS share sheet (with the hand-drawn SVG).
- `src/install.test.ts` — 8 vitest cases for the rule and the storage round-trips.
- `src/App.tsx` — `markRoomVisited()` on RoomRoute mount.

## How it was checked visually
Headless Chromium (installed in this image) + the dev server + CDP:
`chromium --headless=new --no-sandbox --remote-debugging-port=9222 --user-data-dir=... about:blank`,
then `shot.mjs <plain|android|ios|ios-sheet> out.png` from this directory.
- set `localStorage['palm.install.room']` before load,
- `Emulation.setUserAgentOverride` with an iPhone UA for iOS,
- `Emulation.setDeviceMetricsOverride` 390x844 @2,
- `navigator.share` can be stubbed via `Page.addScriptToEvaluateOnNewDocument`.

`check.mjs` runs the behaviours end to end (row appears, prompt() called once,
dialog opens, share called, snooze written, 1-hour vs 8-day snooze, first visit,
standalone override hides it).

Caveat: this image has no Japanese font (`fc-list :lang=ja` = 0), so screenshots
show tofu boxes for Japanese text. Layout/colour verified; typography was not.
