import { expect, test } from 'vitest'
import { afterCreate, parseRoute, path, roomCodeFrom, roomCodeInput } from '../src/routes'

test('the two tops are two routes', () => {
  expect(parseRoute('/')).toEqual({ name: 'home' })
  expect(parseRoute('/me')).toEqual({ name: 'me' })
  expect(path.home).toBe('/')
  expect(path.me).toBe('/me')
})

test('the statistics screen is its own route', () => {
  expect(parseRoute('/stats')).toEqual({ name: 'stats' })
  expect(path.stats).toBe('/stats')
})

test('the screens that were already there keep their paths', () => {
  expect(parseRoute('/new')).toEqual({ name: 'create' })
  expect(parseRoute('/scan')).toEqual({ name: 'scan' })
  expect(parseRoute('/r/7QF2')).toEqual({ name: 'room', code: '7QF2' })
  expect(parseRoute('/r/7QF2/')).toEqual({ name: 'room', code: '7QF2' })
})

test('a path that only starts like one of them is the top', () => {
  for (const pathname of ['/medi', '/meme', '/newer', '/scanner', '/r', '/dev/']) {
    expect(parseRoute(pathname)).toEqual({ name: 'home' })
  }
})

test('a room code with an escape in it is decoded once', () => {
  expect(parseRoute('/r/%E3%81%82')).toEqual({ name: 'room', code: 'あ' })
})

test('the dealer screen is its own address for the same room', () => {
  expect(path.dealer('7QF2')).toBe('/r/7QF2/dealer')
  expect(parseRoute('/r/7QF2/dealer')).toEqual({ name: 'dealer', code: '7QF2' })
  expect(parseRoute('/r/7QF2/dealer/')).toEqual({ name: 'dealer', code: '7QF2' })
  // The shared link is still the players' one, and a stray tail is not a route.
  expect(parseRoute('/r/7QF2')).toEqual({ name: 'room', code: '7QF2' })
  expect(parseRoute('/r/7QF2/table')).toEqual({ name: 'room', code: '7QF2' })
})

test('the code field holds half-width alphanumerics only', () => {
  // A Japanese IME delivers these; the field folds them instead of failing later.
  expect(roomCodeInput('７ｑｆ２')).toBe('7QF2')
  expect(roomCodeInput('ａ Ｂ－ｃ＿ｄ')).toBe('ABCD')
  expect(roomCodeInput('あいうえお')).toBe('')
  expect(roomCodeInput('ｱｲｳ')).toBe('')
})

test('the code field stops at the longest code after folding', () => {
  expect(roomCodeInput('1234567890')).toBe('12345678')
  expect(roomCodeInput('１２３４５６７８９')).toBe('12345678')
  // One character that normalises to several must not slip past the limit.
  expect(roomCodeInput('㎏㎏㎏㎏㎏')).toBe('KGKGKGKG')
})

test('what the field holds is what joining parses', () => {
  expect(roomCodeFrom(roomCodeInput('７ｑｆ２'))).toBe('7QF2')
})

test('a made room opens on the screen its kind of room has', () => {
  // The maker's own device is the board in a room with a dealer, and one of the
  // seats in a room without: a dealerless room has no such screen, so it may
  // never be opened on one.
  expect(afterCreate('dealer', '7QF2')).toBe('/r/7QF2/dealer')
  expect(afterCreate('dealerless', '7QF2')).toBe('/r/7QF2')
})
