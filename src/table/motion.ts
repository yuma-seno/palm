import type { CSSProperties } from 'react'
import { u } from '../ui/design'

/**
 * The three motions of the design refresh (designs/111, palm-motion), in the ms
 * the design gives them: the blinds going forward, the cards coming down, and
 * the face turning over. Nothing here rounds or tunes a speed — that is settled
 * in the hand on a real phone, and a second opinion invented here would only
 * disagree with the mock (issue #123).
 *
 * The strips are played one after another, so `timings` is where the order
 * lives: the deal waits for the blind's beat to finish, and nothing but the
 * blind moves until it has (palm-motion, the line under the strips — two things
 * moving at once and nobody knows which to watch).
 */
export const MOTION = {
  /** アンティとブラインド — one 240ms beat: the small blind lands at 80, the big blind at 160. */
  blind: { beat: 240, travel: 80, lands: { small: 80, big: 160 } },
  /** 配る — a card falls in 120ms; the next leaves 60ms later, so both have landed at 180. */
  deal: { card: 120, gap: 60 },
  /**
   * めくる — 160ms about the card's top edge: half to fold the back away, half to
   * lay the face down. The rank is in the bottom-right corner, so it is read from
   * the moment the face starts coming down rather than when it has arrived.
   */
  flip: { total: 160 },
} as const

/** Where the deck sits: the middle of the design, in design px from the top. */
export const DECK_CY = 422

export type Timings = {
  blind: { beat: number; travel: number; lands: { small: number; big: number } }
  deal: { card: number; gap: number; startsAt: number }
  flip: { total: number; half: number }
}

/**
 * The motions as they are played, or — with `still` — all of them zero: nothing
 * travels, nothing waits, and every state is simply on the screen from the first
 * paint (`prefers-reduced-motion: reduce`, spec §5 rule 6).
 */
export function timings(still: boolean): Timings {
  if (still)
    return {
      blind: { beat: 0, travel: 0, lands: { small: 0, big: 0 } },
      deal: { card: 0, gap: 0, startsAt: 0 },
      flip: { total: 0, half: 0 },
    }
  return {
    blind: MOTION.blind,
    deal: { ...MOTION.deal, startsAt: MOTION.blind.beat },
    flip: { total: MOTION.flip.total, half: MOTION.flip.total / 2 },
  }
}

/**
 * A dealt card: it falls from the middle of the table to the hand, straight down,
 * and neither turns nor bounces on the way (palm-motion, strip B). `fall` is the
 * distance in design px, which the hand measures — this module knows only where
 * the deck sits — and it is drawn at the frame's scale, like everything else the
 * hand places.
 *
 * The delay is the card waiting in the deck, which is the state strip B draws at
 * 0ms: a card is on its way from the first frame rather than appearing at the
 * middle of the felt out of nothing.
 */
export function dealStyle(index: number, m: Timings, fall: number): CSSProperties | undefined {
  if (m.deal.card === 0) return undefined
  return {
    '--deal-from': u(-fall),
    animationName: 'deal',
    animationDuration: `${m.deal.card}ms`,
    animationTimingFunction: 'var(--ease-out)',
    animationDelay: `${m.deal.startsAt + index * m.deal.gap}ms`,
    animationFillMode: 'both',
  } as CSSProperties
}

/**
 * The turn, as the two faces of one card. The back folds away over the card's top
 * edge and the face is laid down in its place: the design's 160ms is 80ms each
 * way, and the strip has the card edge-on halfway through, which is the moment
 * the two swap. Closing runs the other way — the face leaves first, so the back
 * is what comes back.
 */
export function flipStyle(peeking: boolean, m: Timings): { back: CSSProperties; face: CSSProperties } {
  const half = m.flip.half
  const moving = (wait: number) => (half === 0 ? undefined : `transform ${half}ms var(--ease-out) ${wait}ms`)
  return {
    back: {
      position: 'absolute',
      inset: 0,
      transformOrigin: 'top',
      backfaceVisibility: 'hidden',
      transform: peeking ? 'rotateX(90deg)' : 'none',
      transition: moving(peeking ? 0 : half),
    },
    face: {
      position: 'absolute',
      inset: 0,
      transformOrigin: 'top',
      backfaceVisibility: 'hidden',
      transform: peeking ? 'none' : 'rotateX(90deg)',
      transition: moving(peeking ? half : 0),
    },
  }
}

/**
 * A blind going forward: the chips are pushed out to the middle, so the marker
 * and the number it sits beside arrive with them — the small blind at 80ms and
 * the big blind at 160ms of the same beat (palm-motion, strip A). The ante is
 * the big blind's and goes to the pot, so it is not part of that number: the
 * number is the bet the room sent.
 */
export function blindStyle(post: 'small' | 'big', m: Timings): CSSProperties | undefined {
  if (m.blind.travel === 0) return undefined
  return {
    animationName: 'blind',
    animationDuration: `${m.blind.travel}ms`,
    animationTimingFunction: 'var(--ease-out)',
    animationDelay: `${m.blind.lands[post] - m.blind.travel}ms`,
    animationFillMode: 'both',
  }
}
