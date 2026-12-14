import { expect, test } from 'vitest'
import { betAction, clampRemembered, formatAmount, formatMultiple } from '../src/game'
import { backoff, decode, encode } from '../src/room'

test('amounts are grouped and carry no currency sign', () => {
  expect(formatAmount(1250, 'en')).toBe('1,250')
  expect(formatAmount(0, 'en')).toBe('0')
  // The grouping is the language's: a thousand is a dot in Portuguese.
  expect(formatAmount(1250, 'pt-BR')).toBe('1.250')
})

test('a multiple reads as a number of the bet', () => {
  expect(formatMultiple(0.5)).toBe('0.5')
  expect(formatMultiple(1)).toBe('1')
  expect(formatMultiple(1.5)).toBe('1.5')
  expect(formatMultiple(3)).toBe('3')
  // Chips are whole, so a multiple of an odd bet keeps to one decimal.
  expect(formatMultiple(125 / 50)).toBe('2.5')
  expect(formatMultiple(70 / 30)).toBe('2.3')
})

test('the whole stack is an all-in, not a bet of the same size', () => {
  expect(betAction(1250, 1250)).toBe('allin')
  expect(betAction(1200, 1250)).toBe('bet')
})

test('a seat remembered from a bigger table is brought inside this one', () => {
  // A room code can come back in use after its TTL with fewer seats than the
  // seat this tab remembers. `clampRemembered` keeps a seat inside the table
  // and sends one past its end back to 0, which is where the chooser opens.
  expect(clampRemembered(5, 2)).toBe(0)
  expect(clampRemembered(1, 2)).toBe(1)
  expect(clampRemembered(0, 6)).toBe(0)
  expect(clampRemembered(-1, 6)).toBe(0)
  expect(clampRemembered(1.5, 6)).toBe(0)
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
