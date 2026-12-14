import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { END, RING, SEAT, TABLE, seatPoint } from './seats'
import { MOVE_MS, u } from '../ui/design'
import { usePrefersReducedMotion } from '../ui/usePrefersReducedMotion'

/**
 * The seats round the table (designs/249 v4): the table drawn as one hairline —
 * a stadium, and no face on it — with a seat standing outside every place but
 * the dealer's, which is left empty at the top centre.
 *
 * A seat with nobody in it is an outline; one that is taken is a face; the one
 * this device holds is the paper the numbers are written on; and the one it is
 * asking for is the accent, drawn as a ring so it can never be read as the seat already
 * held. A face filling is the one thing here that moves (160ms) — the ring a
 * finger asks for arrives with the press, because a ring that grows under the
 * thumb answers late.
 *
 * The block is the whole picture — the table and a seat's radius round it — and
 * the seats are placed from its centre in the frame's unit, so a screen places
 * the block in its column and the ring stays the shape it was drawn.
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
  /** Fill the table: on the move sheet it is the surface the seats stand round. */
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
   * the ring the seats sit round, so a reader that cannot see a face is told how
   * many there are once rather than ten times.
   */
  label?: string
}) {
  const { t } = useTranslation()
  const still = usePrefersReducedMotion()
  return (
    <div
      role="group"
      aria-label={label}
      style={{ position: 'relative', width: '100%', height: u(RING.height) }}
    >
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          left: '50%',
          top: '50%',
          width: u(TABLE.width),
          height: u(TABLE.height),
          marginLeft: u(-TABLE.width / 2),
          marginTop: u(-TABLE.height / 2),
          borderRadius: u(END),
          border: '1px solid rgba(246, 244, 238, 0.13)',
          background: plate ? 'var(--bg-900)' : undefined,
        }}
      />
      {Array.from({ length: seats }, (_, seat) => {
        const point = seatPoint(seat, seats)
        const isMine = mine === seat
        const isChosen = chosen === seat
        const held = taken[seat] === true
        // The seat this device already holds is pressable only where pressing it
        // means "stay": a move to the seat you are in is refused by the room.
        const pressable = onChoose !== undefined && (!held || (isMine && stayPressable))
        // Empty seats are the faintest thing on the screen, the number on them
        // still the widest a seat's number is drawn: a finger picks a seat by its
        // number, so the number is what the ring is drawn round rather than under.
        const look: CSSProperties = isMine
          ? { background: 'var(--fg)', color: 'var(--ink-on-paper)', fontSize: u(18), fontWeight: 700 }
          : isChosen
            ? {
                background: 'var(--bg-950)',
                color: 'var(--acc)',
                fontSize: u(20),
                fontWeight: 500,
                border: '2px solid var(--acc)',
                // A hairline at r28 frames the ring at r22: the halo says which
                // seat is being asked for without becoming a second disc.
                outline: '1px solid rgba(238, 90, 60, 0.16)',
                outlineOffset: u(6),
              }
            : held
              ? {
                  background: 'var(--bg-700)',
                  color: 'var(--fg)',
                  fontSize: u(20),
                  fontWeight: 400,
                  border: '1px solid rgba(246, 244, 238, 0.26)',
                }
              : {
                  background: 'transparent',
                  color: 'rgba(246, 244, 238, 0.45)',
                  fontSize: u(20),
                  fontWeight: 300,
                  border: '1px solid rgba(246, 244, 238, 0.12)',
                }
        return (
          <button
            key={seat}
            type="button"
            disabled={!pressable}
            aria-label={t('seat.number', { seat: seat + 1 })}
            aria-pressed={isMine || isChosen}
            onPointerDown={() => onChoose?.(seat)}
            style={{
              position: 'absolute',
              left: `calc(50% + ${u(point.x)})`,
              top: `calc(50% + ${u(point.y)})`,
              width: u(SEAT * 2),
              height: u(SEAT * 2),
              marginLeft: u(-SEAT),
              marginTop: u(-SEAT),
              borderRadius: '50%',
              display: 'grid',
              placeItems: 'center',
              fontVariantNumeric: 'tabular-nums',
              cursor: pressable ? 'pointer' : 'default',
              // A seat filling is the room telling this screen something, so it
              // arrives over a beat; the ring a finger asks for does not.
              transition: still
                ? undefined
                : `background-color ${MOVE_MS - 80}ms var(--ease-out), color ${MOVE_MS - 80}ms var(--ease-out)`,
              ...look,
            }}
          >
            {seat + 1}
          </button>
        )
      })}
    </div>
  )
}
