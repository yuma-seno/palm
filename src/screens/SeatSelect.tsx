import { useState } from 'react'
import { SeatMap } from '../table/SeatMap'
import { LeaveConfirm } from '../ui/LeaveConfirm'
import { LiveEdge } from '../ui/LiveEdge'
import { RoomCode } from '../ui/RoomCode'
import { x, y } from '../ui/design'
import { enterFullscreenOnce } from '../fullscreenOnce'
import { formatAmount, type TableState } from '../game'

/**
 * 04a — choosing a seat (designs/111, palm-seat). The room sends the table it
 * turned out to be and which of its seats are held, so the ring is drawn before
 * anyone sits down: the empty ones are outlines, the taken ones are faces, and
 * the one your finger is on is ringed in 朱.
 *
 * Nothing here deals. A seat is a place to be dealt to, and the deal is the
 * dealer's, so the only two things on the screen are the seat and the way out.
 */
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
  const [chosen, setChosen] = useState(preferred)
  const held = state.taken[chosen] === true
  const full = state.taken.every(Boolean)

  return (
    <div className="screen" onPointerDown={enterFullscreenOnce}>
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
          fontSize: 13,
          color: 'var(--muted)',
        }}
      >
        <RoomCode code={state.roomId} open={sheet} />
        <span>
          {state.smallBlind}/{state.bigBlind}
          {state.ante > 0 ? ` ・ アンティ ${formatAmount(state.ante)}` : ''}
        </span>
        <span style={{ width: 40 }} />
      </div>

      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(134),
          textAlign: 'center',
          fontSize: 17,
          letterSpacing: '0.02em',
          color: 'var(--fg-64)',
        }}
      >
        席を選ぶ
      </div>

      <SeatMap seats={state.seats} taken={state.taken} mine={null} chosen={chosen} onChoose={setChosen} />

      {error !== null && (
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: y(650),
            textAlign: 'center',
            fontSize: 13,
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
          left: 24,
          right: 24,
          top: y(675),
          height: 57,
          borderRadius: 29,
          background: held || full ? 'var(--bg-700)' : 'var(--fg)',
          color: held || full ? 'var(--fg-50)' : 'var(--bg-950)',
          fontSize: 17,
          letterSpacing: '0.02em',
        }}
      >
        {full ? '満席です' : held ? 'その席は埋まっています' : `${chosen + 1}番に座る`}
      </button>

      <LeaveConfirm onLeave={onLeave} warnLostSeat={warnLostSeat} armed={armed} label="退出する" />
    </div>
  )
}
