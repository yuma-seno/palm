import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { SeatMap } from './SeatMap'
import i18next from 'i18next'
import { ja } from '../i18n/locales/ja'
import { speak } from '../i18n/testing'

// The dictionary, before anything below is drawn: these fixtures are rendered at
// import time, and a screen drawn without it says the key instead of the word.
await speak('ja')

/**
 * The four marks a seat can carry (designs/249 v4, seat-states): an outline, a
 * face, the paper this device sits on, and the accent ring it is asking for. They are
 * read off the markup because the difference between them is the only thing this
 * component is.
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
  const at = html.indexOf(`aria-label="${i18next.t('seat.number', { seat })}"`)
  return html.slice(html.lastIndexOf('<', at), html.indexOf('>', at) + 1)
}

/** The table itself: the one element drawn on the ring's middle. */
function tableTag(html: string): string {
  const at = html.indexOf('border:1px solid rgba(246, 244, 238, 0.13)')
  return html.slice(html.lastIndexOf('<', at), html.indexOf('>', at) + 1)
}

describe('the ring of seats', () => {
  it('draws the seat this device holds on paper, with ink for its number', () => {
    const mine = seatTag(markup(), 3)
    expect(mine).toContain('background:var(--fg)')
    expect(mine).toContain('color:var(--ink-on-paper)')
    expect(mine).toContain('font-size:calc(var(--u) * 18);font-weight:700')
  })

  it('draws the seat it is asking for as an accent ring on the ground, never a disc', () => {
    const asked = seatTag(markup(), 5)
    expect(asked).toContain('border:2px solid var(--acc)')
    expect(asked).toContain('color:var(--acc)')
    expect(asked).toContain('font-size:calc(var(--u) * 20);font-weight:500')
    // A hairline at r28 frames the ring at r22; a filled halo would read as a
    // second disc and be mistaken for the seat already held.
    expect(asked).toContain('outline:1px solid rgba(238, 90, 60, 0.16)')
    expect(asked).toContain('outline-offset:calc(var(--u) * 6)')
    expect(asked).not.toContain('background:var(--fg)')
  })

  it('draws a seat with somebody in it as a face, and an empty one as a hairline', () => {
    const taken = seatTag(markup(), 2)
    expect(taken).toContain('background:var(--bg-700)')
    expect(taken).toContain('font-size:calc(var(--u) * 20);font-weight:400')
    expect(taken).toContain('border:1px solid rgba(246, 244, 238, 0.26)')
    const empty = seatTag(markup(), 1)
    expect(empty).toContain('border:1px solid rgba(246, 244, 238, 0.12)')
    expect(empty).toContain('color:rgba(246, 244, 238, 0.45)')
    expect(empty).toContain('font-size:calc(var(--u) * 20);font-weight:300')
  })

  it('sizes every seat at 44, which is the number as well as the target', () => {
    expect(seatTag(markup(), 1)).toContain('width:calc(var(--u) * 44);height:calc(var(--u) * 44)')
    expect(seatTag(markup(), 3)).toContain('width:calc(var(--u) * 44);height:calc(var(--u) * 44)')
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
    const label = i18next.t('wait.seated', { seated: 2 })
    expect(markup({ label })).toContain(`role="group" aria-label="${label}"`)
    expect(markup()).not.toContain(ja.wait.seated.split('{{seated}}')[1])
  })
})

describe('the table the seats stand round', () => {
  it('is one hairline stadium, with no face on it', () => {
    // designs/249 v4 dropped the second outline the old table had: a face and a
    // line inside it made the screen heavy, and the seats are what it is about.
    const html = markup()
    expect(tableTag(html)).toContain('border:1px solid rgba(246, 244, 238, 0.13)')
    expect(html.split('rgba(246, 244, 238, 0.13)').length - 1).toBe(1)
    expect(tableTag(html)).toContain('width:calc(var(--u) * 260)')
    expect(tableTag(html)).toContain('height:calc(var(--u) * 184)')
    expect(tableTag(html)).toContain('border-radius:calc(var(--u) * 92)')
    expect(tableTag(html)).not.toContain('background')
  })

  it('takes the room the seats round it need, and no more', () => {
    // 184 of table, 28 of air either side, and a seat's 22 beyond that.
    expect(markup()).toContain('height:calc(var(--u) * 284)')
  })

  it('is filled only where it is the surface the seats stand on', () => {
    // The move sheet draws the same table as the plate under its seats.
    expect(markup({ plate: true })).toContain('background:var(--bg-900)')
    expect(markup()).not.toContain('background:var(--bg-900)')
  })
})
