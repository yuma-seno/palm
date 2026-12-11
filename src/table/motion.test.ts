import { describe, expect, it } from 'vitest'
import { blindStyle, dealStyle, DECK_CY, flipStyle, MOTION, timings } from './motion'

/** The motions as a phone with no preference set plays them. */
const play = timings(false)
/** The same, for a phone that asked for no movement (prefers-reduced-motion). */
const still = timings(true)

/** Where the hand sits, in design px from the top, as `Hand` places it. */
const HAND_CY = 712

describe('the motions of the design refresh', () => {
  it('takes each speed from the design, unrounded', () => {
    // palm-motion writes these numbers under the three strips (issue #123).
    expect(MOTION.blind.beat).toBe(240)
    expect(MOTION.deal.card).toBe(120)
    expect(MOTION.flip.total).toBe(160)
  })

  it('puts the small blind forward before the big blind', () => {
    expect(play.blind.lands.small).toBe(80)
    expect(play.blind.lands.big).toBe(160)
    expect(blindStyle('small', play)?.animationDelay).toBe('0ms')
    // The big blind leaves 80ms in and travels for 80, so it lands on the 160.
    expect(blindStyle('big', play)?.animationDelay).toBe('80ms')
  })

  it('moves one thing at a time: the deal waits for the blinds', () => {
    // The strips are played in order, so the first card leaves the deck only
    // once the last blind has landed (palm-motion, the line under the strips).
    expect(play.deal.startsAt).toBe(MOTION.blind.beat)
    expect(play.deal.startsAt).toBeGreaterThan(play.blind.lands.big)
    expect(dealStyle(0, play, HAND_CY - DECK_CY)?.animationDelay).toBe('240ms')
  })

  it('deals the second card while the first is still coming down', () => {
    // palm-motion draws the pair at 0ms and at 60ms, and both down at 180ms.
    expect(dealStyle(1, play, 0)?.animationDelay).toBe('300ms')
    const secondLands = MOTION.blind.beat + MOTION.deal.gap + MOTION.deal.card
    expect(secondLands - MOTION.blind.beat).toBe(180)
  })

  it('falls straight down from the middle of the table, as a length', () => {
    const fall = HAND_CY - DECK_CY
    expect(fall).toBe(290)
    const style = dealStyle(0, play, fall) as Record<string, unknown>
    expect(style['--deal-from']).toBe('calc(100dvh / 844 * -290)')
    // Nothing turns and nothing bounces: one property, one easing, no keyframe
    // of its own beyond where the card starts.
    expect(style.animationName).toBe('deal')
    expect(style.animationTimingFunction).toBe('var(--ease-out)')
    expect(style.animationFillMode).toBe('both')
  })

  it('turns the face over about the top edge in two halves', () => {
    expect(play.flip.half * 2).toBe(MOTION.flip.total)
    // Opening: the back folds away first, then the face is laid down.
    const opening = flipStyle(true, play)
    expect(opening.back.transform).toBe('rotateX(90deg)')
    expect(opening.face.transform).toBe('none')
    expect(opening.back.transition).toBe('transform 80ms var(--ease-out) 0ms')
    expect(opening.face.transition).toBe('transform 80ms var(--ease-out) 80ms')
    // Closing runs the other way round, so the back is what comes back.
    const closing = flipStyle(false, play)
    expect(closing.face.transition).toBe('transform 80ms var(--ease-out) 0ms')
    expect(closing.back.transition).toBe('transform 80ms var(--ease-out) 80ms')
    // The hinge is the card's own top edge, which is what makes the corner the
    // rank is read from come down last.
    expect(opening.back.transformOrigin).toBe('top')
    expect(closing.face.transformOrigin).toBe('top')
  })
})

describe('a phone that asked for no movement', () => {
  it('has nothing travelling and nothing waiting', () => {
    expect(still.blind).toEqual({ beat: 0, travel: 0, lands: { small: 0, big: 0 } })
    expect(still.deal).toEqual({ card: 0, gap: 0, startsAt: 0 })
    expect(still.flip).toEqual({ total: 0, half: 0 })
  })

  it('draws every state on the first paint instead', () => {
    // No entry animation for the blind or the deal, and no transition on the
    // turn: the card is simply face down until it is turned over.
    expect(blindStyle('big', still)).toBeUndefined()
    expect(dealStyle(0, still, HAND_CY - DECK_CY)).toBeUndefined()
    const turn = flipStyle(true, still)
    expect(turn.back.transition).toBeUndefined()
    expect(turn.face.transition).toBeUndefined()
    expect(turn.back.transform).toBe('rotateX(90deg)')
    expect(turn.face.transform).toBe('none')
  })
})
