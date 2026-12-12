import { useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { INSTALL_BAR_H } from './Install'
import { useUnit } from './Stage'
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
 * What share of its own size the block has room for, at most 1.
 *
 * `room` is the column's own height in the frame's pixels, header included;
 * `height` is what the block is drawn at, in design px. A block taller than the
 * room gives way as a whole rather than a row at a time — the cards and the
 * words in them shrink together, so a screen the design cannot fit on still
 * shows every card instead of scrolling the last one under the bar at the foot.
 * That is the rule the rest of a screen follows: the frame's `--u` where it has
 * the room, and less where it has not.
 */
export function blockScale(room: number, unit: number, height: number): number {
  if (room <= 0 || unit <= 0 || height <= 0) return 1
  return Math.min(1, (room - HEADER_BOTTOM * unit) / (height * unit))
}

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
 * The air is two growing rows rather than `justify-content: center`, so what is
 * left over is split above and below the block rather than piled on one side.
 * When there is nothing left over the rows are nothing, and the block gives way
 * to the room it has (`blockScale`) until it fits; `overflowY` is there for a
 * frame smaller than anything sensible, not for the design's own screens.
 */
export function HomeColumn({
  heights,
  children,
}: {
  /** What each row of the block is drawn at, in design px: see `CardSlot`. */
  heights: number[]
  children: ReactNode
}) {
  const unit = useUnit()
  const column = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState(0)

  // The row's own height is what the block has to fit in, and only the browser
  // knows it: it comes from the frame, the bar's foot and the notch's inset
  // together. It is watched as well as read, because a window dragged or a phone
  // turned changes it under the screen.
  useLayoutEffect(() => {
    const element = column.current
    if (element === null) return
    const read = () => setRoom(element.clientHeight)
    read()
    const watcher = new ResizeObserver(read)
    watcher.observe(element)
    return () => watcher.disconnect()
  }, [])

  const height = heights.reduce((total, row) => total + row, 0) + GAP * (heights.length - 1)
  const scale = blockScale(room, unit, height)

  return (
    <div
      ref={column}
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        // The foot the bar sits in is the column's own edge rather than air
        // inside it: a block taller than the room then scrolls in the room above
        // the bar, instead of passing behind a bar drawn over it. The bar's 2 is
        // the gap the mock-up leaves between it and the home indicator.
        bottom: `calc(var(--safe-bottom) + ${u(INSTALL_BAR_H + 2)})`,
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
        // growing rows below split what of it is left.
        paddingTop: u(HEADER_BOTTOM),
      }}
    >
      <div style={{ flex: '1 1 0' }} />
      {/* The block carries its own `--u`: the frame's unit when the room holds
          the block, and the share of it that fits when the room does not. */}
      <div
        style={
          {
            display: 'flex',
            flexDirection: 'column',
            gap: u(GAP),
            flexShrink: 0,
            '--u': `${unit * scale}px`,
          } as CSSProperties
        }
      >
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
