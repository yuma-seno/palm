import type { CSSProperties } from 'react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { t, u } from './design'

/**
 * The second line under a question: what the next tap does, or what it costs.
 * 11 where the label is 13, said as a share of it, so the two are one size and
 * the screen that draws this button at another size draws both.
 */
const NOTE: CSSProperties = { fontSize: '0.85em', letterSpacing: '0.02em', color: 'var(--fg-50)' }

/**
 * The way out's own row, in design px: a thumb's box, which is also the smallest
 * the button is ever drawn (`minHeight` below).
 */
export const LEAVE_ROW = 44

/**
 * The room from the frame's foot up to whatever sits `over` the way out, and the
 * `gap` of air between them: the home indicator's inset, the row itself, and the
 * box over it.
 *
 * Both of its parts are pixels — the inset the glass reports, and a thumb's box —
 * while the design places everything else by shares of the frame's height and
 * width. On the design's own 844 those agree, and a screen drawn there is the
 * picture it was drawn as. On a frame squarer than the design's they do not: the
 * foot keeps its pixels while the places above it rise, and a button the design
 * drew just over the way out is drawn on it. A screen that puts anything above
 * it gives it this room (`footRoom`, `clearOfFoot`) rather than a place of its
 * own, so the air is the design's at every shape the frame is drawn at.
 */
export const footRoom = (over = 0, gap = 4) => `calc(var(--safe-bottom) + ${u(LEAVE_ROW + gap + over)})`

/** A `top` that keeps a box and what is under it clear of the way out. */
export const clearOfFoot = (over = 0, gap = 4) => `calc(100% - ${footRoom(over, gap)})`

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
 *
 * The button's word is the screen's, not the picture's: 13 is the design's size
 * and the largest it is drawn at (`t()` in design.ts). The one screen this is
 * offered on that is drawn wholly in the frame's unit — the dealer's board —
 * passes the picture's size in `style`, which is spread over this.
 */
export function LeaveConfirm({
  onLeave,
  warnLostSeat = false,
  armed = false,
  closing = false,
  label,
  note,
  style,
}: {
  onLeave: () => void
  /** A guest leaving mid-hand: the seat and the chips on it do not come back. */
  warnLostSeat?: boolean
  /** Dev gallery only: show the question without a tap. */
  armed?: boolean
  /**
   * The dealer's way out is the table's, not a seat's: what the question asks is
   * whether to close the table, and the wording says so.
   */
  closing?: boolean
  /** What the button says before it asks: every play screen says "leave". */
  label?: string
  /**
   * What the press does, where the screen knows more than "it leaves": a seat on
   * its own leaving is the table closing, and the question says so. Only the
   * asking state carries it — the label is what has to stay quiet.
   */
  note?: string
  /**
   * Where the question sits along the bottom edge, and how large its word is.
   * Centred is the default: every screen that offers it is a phone held upright,
   * and the way out belongs under the thumb. The dealer's board is landscape and
   * its one button owns the middle of that edge, so the question moves to the
   * corner there, with the word at the board's own size.
   */
  style?: CSSProperties
}) {
  const { t: tr } = useTranslation()
  const [asking, setAsking] = useState(armed)
  const word = label ?? tr('leave.label')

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
        fontSize: t(13),
        ...style,
      }}
    >
      <button
        type="button"
        onClick={() => (asking ? onLeave() : setAsking(true))}
        style={{
          minWidth: u(44),
          minHeight: u(44),
          padding: `${u(10)} ${u(16)}`,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: u(2),
          lineHeight: 1.5,
          letterSpacing: '0.04em',
          color: asking ? 'var(--fg-64)' : 'var(--fg-50)',
        }}
      >
        {asking ? (
          <>
            {closing ? tr('leave.closeAsk') : tr('leave.ask')}
            <span style={NOTE}>{closing ? tr('leave.closeAgain') : tr('leave.again')}</span>
            {note !== undefined && <span style={NOTE}>{note}</span>}
            {warnLostSeat && <span style={NOTE}>{tr('leave.lostSeat')}</span>}
          </>
        ) : closing ? (
          tr('leave.close')
        ) : (
          word
        )}
      </button>
    </div>
  )
}
