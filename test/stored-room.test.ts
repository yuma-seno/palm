import { describe, expect, it } from 'vitest'
import { FLUSH, PAIR } from '../game/hand'
import { restoredRoom } from '../worker/room'

type Stored = Parameters<typeof restoredRoom>[0]

/**
 * A room stored before the hand's category existed: a settled hand under the old
 * field, which held the hand's name, and the value it was named from alongside.
 * Cast because the shape is one this code's own type has moved past — which is
 * the whole reason the read-back exists.
 */
const legacy = (...players: object[]): Stored =>
  ({ lastActivity: 0, game: { players } }) as unknown as Stored

describe('a room read back from storage', () => {
  it('gives a hand stored under the old field the category it was named from', () => {
    const [shown, givenUp] = restoredRoom(
      legacy(
        { seat: 0, handName: 'フラッシュ', value: { category: FLUSH, ranks: [13, 10] } },
        { seat: 1, handName: null, value: null },
      ),
    ).game.players

    expect(shown.handCategory).toBe(FLUSH)
    expect(givenUp.handCategory).toBeNull()
    // The defaults the map gave before this field existed are still there.
    expect(shown.away).toBe(false)
    expect(shown.moveTo).toBeNull()
  })

  it('keeps a category the room already stored', () => {
    const [stored] = restoredRoom(legacy({ seat: 0, handCategory: PAIR, value: null })).game.players

    expect(stored.handCategory).toBe(PAIR)
  })
})
