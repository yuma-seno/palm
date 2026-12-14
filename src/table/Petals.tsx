import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import { MOTION } from './motion'
import { usePrefersReducedMotion } from '../ui/usePrefersReducedMotion'

/**
 * A petal's own shape, in a 24 box: two shoulders, a notch where the two of them
 * meet, and a point at the tip. The notch is the whole of it — a petal without one
 * is a confetti rectangle at 12px, and 12px is the size this is read at.
 */
const PETAL =
  'M12 23 C5 19 1.5 13 1.5 8.5 C1.5 4.5 5 1.4 8.4 2.6 C10 3.2 11.2 4.3 12 5.6 C12.8 4.3 14 3.2 15.6 2.6 C19 1.4 22.5 4.5 22.5 8.5 C22.5 13 19 19 12 23 Z'

/**
 * The one place a petal's numbers come from: the same petal is drawn twice is a
 * petal, and the same petal drawn at random twice is a pattern nobody notices
 * arriving again. `salt` picks the property, the index picks the petal, and what
 * comes back is 0–1 — the petals are laid out by where they are in the order
 * rather than by `Math.random`, so the screen is the same screen every time.
 */
function spread(index: number, salt: number): number {
  const raw = Math.sin((index + 1) * 12.9898 + salt * 78.233) * 43758.5453
  return raw - Math.floor(raw)
}

/**
 * The petals — the winner's phone (issue #226). Petals of the accent and paper let go above
 * the glass and fall past everything on it, so the number the hand paid is read
 * through them: the ground is the ink, and a colour that is not already the palette's
 * would be the only thing on this screen nobody had seen before.
 *
 * It is not a loop. A hand is won once, so the drift is over in three seconds and
 * the layer is gone — an animation that is still going when the player presses
 * the next hand is a screen that will never be still. A phone that asked for no
 * movement is given nothing at all: the result is the whole of what it was owed.
 */
export function Petals() {
  const still = usePrefersReducedMotion()
  const [done, setDone] = useState(false)
  const { count, fall, gap } = MOTION.petal

  useEffect(() => {
    const over = window.setTimeout(() => setDone(true), fall + gap)
    return () => window.clearTimeout(over)
  }, [fall, gap])

  if (still || done) return null

  return (
    <div className="layer" aria-hidden="true" style={{ overflow: 'hidden' }}>
      {Array.from({ length: count }, (_, index) => {
        const size = 14 + spread(index, 2) * 10
        return (
          <svg
            key={index}
            viewBox="0 0 24 24"
            style={
              {
                position: 'absolute',
                left: `${3 + spread(index, 1) * 94}%`,
                top: 0,
                width: size,
                height: size,
                // The accent for most of them, paper for the rest: the same two colours
                // the result and the cards it was made of are drawn in.
                fill: index % 3 === 0 ? 'var(--fg)' : 'var(--acc)',
                '--drift': `${spread(index, 3) * 140 - 70}px`,
                '--spin': `${spread(index, 4) * 360}deg`,
                '--o': 0.45 + spread(index, 5) * 0.5,
                animationName: 'petal',
                animationDuration: `${fall * (0.7 + spread(index, 6) * 0.4)}ms`,
                animationDelay: `${spread(index, 7) * gap}ms`,
                animationTimingFunction: 'linear',
                animationFillMode: 'both',
              } as CSSProperties
            }
          >
            <path d={PETAL} />
          </svg>
        )
      })}
    </div>
  )
}
