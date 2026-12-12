import type { HTMLAttributes } from 'react'
import { useDragControls } from 'motion/react'
import type { MotionProps } from 'motion/react'
import { useFrame } from './Stage'
import { usePrefersReducedMotion } from './usePrefersReducedMotion'

/**
 * How far down the handle has to travel before the sheet is let go: 80 of the
 * glass's own pixels, the same measure the strip is a target in rather than one
 * the frame scales. A thumb that comes to rest on the handle never reaches it,
 * and a swipe is one movement.
 */
const DISMISS_AT = 80

/** Whether a swipe that ended `moved` pixels down closes the sheet rather than returning it. */
export const dismisses = (moved: number) => moved >= DISMISS_AT

/**
 * Letting a sheet go: the handle at its top drags it down, and a press beside
 * it closes it (the backdrop every sheet draws).
 *
 * The drag is started by the handle rather than by the sheet, so the things on
 * the sheet keep the finger: the raise track is dragged sideways across the
 * same surface, and the buttons are pressed as they were. What the handle
 * starts is the whole sheet, since a bar moving on its own says nothing.
 *
 * A sheet that is dragged and springs back is movement, so the gesture is the
 * one part that goes when the platform is asked for less of it: the buttons and
 * the backdrop still close the sheet. It goes too when the frame is turned
 * (ui/Stage.tsx draws the design sideways on a landscape glass): motion moves
 * the sheet by the glass's own y, so a downward swipe there slides it across
 * itself and off the side — measured at 844x390, where a 200 drag down the glass
 * carried the sheet 200 across it. The buttons and the backdrop ask for no
 * direction.
 */
export function useSheetDismiss(onClose: () => void): {
  /** The preference each sheet already reads for its rise. */
  still: boolean
  /** Onto the sheet's own `motion.div`: it follows the handle and springs back. */
  sheet: MotionProps
  /** Onto a strip at the top of the sheet: nothing drawn, and what starts the drag. */
  handle: HTMLAttributes<HTMLDivElement>
} {
  const still = usePrefersReducedMotion()
  const frame = useFrame()
  const controls = useDragControls()
  const drags = !still && !frame.turned

  return {
    still,
    sheet: {
      // No drag at all rather than a drag that is taken back: the sheet
      // travelling down and returning is the movement that was asked not to happen.
      drag: drags ? 'y' : false,
      dragListener: false,
      dragControls: controls,
      // Anchored where it was drawn: what is let go under the threshold is
      // carried back to it.
      dragConstraints: { top: 0, bottom: 0 },
      // Down follows the finger exactly, and up moves nothing: a sheet pulled
      // off the bottom of the screen has nowhere of its own to go.
      dragElastic: { top: 0, bottom: 1 },
      // A release under the threshold is a return, not a throw: momentum would
      // carry the sheet further than the finger went.
      dragMomentum: false,
      onDragEnd: (_event, info) => {
        if (dismisses(info.offset.y)) onClose()
      },
    },
    handle: {
      className: 'gesture',
      // A finger's target rather than a drawn size: it stays 32 of the glass's
      // own pixels, which is the size of a finger, while the frame scales.
      style: { position: 'absolute', left: 0, right: 0, top: 0, height: 32 },
      onPointerDown: (event) => {
        if (drags) controls.start(event)
      },
    },
  }
}
