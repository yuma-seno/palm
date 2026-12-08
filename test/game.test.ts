import { expect, test } from 'vitest'
import { amountFromDrag, betAction, formatAmount, formatSigned } from '../src/game'
import { backoff, decode, encode } from '../src/room'

const range = { startY: 792, topY: 60, min: 300, max: 1250, step: 50 }

test('amounts are grouped and carry no currency sign', () => {
  expect(formatAmount(1250)).toBe('1,250')
  expect(formatAmount(0)).toBe('0')
  expect(formatSigned(375)).toBe('+375')
  expect(formatSigned(-375)).toBe('-375')
})

test('chips are worth nothing until they leave the stack', () => {
  expect(amountFromDrag(792, range)).toBe(0)
  expect(amountFromDrag(850, range)).toBe(0)
})

test('a carried stack is worth the smallest raise at first and all-in at the top', () => {
  expect(amountFromDrag(780, range)).toBe(300)
  expect(amountFromDrag(60, range)).toBe(1250)
  expect(amountFromDrag(0, range)).toBe(1250)
})

test('every amount is on a chip boundary and never outside the stack', () => {
  for (let y = 800; y >= 0; y -= 7) {
    const amount = amountFromDrag(y, range)
    if (amount === 0) continue
    expect(amount % range.step).toBe(0)
    expect(amount).toBeGreaterThanOrEqual(Math.min(range.min, range.max))
    expect(amount).toBeLessThanOrEqual(range.max)
  }
})

test('more travel is never worth less', () => {
  let previous = 0
  for (let y = 792; y >= 60; y -= 4) {
    const amount = amountFromDrag(y, range)
    expect(amount).toBeGreaterThanOrEqual(previous)
    previous = amount
  }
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
  expect(decode('{"type":"error","code":"seat-taken"}')).toEqual({
    type: 'error',
    code: 'seat-taken',
  })
  expect(decode('{"type":"state"}')).toBeNull()
  expect(decode('{"type":"other"}')).toBeNull()
  expect(decode('not json')).toBeNull()
})

test('reconnection backs off and then holds at eight seconds', () => {
  expect([0, 1, 2, 3, 4, 5, 6].map(backoff)).toEqual([500, 1000, 2000, 4000, 8000, 8000, 8000])
})
