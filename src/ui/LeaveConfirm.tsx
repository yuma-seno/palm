import type { CSSProperties } from 'react'
import { useState } from 'react'

/** The second line under a question: what the next tap does, or what it costs. */
const NOTE: CSSProperties = { fontSize: 11, letterSpacing: '0.02em', color: 'var(--fg-50)' }

/**
 * The way out of a room, in one place: 04 offers it, 09 offers it, and so does
 * the screen a full room or a lost connection ends on. One tap asks and a second
 * leaves — a seat does not survive the exit, and a guest who leaves mid-hand has
 * no way back to the one they had, so the question is worth the extra tap.
 *
 * It sits at the bottom edge, just above the home indicator, in the quietest
 * weight the text scale has: always there, never asking to be pressed. The
 * question takes the label's place rather than opening a modal, so nothing
 * covers the table for a decision about leaving it.
 */
export function LeaveConfirm({
  onLeave,
  warnLostSeat = false,
  armed = false,
}: {
  onLeave: () => void
  /** A guest leaving mid-hand: the seat and the chips on it do not come back. */
  warnLostSeat?: boolean
  /** Dev gallery only: show the question without a tap. */
  armed?: boolean
}) {
  const [asking, setAsking] = useState(armed)

  return (
    <div
      aria-live="polite"
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 'var(--safe-bottom)',
        display: 'flex',
        justifyContent: 'center',
      }}
    >
      <button
        type="button"
        onClick={() => (asking ? onLeave() : setAsking(true))}
        style={{
          minWidth: 44,
          minHeight: 44,
          padding: '10px 16px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 2,
          fontSize: 13,
          lineHeight: 1.5,
          letterSpacing: '0.04em',
          color: asking ? 'var(--fg-64)' : 'var(--fg-50)',
        }}
      >
        {asking ? (
          <>
            退室しますか？
            <span style={NOTE}>もう一度で退室</span>
            {warnLostSeat && <span style={NOTE}>出ると席は戻りません</span>}
          </>
        ) : (
          'ルームを出る'
        )}
      </button>
    </div>
  )
}
