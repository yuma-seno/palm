import { describe, expect, it } from 'vitest'
import { moveWords } from './move'

/**
 * The sheet's two lines (designs/134, palm-seat-move): the pill and the note.
 * What they say is the whole question the sheet asks, so it is measured here
 * rather than read off the markup.
 */
const words = (chosen: number, extra: Partial<Parameters<typeof moveWords>[0]> = {}) =>
  moveWords({ chosen, seat: 2, taken: [false, false, true, false, false, false], isTurn: false, ...extra })

describe('the move sheet', () => {
  it('asks to move to an empty seat', () => {
    expect(words(4)).toMatchObject({ label: '5番へ移動', enabled: true, note: '次のハンドから' })
  })

  it('does not ask for the seat this device is already in', () => {
    // 〔今の席です〕 is the answer to opening the sheet and leaving the finger
    // where it is: the seat number and the pill both say nothing is being asked.
    expect(words(2)).toMatchObject({ label: '今の席です', enabled: false })
  })

  it('will not ask for a seat somebody else holds', () => {
    expect(words(3, { taken: [false, false, false, true, false, false] })).toMatchObject({
      label: 'その席は埋まっています',
      enabled: false,
      note: 'その席は埋まっています',
      noteAccent: true,
    })
  })

  it('says whose turn it is before anything else about the seat', () => {
    // Your turn outranks both answers: the seat being played is the one you
    // are in, which is what a move waits for.
    expect(words(4, { isTurn: true })).toMatchObject({ note: 'あなたの番です', noteAccent: true })
    expect(words(2, { isTurn: true })).toMatchObject({ note: 'あなたの番です', noteAccent: true })
  })

  it('leaves the plain answer in the ground’s grey', () => {
    expect(words(4).noteAccent).toBe(false)
  })

  it('takes the waiting request back from the seat it is asking for', () => {
    // Asking for that seat again would change nothing, so the pill there is the
    // way out of it: the seat under the finger is the one the request named.
    expect(words(4, { pending: 4 })).toMatchObject({
      label: '移動をやめる',
      enabled: true,
      withdraw: true,
    })
  })

  it('asks for any other seat while one is waiting', () => {
    // A second seat replaces the request rather than waiting beside it.
    expect(words(5, { pending: 4 })).toMatchObject({
      label: '6番へ移動',
      enabled: true,
      withdraw: false,
    })
  })
})
