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
      taken: [false, true, false, false, false, false],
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
    expect(seatTag(markup(), 3)).toContain('font-size:13px;font-weight:700')
  })

  it('draws the seat it is moving to as a 朱 ring with a halo, never a disc', () => {
    const target = seatTag(markup(), 5)
    expect(target).toContain('border:2px solid var(--acc)')
    // A hairline at r30 frames the ring at r22; a filled halo would read as a
    // second disc and be mistaken for the seat already held.
    expect(target).toContain('outline:1px solid rgba(238, 90, 60, 0.28)')
    expect(target).toContain('outline-offset:7px')
    expect(target).toContain('color:var(--acc)')
    expect(target).not.toContain('background:var(--fg)')
  })

  it('draws a seat with somebody in it as a face, and an empty one as a ring', () => {
    expect(seatTag(markup(), 2)).toContain('background:var(--bg-600)')
    expect(seatTag(markup(), 2)).toContain('font-size:11px;font-weight:600')
    expect(seatTag(markup(), 1)).toContain('border:1px solid rgba(246, 244, 238, 0.22)')
    expect(seatTag(markup(), 1)).toContain('color:var(--muted)')
    expect(seatTag(markup(), 1)).toContain('font-size:11px;font-weight:500')
  })

  it('sizes every seat at r22', () => {
    expect(seatTag(markup(), 1)).toContain('width:44px;height:44px')
  })

  it('lets this device press its own seat but not somebody else’s', () => {
    // On the move sheet the seat you hold is the way to say "stay here", so it
    // is pressable; the taken seat beside it is not.
    const pressable = markup({ onChoose: () => undefined })
    expect(seatTag(pressable, 3)).not.toContain('disabled')
    expect(seatTag(pressable, 2)).toContain('disabled')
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
