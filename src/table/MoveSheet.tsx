import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SeatMap } from './SeatMap'
import { moveWords } from './move'
import { Pill } from '../ui/Pill'
import { u, y } from '../ui/design'

/**
 * Moving seats — the sheet a seat is changed on (designs/134, palm-seat-move).
 *
 * The sheet is the ring, not a list: the seat you hold is the paper disc, the one
 * you are asking for is the accent ring, and the pill under them is the one word the
 * question needs. Nothing here moves a seat by itself — the room decides whether
 * the move is made now or at the next deal, and the screen says the answer under
 * the ring.
 */
export function MoveSheet({
  seats,
  taken,
  seat,
  moveTo,
  isTurn,
  onMove,
  onClose,
}: {
  seats: number
  taken: boolean[]
  /** The seat this device holds now: the one the request starts from. */
  seat: number
  /** The seat a move is already waiting for, if one is. */
  moveTo: number | null
  /** This seat is the one to act: the note says so before the move is asked for. */
  isTurn: boolean
  /** Ask for a seat, or `null` to take back the request already waiting. */
  onMove: (seat: number | null) => void
  onClose: () => void
}) {
  // Opening on the request that is already waiting says what the next deal will
  // do; opening with none says where you are, which is not an action.
  const { t } = useTranslation()
  const [chosen, setChosen] = useState(moveTo ?? seat)
  const words = moveWords({ chosen, seat, taken, isTurn, pending: moveTo, t })

  return (
    <>
      {/* The sheet's own surface, from under the badge row down: the top line and
          the seat chip stay readable above it, which is what says which seat the
          question is about. */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(126),
          bottom: 0,
          background: 'var(--bg-950)',
          borderTopLeftRadius: u(24),
          borderTopRightRadius: u(24),
          borderTop: '1px solid rgba(242, 240, 234, 0.08)',
        }}
      />

      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(160),
          textAlign: 'center',
          fontSize: u(20),
          fontWeight: 600,
          letterSpacing: '0.14em',
          color: 'var(--fg-64)',
        }}
      >
        {t('move.title')}
      </div>

      {/* The ring is placed as a picture on the sheet: the block it is drawn in
          is the whole table with a seat's radius round it, and its middle lands
          where the sheet's own does (designs/134, 412 down the frame). */}
      <div style={{ position: 'absolute', left: 0, right: 0, top: y(270) }}>
        <SeatMap
          seats={seats}
          taken={taken}
          mine={seat}
          chosen={chosen}
          onChoose={setChosen}
          plate
          stayPressable
        />
      </div>

      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(600),
          textAlign: 'center',
          fontSize: u(13),
          fontWeight: 500,
          color: words.noteAccent ? 'var(--acc)' : 'var(--muted)',
        }}
      >
        {words.note}
      </div>

      <Pill
        primary={words.enabled}
        quiet={!words.enabled}
        disabled={!words.enabled}
        onPress={() => onMove(words.withdraw ? null : chosen)}
        style={{ top: y(660), height: u(62), borderRadius: u(31), fontSize: u(18), letterSpacing: 0 }}
      >
        {words.label}
      </Pill>

      <button
        type="button"
        onClick={onClose}
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(756),
          height: u(28),
          lineHeight: u(28),
          textAlign: 'center',
          fontSize: u(14),
          fontWeight: 500,
          color: 'var(--fg-50)',
        }}
      >
        {t('common.close')}
      </button>
    </>
  )
}
