import { seatPoint } from './seats'
import { x, y } from '../ui/design'

/**
 * The table as the seats see it (designs/111, palm-seat): a stadium — a long
 * oval with the seats around it — and the seat in front of you is the third.
 *
 * Nothing here is a way to deal, and nothing here is a gesture: a seat is a
 * place to be, and the buttons belong to the screen around it.
 */

/** The stadium's own outline, inside the seat ring. */
const TABLE = { cx: 195, cy: 405, rx: 126, ry: 76 }

/**
 * The seat ring, shared by the seat chooser and the screen that waits for the
 * deal. A seat with nobody in it is an outline; one that is taken is a face; the
 * one this device holds is ringed in 朱. Nothing here is a way to deal — the
 * seats are the table's, and the buttons belong to the screen around them.
 */
export function SeatMap({
  seats,
  taken,
  mine,
  chosen,
  onChoose,
}: {
  seats: number
  taken: boolean[]
  /** The seat this device holds, if it holds one. */
  mine: number | null
  /** The seat under the finger, before it is sat in. */
  chosen?: number | null
  onChoose?: (seat: number) => void
}) {
  return (
    <>
      <div
        style={{
          position: 'absolute',
          left: x(TABLE.cx - TABLE.rx),
          top: y(TABLE.cy - TABLE.ry),
          width: x(TABLE.rx * 2),
          height: y(TABLE.ry * 2),
          borderRadius: '50%',
          border: '1px solid rgba(246, 244, 238, 0.12)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: x(TABLE.cx - TABLE.rx + 8),
          top: y(TABLE.cy - TABLE.ry + 6),
          width: x(TABLE.rx * 2 - 16),
          height: y(TABLE.ry * 2 - 12),
          borderRadius: '50%',
          border: '1px solid rgba(246, 244, 238, 0.05)',
        }}
      />
      {Array.from({ length: seats }, (_, seat) => {
        const point = seatPoint(seat, seats)
        const isMine = mine === seat
        const isChosen = chosen === seat
        const held = taken[seat] === true
        return (
          <button
            key={seat}
            type="button"
            disabled={onChoose === undefined || held}
            aria-label={`${seat + 1}番`}
            aria-pressed={isMine || isChosen}
            onPointerDown={() => onChoose?.(seat)}
            style={{
              position: 'absolute',
              left: x(point.x),
              top: y(point.y),
              width: 46,
              height: 46,
              marginLeft: -23,
              marginTop: -23,
              borderRadius: '50%',
              display: 'grid',
              placeItems: 'center',
              fontSize: 12,
              fontVariantNumeric: 'tabular-nums',
              color: held || isMine || isChosen ? 'var(--fg)' : 'var(--fg-50)',
              background: held ? 'var(--bg-700)' : 'transparent',
              border: isMine || isChosen ? '2px solid var(--acc)' : '1px solid rgba(246, 244, 238, 0.18)',
              // The ring around the seat you are taking is the one thing that
              // says the choice is yours, so it is drawn outside the seat too.
              boxShadow: isMine || isChosen ? '0 0 0 4px var(--bg-950)' : undefined,
              cursor: onChoose === undefined || held ? 'default' : 'pointer',
            }}
          >
            {seat + 1}
          </button>
        )
      })}
    </>
  )
}
