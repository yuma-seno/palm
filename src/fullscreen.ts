/**
 * Take the whole screen, from a tap.
 *
 * A guest who scanned the QR never installed the app, so the browser's address
 * bar is still there. Android Chrome will drop it, but only when the page asks
 * from inside a gesture, which is why the asking happens on the first tap after
 * a player sits down rather than on load.
 *
 * iOS Safari has no fullscreen outside video, and a browser can refuse the call
 * or throw from it. Neither is a failure worth showing: the screen is the one it
 * already was, which is why the `apple-mobile-web-app` tags in index.html are
 * still what covers a phone that has the app on its home screen.
 */
export function enterFullscreen(): void {
  try {
    // A promise that rejects when the browser says no, and `requestFullscreen`
    // is missing entirely on the browsers that never say yes.
    void document.documentElement.requestFullscreen?.().catch(() => undefined)
  } catch {
    // Refused synchronously: nothing to do, and nothing to tell the player.
  }
}
