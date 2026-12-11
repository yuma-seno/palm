import { expect, test } from 'vitest'
import {
  amountFromDrag,
  betAction,
  betScale,
  clampRemembered,
  formatAmount,
  formatMultiple,
  formatSigned,
  seatAt,
  SEATS,
  snapAmount,
} from '../src/game'
import { backoff, decode, encode } from '../src/room'

/**
 * A bet into a 600 pot, with 100 as the smallest bet and a 1,800 stack: the
 * reference is half the pot, and every notch is another half pot.
 */
const bet = {
  startY: 792,
  lineY: 330,
  topY: 210,
  min: 100,
  max: 1800,
  unit: 600,
  reference: 300,
}

/** The same table with 200 already bet, so the reference is 600 — three times it. */
const raise = { ...bet, min: 400, unit: 200, reference: 600 }

test('amounts are grouped and carry no currency sign', () => {
  expect(formatAmount(1250)).toBe('1,250')
  expect(formatAmount(0)).toBe('0')
  expect(formatSigned(375)).toBe('+375')
  expect(formatSigned(-375)).toBe('-375')
})

test('a multiple reads as a number of the pot or of the bet', () => {
  expect(formatMultiple(0.5)).toBe('0.5')
  expect(formatMultiple(1)).toBe('1')
  expect(formatMultiple(1.5)).toBe('1.5')
  expect(formatMultiple(3)).toBe('3')
  // Chips are whole, so a multiple of an odd pot keeps to one decimal.
  expect(formatMultiple(125 / 50)).toBe('2.5')
  expect(formatMultiple(70 / 30)).toBe('2.3')
})

test('a bet counts in pots and a raise in the bet it has to beat', () => {
  expect(betScale({ pot: 600, currentBet: 0, callAmount: 0 })).toEqual({
    of: 'pot',
    unit: 600,
    reference: 300,
  })
  expect(betScale({ pot: 600, currentBet: 200, callAmount: 200 })).toEqual({
    of: 'bet',
    unit: 200,
    reference: 600,
  })
})

test('nothing to call is a bet, even with chips already out', () => {
  // The big blind checking its option has 20 out and 0 to call: three times the
  // bet would be three times a bet nobody made.
  expect(betScale({ pot: 30, currentBet: 20, callAmount: 0 })).toMatchObject({ of: 'pot' })
})

test('the amount snaps to half a unit, no smaller than the minimum and no bigger than the stack', () => {
  const range = { min: 100, max: 1800, unit: 600 }
  expect(snapAmount(10, range)).toBe(100)
  expect(snapAmount(160, range)).toBe(300)
  expect(snapAmount(140, range)).toBe(100)
  expect(snapAmount(340, range)).toBe(300)
  expect(snapAmount(460, range)).toBe(600)
  expect(snapAmount(1700, range)).toBe(1800)
  expect(snapAmount(9000, range)).toBe(1800)
  // A stack that is not a multiple of the notch is still the whole stack.
  expect(snapAmount(1700, { ...range, max: 1700 })).toBe(1700)
  // An odd unit leaves half-chip notches: the amount lands on a whole chip.
  expect(snapAmount(19, { min: 1, max: 100, unit: 25 })).toBe(25)
  expect(snapAmount(18, { min: 1, max: 100, unit: 25 })).toBe(13)
})

test('chips are worth nothing until they leave the stack', () => {
  expect(amountFromDrag(792, bet)).toBe(0)
  expect(amountFromDrag(850, bet)).toBe(0)
})

test('the smallest bet is asked for as soon as the chips leave the stack', () => {
  expect(amountFromDrag(780, bet)).toBe(100)
  expect(amountFromDrag(780, raise)).toBe(400)
})

test('the commit line asks for the reference: half the pot, or three times the bet', () => {
  expect(amountFromDrag(330, bet)).toBe(300)
  expect(amountFromDrag(330, raise)).toBe(600)
})

test('the whole stack arrives at the band above the line, not at the top of the screen', () => {
  expect(amountFromDrag(210, bet)).toBe(1800)
  expect(amountFromDrag(150, bet)).toBe(1800)
  expect(amountFromDrag(0, bet)).toBe(1800)
  // A stack that is not on the notch is still reachable, all-in.
  expect(amountFromDrag(210, { ...bet, max: 1700 })).toBe(1700)
})

test('below the line the amount climbs to the reference instead of snapping', () => {
  // A release short of the line sends nothing, and the first notch of the grid
  // is the reference itself: inside the travel the number is a way up.
  expect(amountFromDrag(600, bet)).toBe(125)
  expect(amountFromDrag(500, bet)).toBe(190)
  expect(amountFromDrag(400, bet)).toBe(255)
})

test('every amount a release can send is a notch of the reference', () => {
  let previous = 0
  for (let y = 800; y >= 0; y -= 3) {
    const amount = amountFromDrag(y, bet)
    expect(amount).toBeGreaterThanOrEqual(previous)
    expect(amount === 0 || amount >= Math.min(bet.min, bet.max)).toBe(true)
    expect(amount).toBeLessThanOrEqual(bet.max)
    // Above the line — and at it, where a release commits — the amount is a
    // multiple of half the pot, or the two ends the table sets itself.
    if (y <= bet.lineY && amount !== bet.min && amount !== bet.max) {
      expect(amount % (bet.unit / 2)).toBe(0)
    }
    previous = amount
  }
})

test('the band above the line is where the pot multiples are chosen', () => {
  // Below the line the amount is a way up to the reference; above it the
  // multiples of half the pot come one after the other, and the whole stack is
  // the far edge of that band.
  const above = [300, 290, 280, 270, 260, 250, 240, 230, 220, 210].map((y) =>
    amountFromDrag(y, bet),
  )
  expect(new Set(above).size).toBeGreaterThan(3)
  expect(above.at(-1)).toBe(1800)
})

test('carrying the whole stack is an all-in, not a bet', () => {
  expect(betAction(1250, 1250)).toBe('allin')
  expect(betAction(1200, 1250)).toBe('bet')
})

test('the socket speaks the two documented client messages', () => {
  expect(encode({ type: 'join', seat: 3 })).toBe('{"type":"join","seat":3}')
  expect(encode({ type: 'action', action: 'bet', amount: 400 })).toBe(
    '{"type":"action","action":"bet","amount":400}',
  )
})

test('a state and an error are messages; anything else is dropped', () => {
  expect(decode('{"type":"state","state":{"roomId":"7QF2"}}')).toEqual({
    type: 'state',
    state: { roomId: '7QF2' },
  })
  expect(decode('{"type":"error","code":"seat_taken"}')).toEqual({
    type: 'error',
    code: 'seat_taken',
  })
  expect(decode('{"type":"state"}')).toBeNull()
  expect(decode('{"type":"other"}')).toBeNull()
  expect(decode('not json')).toBeNull()
})

test('reconnection backs off and then holds at eight seconds', () => {
  expect([0, 1, 2, 3, 4, 5, 6].map(backoff)).toEqual([500, 1000, 2000, 4000, 8000, 8000, 8000])
})

test('a seat that is taken moves the player one seat round the table, then the room is full', () => {
  // 0 is the seat the player hoped for; each refusal is one seat further on.
  expect(seatAt(0, 0, SEATS)).toBe(0)
  expect(seatAt(0, 1, SEATS)).toBe(1)
  expect(seatAt(8, 1, SEATS)).toBe(0)
  expect(seatAt(8, 2, SEATS)).toBe(1)
  // Nine seats: every one of them has been refused by the tenth try.
  expect(seatAt(3, SEATS - 1, SEATS)).toBe(2)
  expect(seatAt(3, SEATS, SEATS)).toBeNull()
})

test('the walk stops at the size of the room, not at the biggest table there is', () => {
  const asked: number[] = []
  for (let attempt = 0; ; attempt += 1) {
    const seat = seatAt(4, attempt, 6)
    if (seat === null) break
    asked.push(seat)
  }
  // Every seat of a six-seat room once, and the seventh try is a full table.
  expect(asked).toEqual([4, 5, 0, 1, 2, 3])
})

test('a seat remembered from a bigger table starts the walk over from seat 0', () => {
  // A room code can come back in use after its TTL with fewer seats than the
  // seat this tab remembers. `clampRemembered` keeps a seat inside the table
  // and sends one past its end back to 0.
  expect(clampRemembered(5, 2)).toBe(0)
  expect(clampRemembered(1, 2)).toBe(1)
  expect(clampRemembered(0, 6)).toBe(0)
  expect(clampRemembered(-1, 6)).toBe(0)
  expect(clampRemembered(1.5, 6)).toBe(0)
})

test('a walk from a clamped seat still reaches a seat the first refusals skipped', () => {
  // Seat 0 is taken in a two-seat room and this tab remembered seat 5 from a
  // bigger table: the clamped walk starts at 0, is refused, and asks 1 —
  // which is empty — before the walk runs out.
  const asked: number[] = []
  const start = clampRemembered(5, 2)
  for (let attempt = 0; ; attempt += 1) {
    const seat = seatAt(start, attempt, 2)
    if (seat === null) break
    asked.push(seat)
    // The empty seat is found before the walk runs out, so it is seated.
    if (seat === 1) break
  }
  expect(asked).toEqual([0, 1])
})
