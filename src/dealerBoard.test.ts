import { describe, expect, it } from 'vitest'
import { boardBox } from './dealerBoard'

describe('boardBox', () => {
  it('turns the board on the spot for a phone held upright', () => {
    expect(boardBox(390, 844)).toEqual({ turned: true, width: 844, height: 390 })
  })

  it('leaves a phone already held sideways as it is', () => {
    expect(boardBox(844, 390)).toEqual({ turned: false, width: 844, height: 390 })
  })

  it('has no long edge to turn on a square screen', () => {
    expect(boardBox(500, 500)).toEqual({ turned: false, width: 500, height: 500 })
  })
})
