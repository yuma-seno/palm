import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { SeatMap } from './SeatMap'

/**
 * The four marks a seat can carry (designs/134, palm-away-states): an outline,
 * a face, the paper this device sits on, and the 朱 ring it is moving to. They
 * are read off the markup because the difference between them is the only thing
 * this component is.
 */
const markup = (props: Partial<Parameters<typeof SeatMap>[0]> = {}) =>
  renderToStaticMarkup(
    createElement(SeatMap, {
      seats: 6,
      taken: [false, true, true, false, false, false],
      mine: 2,
      chosen: 4,
      ...props,
    }),
  )

/** The button of one seat, as the browser would receive it. */
function seatTag(html: string, seat: number): string {
  const at = html.indexOf(`aria-label="${seat}番"`)
  return html.slice(html.lastIndexOf('<', at), html.indexOf('>', at) + 1)
}

describe('the seat ring', () => {
  it('draws the seat this device holds on paper, with ink for its number', () => {
    expect(seatTag(markup(), 3)).toContain('background:var(--fg)')
    expect(seatTag(markup(), 3)).toContain('color:var(--ink-on-paper)')
    expect(seatTag(markup(), 3)).toContain('font-size:calc(var(--u) * 13);font-weight:700')
  })

  it('draws the seat it is moving to as a 朱 ring with a halo, never a disc', () => {
    const target = seatTag(markup(), 5)
    expect(target).toContain('border:2px solid var(--acc)')
    // A hairline at r30 frames the ring at r22; a filled halo would read as a
    // second disc and be mistaken for the seat already held.
    expect(target).toContain('outline:1px solid rgba(238, 90, 60, 0.28)')
    // …and the halo frames it at the frame's scale, so the two rings stay 7
    // design px apart at any size the seat is drawn at.
    expect(target).toContain('outline-offset:calc(var(--u) * 7)')
    expect(target).toContain('color:var(--acc)')
    expect(target).not.toContain('background:var(--fg)')
  })

  it('draws a seat with somebody in it as a face, and an empty one as a ring', () => {
    expect(seatTag(markup(), 2)).toContain('background:var(--bg-600)')
    expect(seatTag(markup(), 2)).toContain('font-size:calc(var(--u) * 11);font-weight:600')
    expect(seatTag(markup(), 1)).toContain('border:1px solid rgba(246, 244, 238, 0.22)')
    expect(seatTag(markup(), 1)).toContain('color:var(--muted)')
    expect(seatTag(markup(), 1)).toContain('font-size:calc(var(--u) * 11);font-weight:500')
  })

  it('sizes every seat at r22', () => {
    expect(seatTag(markup(), 1)).toContain('width:calc(var(--u) * 44);height:calc(var(--u) * 44)')
  })

  it('lets this device press its own seat only where that means “stay”', () => {
    // On the move sheet the seat you hold is the way to say "stay here", so it is
    // pressable there.
    const sheet = markup({ onChoose: () => undefined, stayPressable: true })
    expect(seatTag(sheet, 3)).not.toContain('disabled')
    expect(seatTag(sheet, 2)).toContain('disabled')
  })

  it('leaves the seat this device holds alone everywhere else', () => {
    // The room refuses a move to the seat you are sitting in, so a ring that
    // offered it would answer nothing. The waiting screen draws the same ring.
    const ring = markup({ onChoose: () => undefined })
    expect(seatTag(ring, 3)).toContain('disabled')
    expect(seatTag(ring, 1)).not.toContain('disabled')
  })

  it('carries the name a screen gives the ring, and nothing when it gives none', () => {
    // A seat's name is only its number and a taken seat is told as `disabled`, so
    // how many are filled is drawn as a face and told as the ring's own name.
    // The screen that knows the count passes it; the chooser does not have one.
    expect(markup({ label: '2人が着席' })).toContain('role="group" aria-label="2人が着席"')
    expect(markup()).not.toContain('人が着席')
  })

  it('draws the move sheet’s plate on the seat ring and filled', () => {
    // The sheet's oval is the seats' own (designs/134), and it is a surface
    // rather than the table seen from above.
    const plate = markup({ plate: true })
    expect(plate).toContain('background:var(--bg-900)')
    const oval = plate.slice(0, plate.indexOf('<button'))
    expect(oval).toContain('top:calc(100% / 844 * 334)')
  })
})
