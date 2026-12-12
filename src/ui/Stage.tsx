import { createContext, useContext, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { DESIGN_FRAME, appFrame, frameUnit, type Frame } from './frame'

/**
 * The one frame every screen is drawn in (see `frame.ts`), handed to whatever is
 * inside it so a component that needs a number rather than a share — a card
 * measured against its band, the hand sliding to make room for the odds — can
 * ask for it instead of reading the glass, which is turned under a landscape
 * screen and is not the box anything is drawn in.
 */
export const FrameContext = createContext<Frame>(DESIGN_FRAME)

/** The box the current screen is drawn in. */
export const useFrame = (): Frame => useContext(FrameContext)

/** One design px on this screen, in the frame's own pixels. */
export const useUnit = (): number => frameUnit(useFrame())

/**
 * The glass, and the frame a screen is drawn in on it: the design's 390 x 844
 * pinned to the middle of what the notch leaves, turned when the glass is
 * landscape so its longer side is the frame's height.
 *
 * The box is measured rather than the viewport: what has to fit is what is left
 * of the glass after the notch's inset, which only the browser knows, and the
 * frame has to be laid on that. It is watched as well as read, because a phone
 * turned, a bar slid away or a window dragged changes it under the screen.
 *
 * `--u` is one design px, which is what `u()` in `design.ts` is a multiple of: a
 * size in px would be a size that does not change when the frame does.
 */
export function Stage({ children }: { children: ReactNode }) {
  const stage = useRef<HTMLDivElement>(null)
  const glass = useRef<HTMLDivElement>(null)
  const [frame, setFrame] = useState<Frame>(DESIGN_FRAME)

  useLayoutEffect(() => {
    const element = glass.current
    const whole = stage.current
    if (element === null || whole === null) return
    const read = () => {
      const box = element.getBoundingClientRect()
      const held = whole.getBoundingClientRect()
      // The frame is laid in what the notch leaves; which way up it lies is the
      // glass's own answer, not that box's — see `appFrame`.
      setFrame(appFrame(box.width, box.height, held.width > held.height))
    }
    read()
    const watcher = new ResizeObserver(read)
    watcher.observe(element)
    watcher.observe(whole)
    return () => watcher.disconnect()
  }, [])

  const style = {
    width: frame.width,
    height: frame.height,
    transform: `translate(-50%, -50%)${frame.turned ? ' rotate(90deg)' : ''}`,
    '--u': `${frameUnit(frame)}px`,
  } as CSSProperties

  return (
    <div className="stage" ref={stage}>
      {/* The box the frame is centred in: the glass less the notch's inset. It is
          a plain block rather than the stage itself, because an absolutely placed
          child is measured against its parent's padding box and would take the
          inset's room back. */}
      <div className="fit" ref={glass}>
        <div className="frame" style={style}>
          <FrameContext.Provider value={frame}>{children}</FrameContext.Provider>
        </div>
      </div>
    </div>
  )
}
