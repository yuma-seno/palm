import { enterFullscreen } from './fullscreen'

/** Whether this page load has already asked. One page load, not one mount. */
let asked = false

/**
 * The whole screen, asked for once, from the first tap on the table.
 *
 * Once, and never again after that: a player who put the bar back is telling us
 * they want it, and pulling them into fullscreen again on every tap would be
 * overruling them. The flag outlives the screen for the same reason — the table
 * unmounts for the showdown between hands, and a new hand is not a new player.
 *
 * The memory is one page load's rather than something stored. A reload drops
 * fullscreen along with the page, so a flag kept in storage would leave whoever
 * reloaded no way back to the whole screen for the rest of the tab's life; kept
 * here, the first tap after a reload asks again, which is the one moment it can.
 */
export function enterFullscreenOnce(): void {
  if (asked) return
  asked = true
  enterFullscreen()
}
