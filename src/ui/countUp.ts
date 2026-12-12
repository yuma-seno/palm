import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { MOTION } from '../table/motion'
import { usePrefersReducedMotion } from './usePrefersReducedMotion'

/**
 * A number on its way to a new value: where it has got to at `elapsed` of `ms`
 * (issue #226). The curve is out-quad, so the count leaves the old figure quickly
 * and settles onto the new one: at half the time it has three quarters of the
 * distance behind it, which is what makes the last digits the ones that are read
 * rather than the ones that flash past.
 */
export function countUp(from: number, to: number, elapsed: number, ms: number): number {
  if (ms <= 0 || elapsed >= ms) return to
  const left = 1 - Math.max(elapsed, 0) / ms
  return Math.round(to + (from - to) * left ** 2)
}

/**
 * A layout effect is before the paint and an effect is after it, and only the
 * first one is somewhere to start a count from nothing. The module picks one when
 * it loads: a screen written out as markup — which is how the tests read a screen
 * — has no layout at all, and there the number it was given is the number it
 * draws.
 */
const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect

/**
 * The number to draw: `value` until it changes, and then the same number
 * travelling to it. Chips moving is what the number is for, so it counts rather
 * than being replaced (issue #226). A phone that asked for no movement is handed
 * the value itself, as it was before any of this.
 *
 * `from` is where a number counts from when its screen opens: a hand's result
 * counts up from nothing, and the stack it left counts from the stack it was
 * dealt to. Without it the screen draws the number it was given, and only later
 * changes travel.
 */
export function useCountUp(value: number, from?: number): number {
  const still = usePrefersReducedMotion()
  const [shown, setShown] = useState(value)
  // The number that is on the screen, which a count that is interrupted carries
  // on from rather than jumping back to where its own count began.
  const held = useRef(value)
  const opened = useRef(false)

  useBeforePaint(() => {
    if (opened.current) return
    opened.current = true
    if (from === undefined || still) return
    held.current = from
    setShown(from)
  }, [])

  useEffect(() => {
    if (still) {
      held.current = value
      setShown(value)
      return
    }
    const start = held.current
    if (start === value) return
    const began = performance.now()
    let frame = 0
    const step = (now: number) => {
      held.current = countUp(start, value, now - began, MOTION.count.ms)
      setShown(held.current)
      if (held.current !== value) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [value, still])

  return shown
}
