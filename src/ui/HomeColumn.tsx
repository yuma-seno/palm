import { useSyncExternalStore, type ReactNode } from 'react'
import { installSnapshot, subscribeInstall } from '../install'
import { y } from './design'
import { INSTALL_BAR_H } from './Install'

/**
 * The line under the header: the word ends at 79, and the first row keeps 5 of
 * air beneath it. The column is clipped here and its first row never starts
 * above it, so the two are one figure.
 */
const HEADER_BOTTOM = 84

/**
 * How the two home screens stack their cards (palm-home).
 *
 * Each card used to sit at its own absolute y, a proportion of a screen 844
 * tall. Only the position shrank with the screen — a card keeps its height — so
 * from about 800 the second row landed on the first, and by about 670 the last
 * row was under the install bar. A column of fixed-height rows is placed by the
 * row above it instead, which is a distance no screen height can close.
 *
 * What does give way is the air above the first card: it is the design's 226 at
 * 844, and a short screen spends it before the rows would have to scroll — down
 * to the header, where the column scrolls the overflow instead.
 */
export function HomeColumn({ children }: { children: ReactNode }) {
  // The foot is the bar's own space, kept clear so a column that does scroll
  // ends above the bar rather than under it. No bar, no space: an installed app
  // would otherwise carry a gap it has nothing to put in.
  const installable = useSyncExternalStore(subscribeInstall, installSnapshot) !== 'none'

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
        clipPath: `inset(${HEADER_BOTTOM}px 0 0 0)`,
      }}
    >
      {/* A row rather than padding on the column: y() is a percentage height, and
          it resolves against the content box — padding would shrink the very
          figure it is measured from. */}
      <div style={{ height: y(226), minHeight: HEADER_BOTTOM, flex: '0 1 auto' }} />
      {children}
      {installable && (
        <div
          style={{
            // The bar, the 2 the mock-up leaves under it, and 12 of air.
            height: `calc(var(--safe-bottom) + ${INSTALL_BAR_H + 14}px)`,
            flexShrink: 0,
          }}
        />
      )}
    </div>
  )
}

/**
 * One card's row: a box of the card's own height that takes part in the column.
 * TableCard places itself against its nearest positioned ancestor at an absolute
 * y, so inside a slot it fills the slot from the top — which is why it is given
 * `top={0}` and the slot is given the height.
 */
export function CardSlot({
  height,
  gap = 0,
  children,
}: {
  height: number
  /** The space above the card, as palm-home draws it. */
  gap?: number
  children: ReactNode
}) {
  return (
    <div style={{ position: 'relative', height, marginTop: gap, flexShrink: 0 }}>
      {children}
    </div>
  )
}
