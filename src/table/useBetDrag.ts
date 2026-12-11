import { useCallback, useEffect, useRef, useState } from 'react'
import { amountFromDrag, betAction, type Action, type BetScale } from '../game'

export interface DragView {
  kind: 'bet' | 'call' | 'allin'
  /** Where the chips are, in screen px. */
  x: number
  y: number
  /** What the round holds once these chips land: the wire's `bet` is a total. */
  amount: number
  /** True once the chips are past the confirm line and would commit. */
  past: boolean
}

export interface DragConfig {
  /** The smallest legal bet, as a total for the round. */
  min: number
  /** All-in: the whole stack, plus what is already out this round. */
  max: number
  /** What the amount counts in: the pot to bet into, or the bet to raise. */
  scale: BetScale
  /** The confirm line, in screen px. */
  lineY: number
  /** Where a bet drag reaches the whole stack: a band above the line. */
  topY: number
  onCross: () => void
  onCommit: (action: Action, amount: number) => void
}

/**
 * Carrying chips: down on the stack or on the call chips, up toward the pot, and
 * only a release past the line commits (spec §3, principle 3). Nothing bounces
 * after a commit; a release before the line springs back.
 */
export function useBetDrag(config: DragConfig) {
  const [drag, setDrag] = useState<DragView | null>(null)
  const drag$ = useRef<DragView | null>(null)
  const startY$ = useRef(0)
  const config$ = useRef(config)
  config$.current = config

  const apply = useCallback((next: DragView | null) => {
    drag$.current = next
    setDrag(next)
  }, [])

  const begin = useCallback(
    (kind: DragView['kind'], event: React.PointerEvent, amount = 0) => {
      const origin = { x: event.clientX, y: event.clientY }
      startY$.current = origin.y

      const move = (pointer: PointerEvent) => {
        const current = drag$.current
        if (current === null) return
        const { min, max, scale, lineY, topY, onCross } = config$.current
        const next: DragView = {
          kind: current.kind,
          x: pointer.clientX,
          y: pointer.clientY,
          amount:
            current.kind === 'allin'
              ? max
              : current.kind === 'call'
                ? current.amount
                : amountFromDrag(pointer.clientY, {
                    startY: startY$.current,
                    lineY,
                    topY,
                    min,
                    max,
                    ...scale,
                  }),
          past: pointer.clientY <= lineY,
        }
        if (next.past && !current.past) onCross()
        apply(next)
      }

      const finish = (commit: boolean) => {
        window.removeEventListener('pointermove', move)
        window.removeEventListener('pointerup', up)
        window.removeEventListener('pointercancel', cancel)
        const current = drag$.current
        apply(null)
        if (!commit || current === null || !current.past) return
        const action =
          current.kind === 'call' ? 'call' : betAction(current.amount, config$.current.max)
        config$.current.onCommit(action, current.amount)
      }

      const up = () => finish(true)
      const cancel = () => finish(false)

      // The chips are under the finger from the first frame (spec §5, rule 1).
      apply({ kind, x: origin.x, y: origin.y, amount, past: origin.y <= config$.current.lineY })
      window.addEventListener('pointermove', move)
      window.addEventListener('pointerup', up)
      window.addEventListener('pointercancel', cancel)
    },
    [apply],
  )

  /** A long press takes the whole stack instead of a bet from it. */
  const promoteToAllIn = useCallback(() => {
    const current = drag$.current
    if (current === null || current.kind !== 'bet') return
    if (Math.abs(current.y - startY$.current) > 12) return
    apply({ ...current, kind: 'allin', amount: config$.current.max })
  }, [apply])

  useEffect(() => () => apply(null), [apply])

  return { drag, begin, promoteToAllIn }
}
