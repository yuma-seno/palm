import { describe, expect, it } from 'vitest'
import { blindStyle, boardPlaceStyle, boardTurnAt, dealStyle, DECK_CY, flipStyle, MOTION, timings } from './motion'

/** The motions as a phone with no preference set plays them. */
const play = timings(false)
/** The same, for a phone that asked for no movement (prefers-reduced-motion). */
const still = timings(true)

describe('a street laid on the board', () => {
  it('lays every card of the street down before the first turns over', () => {
    // A flop is three cards placed one at a time and then three turns: a card
    // that turned while another was still on its way down would be two things
    // moving at once (issue #226, and palm-motion's one thing at a time).
    const flopDown = play.board.placeGap * 2 + play.board.place
    const firstTurned = boardTurnAt(0, play, 3)
    const lastTurned = boardTurnAt(2, play, 3)
    expect(flopDown).toBe(440)
    expect(firstTurned.startsAt).toBe(flopDown + play.board.hold)
    expect(lastTurned.startsAt).toBeGreaterThan(firstTurned.startsAt)
  })

  it('turns the cards in the order they were laid, a beat apart', () => {
    const [first, second, third] = [0, 1, 2].map((order) => boardTurnAt(order, play, 3))
    expect(second.startsAt - first.startsAt).toBe(play.board.turnGap)
    expect(third.startsAt - second.startsAt).toBe(play.board.turnGap)
    // The turns overlap, as the deal's own cards do: a street turns as one
    // cascade, and the last of it is over in 1040ms from the first card leaving.
    expect(first.endsAt).toBeGreaterThan(second.startsAt)
    expect(third.endsAt).toBe(1040)
  })

  it('lays the card down from above the row, a card\u2019s height away', () => {
    expect(boardPlaceStyle(0, play)?.animationDelay).toBe('0ms')
    expect(boardPlaceStyle(2, play)?.animationDelay).toBe('180ms')
    expect(boardPlaceStyle(0, play)?.animationName).toBe('board-deal')
    // The distance is in the keyframe, so one style serves a 140px card on the
    // dealer's board and a 62px one on a phone.
    expect(boardPlaceStyle(0, play)).not.toHaveProperty('--deal-from')
  })

  it('is already on the table when the phone asked for no movement', () => {
    expect(still.board).toEqual({ place: 0, placeGap: 0, hold: 0, turn: 0, turnGap: 0 })
    expect(boardPlaceStyle(0, still)).toBeUndefined()
    expect(boardTurnAt(0, still)).toEqual({ startsAt: 0, endsAt: 0 })
  })
})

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
    const opening = flipStyle(true, play.flip.half)
    expect(opening.back.transform).toBe('rotateX(90deg)')
    expect(opening.face.transform).toBe('none')
    expect(opening.back.transition).toBe('transform 80ms var(--ease-out) 0ms')
    expect(opening.face.transition).toBe('transform 80ms var(--ease-out) 80ms')
    // Closing runs the other way round, so the back is what comes back.
    const closing = flipStyle(false, play.flip.half)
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
    const turn = flipStyle(true, still.flip.half)
    expect(turn.back.transition).toBeUndefined()
    expect(turn.face.transition).toBeUndefined()
    expect(turn.back.transform).toBe('rotateX(90deg)')
    expect(turn.face.transform).toBe('none')
  })
})
