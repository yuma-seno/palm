import { describe, expect, it } from 'vitest'
import { decode, encode } from './room'

/**
 * The one message designs/134 adds to what this client reads. A request to move
 * is answered by the snapshot that follows it (the seat, and the seat it waits
 * for), so nothing about it is kept here; a request the deal dropped is the one
 * thing no snapshot can say, because by then it is simply not happening.
 */
describe('the seat being moved', () => {
  it('is asked for with the seat number the room counts in', () => {
    expect(encode({ type: 'move', seat: 3 })).toBe('{"type":"move","seat":3}')
  })

  it('is taken back by asking for no seat', () => {
    // The cancel rides on the same message as the request: a seat, or none.
    expect(encode({ type: 'move', seat: null })).toBe('{"type":"move","seat":null}')
  })

  it('says which seat it wanted when the deal dropped it', () => {
    expect(decode('{"type":"move_cancelled","from":0,"to":6,"code":"seat_taken"}')).toEqual({
      type: 'move_cancelled',
      from: 0,
      to: 6,
      code: 'seat_taken',
    })
  })

  it('leaves the seat that changed to the snapshot that follows it', () => {
    // A move that happened is already in `state`: there is nothing here for the
    // screen to hold on to, so the announcement is not a message this side reads.
    expect(decode('{"type":"move_applied","from":0,"to":6}')).toBeNull()
    expect(decode('{"type":"move","status":"pending","from":0,"to":6}')).toBeNull()
  })

  it('does not read a dropped move that names no seat', () => {
    expect(decode('{"type":"move_cancelled","code":"seat_taken"}')).toBeNull()
  })
})
