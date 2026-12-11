import { motion } from 'motion/react'
import { x, y, thumb } from '../ui/design'
import { CardFace } from '../ui/Card'
import { ChipStack } from '../ui/Chip'
import { Felt } from '../ui/Felt'
import { LeaveConfirm } from '../ui/LeaveConfirm'
import { LiveEdge } from '../ui/LiveEdge'
import { Pill } from '../ui/Pill'
import { dealerMove, type DealerAction } from '../dealerMove'
import { formatAmount, formatSigned, MIN_PLAYERS, type TableState } from '../game'

/**
 * 09 — the showdown. Your two cards, turned up, the hand they make and what the
 * hand did to your stack. Nobody else's cards: whoever won is visible across
 * the table (spec §4).
 *
 * The way out of the room is here rather than only on the way in: a hand ends
 * and another one comes — dealt by the room's dealer, or by the room itself —
 * so a player who is done has to be able to say so from the screen that says the
 * hand is over. It sits at the bottom edge, away from the line about the next
 * hand, so the two are never read as one thing.
 *
 * The way back is here too. Stepping away folds the seat out of the hand it was
 * in, and if that hand ends the player lands on this screen, where the next hand
 * is a button or a countdown away and nothing in between puts them back at the
 * table. The control is the table's — top corner, quietest weight, same size —
 * because it is the same decision reached from one screen further on. Only the
 * way back is here: there is no hand on this screen to fold out of.
 *
 * The dealer's own phone deals the next hand from here, and after a hand the
 * two seats compared it is the only place that can: the room deals every other
 * one itself.
 */
export function Showdown({
  state,
  onDealerMove,
  onLeave,
  onAway,
  warnLostSeat = false,
  armed = false,
}: {
  state: TableState
  /** Deal the next hand from the dealer's own seat. */
  onDealerMove: (move: DealerAction) => void
  onLeave: () => void
  /** Step back in from the seat this screen was reached on. */
  onAway: (away: boolean) => void
  warnLostSeat?: boolean
  /** Dev gallery only: show the way out already asking. */
  armed?: boolean
}) {
  const [first, second] = state.holeCards
  const delta = state.delta
  const move = dealerMove(state.dealer, state.phase)
  return (
    <div className="screen">
      <Felt />
      <LiveEdge on={move !== null} />

      {/* The table's control, in the place the table keeps it: a seat that is
          away has this one thing to say here, so the button appears only for it. */}
      {state.away && (
        <button
          type="button"
          onClick={() => onAway(false)}
          style={{
            position: 'absolute',
            right: 8,
            top: 'calc(var(--safe-top) + 2px)',
            minWidth: 44,
            minHeight: 44,
            padding: '10px 14px',
            fontSize: 12,
            letterSpacing: '0.08em',
            color: 'var(--fg)',
          }}
        >
          復席
        </button>
      )}

      {first && (
        <div style={{ position: 'absolute', left: x(74), top: y(214), transform: 'rotate(-6deg)' }}>
          <CardFace rank={first.rank} suit={first.suit} width={118} />
        </div>
      )}
      {second && (
        <div style={{ position: 'absolute', left: x(178), top: y(206), transform: 'rotate(5deg)' }}>
          <CardFace rank={second.rank} suit={second.suit} width={118} />
        </div>
      )}

      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(466),
          textAlign: 'center',
          fontSize: 17,
          letterSpacing: '0.06em',
        }}
      >
        {state.handName ?? ''}
      </div>
      <div
        className="num"
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(505),
          textAlign: 'center',
          fontSize: 40,
          fontWeight: 700,
          // The sign carries win or lose; the brightness only backs it up.
          // Colour is not allowed to mean anything on its own (issue #64).
          color: delta >= 0 ? 'var(--fg)' : 'var(--fg-50)',
        }}
      >
        {formatSigned(delta)}
      </div>

      <div
        style={{
          position: 'absolute',
          right: 24,
          top: thumb(792),
          transform: 'translateY(-50%)',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
        }}
      >
        <ChipStack denom={500} count={4} width={36} />
        <span className="num" style={{ fontSize: 17 }}>
          {formatAmount(state.stack)}
        </span>
      </div>

      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(628),
          textAlign: 'center',
          fontSize: 11,
          letterSpacing: '0.06em',
          color: 'var(--fg-50)',
        }}
      >
        {state.dealer === null
          ? state.hasDealer
            ? 'ディーラーが次のハンドを配ります'
            : 'まもなく次の手'
          : move !== null
            ? 'あなたが次のハンドを配ります'
            : `${MIN_PLAYERS} 人からはじめられます`}
      </div>
      {move !== null && (
        <Pill onPress={() => onDealerMove(move.move)} style={{ top: y(668) }}>
          {move.label}
        </Pill>
      )}
      {/* The bar belongs to the countdown a dealerless room runs: a room with a
          dealer deals when that person says so, and a bar filling to nothing
          would be a promise the room does not keep. */}
      {!state.hasDealer && (
        <div
          style={{
            position: 'absolute',
            left: 24,
            right: 24,
            top: y(654),
            height: 2,
            borderRadius: 1,
            background: 'rgba(241,241,239,0.1)',
            overflow: 'hidden',
          }}
        >
          <motion.div
            initial={{ width: '0%' }}
            animate={{ width: '100%' }}
            transition={{ duration: 8, ease: 'linear' }}
            style={{ height: 2, background: 'rgba(241,241,239,0.7)' }}
          />
        </div>
      )}

      <LeaveConfirm onLeave={onLeave} warnLostSeat={warnLostSeat} armed={armed} />
    </div>
  )
}
