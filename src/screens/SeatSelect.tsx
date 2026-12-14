import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SeatMap } from '../table/SeatMap'
import { LeaveConfirm, clearOfFoot, footRoom } from '../ui/LeaveConfirm'
import { LiveEdge } from '../ui/LiveEdge'
import { RoomCode } from '../ui/RoomCode'
import { DESIGN_H, x, y, u, t } from '../ui/design'
import { formatAmount, type TableState } from '../game'

/**
 * 04a — choosing a seat (designs/249 v4). The room sends the table it turned out
 * to be and which of its seats are held, so the ring is drawn before anyone sits
 * down: the empty ones are outlines, the taken ones are faces, and the one your
 * finger is on is ringed in the accent.
 *
 * The screen is a column: the room's own line, the title, the ring, and the way
 * in. The ring sits between two margins that are equal by construction, so it
 * stays in the middle of what the title and the button leave whichever way the
 * frame is drawn — and the seats round it are the picture, so they are sized from
 * the table rather than from the words.
 *
 * Nothing here deals. A seat is a place to be dealt to, and the deal is the
 * dealer's, so the only two things on the screen are the seat and the way out.
 */

/**
 * Where the title's line starts and where the column under it begins: the
 * design writes the title's baseline at 100, and a line box carries a cap under
 * the box's top by about 0.88 of the type's size — so 28 of type starts at 75 and
 * the ring has the frame from 136 down.
 */
const TITLE_TOP = 75
const COLUMN_TOP = 136

/** The way in: the design's own box, at 706 of the frame's 844. */
const BUTTON_TOP = 706
const BUTTON_HEIGHT = 58

/**
 * The line under the ring, in design px: where the design writes it, and the room
 * it needs between the ring and the way in — a line of its own type and the air
 * above the button — so that a frame that lifts the button lifts the line first.
 */
const ERROR_TOP = 650
const ERROR_LINE = 16
const ERROR_GAP = 8

export function SeatSelect({
  state,
  preferred,
  error,
  onSit,
  onLeave,
  warnLostSeat = false,
  armed = false,
  sheet = false,
}: {
  state: TableState
  /** The seat this device held last time, clamped to this table. */
  preferred: number
  error: string | null
  onSit: (seat: number) => void
  onLeave: () => void
  warnLostSeat?: boolean
  /** Dev gallery only: show the way out already asking. */
  armed?: boolean
  /** Dev gallery only: show the room-code sheet already open (designs/144). */
  sheet?: boolean
}) {
  const { t: tr, i18n } = useTranslation()
  const [chosen, setChosen] = useState(preferred)
  const held = state.taken[chosen] === true
  const full = state.taken.every(Boolean)

  return (
    <div className="screen">
      <LiveEdge on={false} />

      <div
        style={{
          position: 'absolute',
          left: x(24),
          right: x(24),
          top: y(30),
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          fontSize: t(13),
          color: 'var(--muted)',
        }}
      >
        <span style={{ fontSize: t(15), fontWeight: 500, letterSpacing: '0.04em', color: 'var(--fg-64)' }}>
          <RoomCode code={state.roomId} open={sheet} />
        </span>
        <span>
          {state.smallBlind}/{state.bigBlind}
          {state.ante > 0 ? tr('common.ante', { amount: formatAmount(state.ante, i18n.language) }) : ''}
        </span>
      </div>

      <div
        style={{
          position: 'absolute',
          left: x(24),
          top: y(TITLE_TOP),
          fontSize: t(28),
          fontWeight: 300,
          lineHeight: 1,
          letterSpacing: '0.04em',
          color: 'var(--fg)',
        }}
      >
        {tr('seats.choose')}
      </div>

      {/* The ring between the two margins: `justify-content: centre` is what
          makes them one height, so a frame of another shape moves the picture
          without moving it off its middle. That foot is the way in and the way
          out's own row under it, which the frame's foot decides rather than the
          design's 138 — on a squarer frame the place alone is inside the way out. */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(COLUMN_TOP),
          bottom: `max(${y(DESIGN_H - BUTTON_TOP)}, ${footRoom(BUTTON_HEIGHT)})`,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
        }}
      >
        <SeatMap seats={state.seats} taken={state.taken} mine={null} chosen={chosen} onChoose={setChosen} />
      </div>

      {error !== null && (
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            // Where the design puts it, and never under the way in: that button is
            // lifted to the room above the way out on a squarer frame, and the
            // line is lifted with it rather than drawn on (issue #251).
            top: `min(${y(ERROR_TOP)}, ${clearOfFoot(BUTTON_HEIGHT + ERROR_GAP + ERROR_LINE)})`,
            textAlign: 'center',
            fontSize: t(13),
            color: 'var(--acc)',
          }}
        >
          {error}
        </div>
      )}

      <button
        type="button"
        disabled={held || full}
        onClick={() => onSit(chosen)}
        style={{
          position: 'absolute',
          left: u(24),
          right: u(24),
          top: `min(${y(BUTTON_TOP)}, ${clearOfFoot(BUTTON_HEIGHT)})`,
          height: u(BUTTON_HEIGHT),
          borderRadius: u(BUTTON_HEIGHT / 2),
          background: held || full ? 'var(--bg-700)' : 'var(--fg)',
          color: held || full ? 'var(--fg-50)' : 'var(--bg-950)',
          fontSize: t(17),
          letterSpacing: '0.02em',
        }}
      >
        {full ? tr('seats.full') : held ? tr('move.occupied') : tr('seats.sit', { seat: chosen + 1 })}
      </button>

      <LeaveConfirm onLeave={onLeave} warnLostSeat={warnLostSeat} armed={armed} />
    </div>
  )
}
