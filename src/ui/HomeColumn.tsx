import type { ReactNode } from 'react'
import { INSTALL_BAR_H } from './Install'
import { u } from './design'

/**
 * The line under the header: the word ends at 79, and the first row keeps 5 of
 * air beneath it. The column is clipped here and its first row never starts
 * above it, so the two are one figure.
 */
const HEADER_BOTTOM = 84

/** What every pair of cards in the block keeps between them. */
const GAP = 20

/**
 * How the two home screens stack their cards (palm-home, palm-home-me).
 *
 * Each card used to sit at its own absolute y, a proportion of a screen 844
 * tall. Only the position shrank with the screen — a card keeps its height — so
 * from about 800 the second row landed on the first, and by about 670 the last
 * row was under the install bar. The cards are one block of fixed-height rows
 * now, and what the screen's height decides is the air above and below it: the
 * block sits in the middle of the room left between the header's line and the
 * foot the install bar occupies, which is where the design draws it — 167 above
 * and below on 01, 83 on 01m.
 *
 * That foot is kept whether or not the bar is on screen: the bar is an offer
 * that comes and goes, and the air the design gives the block is measured from
 * where it sits. A row that grew only when the bar was there would move every
 * card the moment the app was installed.
 *
 * The air is two growing rows rather than `justify-content: center`, which an
 * overflow would make unreachable: a row that grows from nothing is nothing
 * when there is no room for it, so a short screen spends the air first and
 * scrolls the block, and nothing is lost above a column that scrolls.
 */
export function HomeColumn({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        overflowY: 'auto',
        // Below the header, not over it: on a screen short enough to scroll, a
        // row would otherwise slide through the word and the mark, which have no
        // ground of their own to pass behind. Nothing is clipped at rest — the
        // first row never starts above this line.
        clipPath: `inset(${u(HEADER_BOTTOM)} 0 0 0)`,
        // The two lines the block is centred between are padding rather than
        // rows, so the content box is the room the block has and the two
        // growing rows below split what of it is left. The bar's 2 is the gap
        // the mock-up leaves between it and the home indicator.
        paddingTop: u(HEADER_BOTTOM),
        paddingBottom: `calc(var(--safe-bottom) + ${u(INSTALL_BAR_H + 2)})`,
      }}
    >
      <div style={{ flex: '1 1 0' }} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: u(GAP), flexShrink: 0 }}>
        {children}
      </div>
      <div style={{ flex: '1 1 0' }} />
    </div>
  )
}

/**
 * One card's row: a box of the card's own height that takes part in the column.
 * TableCard places itself against its nearest positioned ancestor at an absolute
 * y, so inside a slot it fills the slot from the top — which is why it is given
 * `top={0}` and the slot is given the height.
 */
export function CardSlot({ height, children }: { height: number; children: ReactNode }) {
  return <div style={{ position: 'relative', height: u(height), flexShrink: 0 }}>{children}</div>
}
