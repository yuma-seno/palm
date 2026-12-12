import { SEAT_RING, seatPoint, type Ring } from './seats'
import { u, x, y } from '../ui/design'

/**
 * The table as the seats see it (designs/111, palm-seat): a stadium — a long
 * oval with the seats around it — and the seat in front of you is the third.
 *
 * Nothing here is a way to deal, and nothing here is a gesture: a seat is a
 * place to be, and the buttons belong to the screen around it.
 */

/** The stadium the chooser draws the table as, inside the seat ring. */
const TABLE = { cx: 195, cy: 405, rx: 126, ry: 76 }

/**
 * The plate the move sheet draws under its seats (designs/134, palm-seat-move).
 * It is the seat ring's own oval rather than the table's, because on that sheet
 * the stadium is the surface the seats stand on, not the felt seen from above.
 */
const PLATE: Ring = { ...SEAT_RING, rx: 128, ry: 78 }

/**
 * The seat ring, shared by the seat chooser, the screen that waits for the deal
 * and the sheet a seat is moved from. A seat with nobody in it is an outline; one
 * that is taken is a face; the one this device holds is the paper the numbers are
 * written on; and the one it is moving to is 朱, drawn as a ring so it can never
 * be read as the seat already held.
 */
export function SeatMap({
  seats,
  taken,
  mine,
  chosen,
  onChoose,
  plate = false,
  stayPressable = false,
  label,
}: {
  seats: number
  taken: boolean[]
  /** The seat this device holds, if it holds one. */
  mine: number | null
  /** The seat this screen is asking for: the one under the finger, or the move waiting. */
  chosen?: number | null
  onChoose?: (seat: number) => void
  /** Draw the oval as the move sheet's plate: filled, and on the ring's centre. */
  plate?: boolean
  /**
   * Whether the seat this device already holds can be chosen, which on the move
   * sheet is how "stay here" is said. It is off everywhere else: the room refuses
   * a move to the seat you are sitting in, so pressing it there asks for
   * something that is dropped without an answer.
   */
  stayPressable?: boolean
  /**
   * What the ring is, where the screen knows a number the picture carries: it is
   * the ring the seats sit in, so a reader that cannot see a face is told how
   * many there are once rather than ten times.
   */
  label?: string
}) {
  const oval = plate ? PLATE : TABLE
  return (
    <>
      <div
        style={{
          position: 'absolute',
          left: x(oval.cx - oval.rx),
          top: y(oval.cy - oval.ry),
          width: x(oval.rx * 2),
          height: y(oval.ry * 2),
          borderRadius: '50%',
          background: plate ? 'var(--bg-900)' : undefined,
          border: '1px solid rgba(246, 244, 238, 0.12)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: x(oval.cx - oval.rx + 8),
          top: y(oval.cy - oval.ry + 6),
          width: x(oval.rx * 2 - 16),
          height: y(oval.ry * 2 - 12),
          borderRadius: '50%',
          border: '1px solid rgba(246, 244, 238, 0.05)',
        }}
      />
      <div role="group" aria-label={label}>
        {Array.from({ length: seats }, (_, seat) => {
          const point = seatPoint(seat, seats)
          const isMine = mine === seat
          const isChosen = chosen === seat
          const held = taken[seat] === true
          // The seat this device already holds is pressable only where pressing it
          // means "stay": a move to the seat you are in is refused by the room.
          const pressable = onChoose !== undefined && (!held || (isMine && stayPressable))
          return (
            <button
              key={seat}
              type="button"
              disabled={!pressable}
              aria-label={`${seat + 1}番`}
              aria-pressed={isMine || isChosen}
              onPointerDown={() => onChoose?.(seat)}
              style={{
                position: 'absolute',
                left: x(point.x),
                top: y(point.y),
                width: u(44),
                height: u(44),
                marginLeft: u(-22),
                marginTop: u(-22),
                borderRadius: '50%',
                display: 'grid',
                placeItems: 'center',
                fontVariantNumeric: 'tabular-nums',
                cursor: pressable ? 'pointer' : 'default',
                ...(isMine
                  ? { background: 'var(--fg)', color: 'var(--ink-on-paper)', fontSize: u(13), fontWeight: 700 }
                  : isChosen
                    ? {
                        // A ring and a 28% halo, never a disc: the seat being asked
                        // for must not read as the seat already held. The halo is a
                        // hairline at r30 — the seat's 22 plus 7px of offset — so it
                        // frames the ring instead of becoming a second disc.
                        background: 'transparent',
                        color: 'var(--acc)',
                        fontSize: u(13),
                        fontWeight: 700,
                        border: '2px solid var(--acc)',
                        outline: '1px solid rgba(238, 90, 60, 0.28)',
                        outlineOffset: u(7),
                      }
                    : held
                      ? { background: 'var(--bg-600)', color: 'var(--fg)', fontSize: u(11), fontWeight: 600 }
                      : {
                          background: 'transparent',
                          color: 'var(--muted)',
                          fontSize: u(11),
                          fontWeight: 500,
                          border: '1px solid rgba(246, 244, 238, 0.22)',
                        }),
              }}
            >
              {seat + 1}
            </button>
          )
        })}
      </div>
    </>
  )
}
