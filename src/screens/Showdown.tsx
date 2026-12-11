import { motion } from 'motion/react'
import { CardRow } from '../table/Cards'
import { LeaveConfirm } from '../ui/LeaveConfirm'
import { LiveEdge } from '../ui/LiveEdge'
import { Pill } from '../ui/Pill'
import { x, y } from '../ui/design'
import { dealerMove, type DealerAction } from '../dealerMove'
import { formatAmount, formatSigned, MIN_PLAYERS, type TableState } from '../game'

/**
 * The result is drawn as big as its sign allows: four digits and a sign still
 * have to fit between the margins, and a number that runs off the screen is a
 * number nobody reads.
 */
function resultSize(delta: number): number {
  return Math.abs(delta) >= 10000 ? 56 : Math.abs(delta) >= 1000 ? 68 : 76
}

/**
 * 09 — the showdown (designs/111, palm-showdown), read in the same three
 * depths as the table: the far side at the top is the stack this hand left you,
 * the middle is what the hand was and what it paid, and the near side is your
 * two cards, turned up. Nobody else's cards: whoever won is visible across the
 * table.
 *
 * The way out of the room is here rather than only on the way in: a hand ends
 * and another one comes, so a player who is done has to be able to say so from
 * the screen that says the hand is over.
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
  const delta = state.delta
  const move = dealerMove(state.dealer, state.phase)
  return (
    <div className="screen">
      <LiveEdge on={move !== null} />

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
        <span style={{ letterSpacing: '0.06em' }}>{state.roomId}</span>
        <span>
          {state.smallBlind}/{state.bigBlind}
          {state.ante > 0 ? ` ・ アンティ ${formatAmount(state.ante)}` : ''}
        </span>
        <span style={{ fontVariantNumeric: 'tabular-nums' }}>
          {state.seat === null ? '' : `${state.seat + 1}番`}
        </span>
      </div>

      {/* A seat that is away has this one thing to say here, so the control that
          brings it back appears only for it. */}
      {state.away && (
        <button
          type="button"
          onClick={() => onAway(false)}
          style={{
            position: 'absolute',
            right: x(24),
            top: y(96),
            padding: '8px 0 8px 12px',
            fontSize: 11,
            letterSpacing: '0.08em',
            color: 'var(--fg)',
          }}
        >
          復席
        </button>
      )}

      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(132),
          textAlign: 'center',
          fontSize: 17,
          letterSpacing: '0.04em',
          color: 'var(--fg-64)',
        }}
      >
        {state.handName ?? ''}
      </div>

      {/* The result is the number the hand turns on, so it is the biggest thing
          on the screen — and the sign carries win or lose, with the colour only
          backing it up. */}
      <div
        className="num"
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(178),
          textAlign: 'center',
          fontSize: resultSize(delta),
          lineHeight: 1.05,
          color: delta >= 0 ? 'var(--acc)' : 'var(--fg-64)',
        }}
      >
        {formatSigned(delta)}
      </div>

      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(292),
          textAlign: 'center',
          fontSize: 13,
          color: 'var(--muted)',
        }}
      >
        スタック {formatAmount(state.stack)}
      </div>

      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(400),
          display: 'flex',
          justifyContent: 'center',
        }}
      >
        <CardRow cards={state.holeCards} width={148} />
      </div>

      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(648),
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
        <Pill primary onPress={() => onDealerMove(move.move)} style={{ top: y(678) }}>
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
            top: y(700),
            height: 2,
            borderRadius: 1,
            background: 'var(--bg-700)',
            overflow: 'hidden',
          }}
        >
          <motion.div
            initial={{ width: '0%' }}
            animate={{ width: '100%' }}
            transition={{ duration: 8, ease: 'linear' }}
            style={{ height: 2, background: 'var(--fg-64)' }}
          />
        </div>
      )}

      <LeaveConfirm onLeave={onLeave} warnLostSeat={warnLostSeat} armed={armed} label="退室する" />
    </div>
  )
}
