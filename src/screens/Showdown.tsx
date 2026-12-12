import { motion } from 'motion/react'
import { usedOnBoard } from '../../game/hand'
import { CardRow } from '../table/Cards'
import { BustedSheet } from '../table/BustedSheet'
import { Petals } from '../table/Petals'
import { Board, stackedRows, useBoardRow } from '../ui/Board'
import { LeaveConfirm } from '../ui/LeaveConfirm'
import { LiveEdge } from '../ui/LiveEdge'
import { Pill } from '../ui/Pill'
import { x, y } from '../ui/design'
import { countdownFraction } from '../countdown'
import { dealerMove, type DealerAction, type DealerMove } from '../dealerMove'
import { useCountUp } from '../ui/countUp'
import { formatAmount, formatSigned, MIN_PLAYERS, type NextDeal, type TableState } from '../game'

/**
 * The board band (designs/142): five slots eight apart from the 24 margin — the
 * whole width of the screen between the same margins, and no label, since there
 * is one board on this screen and nothing to tell it from.
 *
 * The 62 is the width a 390 phone gives a card, which is the frame the design is
 * drawn in; the band is measured before the row is placed, so it is also what
 * stands in for that measure until the first paint.
 */
const BOARD = { left: 24, width: 62, gap: 8, top: 306 }

/**
 * Where the seat's own two cards are drawn, and the width the drawing gives them.
 * They are the near side of the screen and the board is the middle of it, so the
 * pair is placed under the board's cards rather than at this 400 whenever a
 * screen shorter than the design's gives the row more height than the drawing
 * left for it — and on a phone lying sideways it gives up width to stay on the
 * screen at all. See `stackedRows`.
 */
const HAND_TOP = 400
const PAIR_W = 148

/** The two rows this screen stacks, in the design px they are drawn at. */
const ROWS = {
  top: BOARD.top,
  below: HAND_TOP,
  wide: PAIR_W,
  width: BOARD.width,
  gap: BOARD.gap,
}

/** The pair on its own: a room with a dealer has no board on this screen to clear. */
const PAIR_ONLY = { card: PAIR_W, top: y(HAND_TOP) }

/**
 * Where 「スタック」 is written. The cards the hand used stand out of the band by
 * eight, so the line above it moved up to keep clear of them; the number above
 * that line has the room to spare.
 */
const STACK_TOP = 280

/**
 * The room's own wait to the next hand, drawn between the two ends it sent: the
 * bar reaches its end when the room's alarm deals, so the next hand cannot
 * arrive with the bar still half full. A length of its own drifts from the room
 * the moment either side of it changes.
 */
function NextHandBar({ since, at }: NextDeal) {
  const now = Date.now()
  return (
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
        initial={{ width: `${countdownFraction(since, at, now) * 100}%` }}
        animate={{ width: '100%' }}
        transition={{ duration: Math.max(at - now, 0) / 1000, ease: 'linear' }}
        style={{ height: 2, background: 'var(--fg-64)' }}
      />
    </div>
  )
}

/**
 * What this seat is waiting for, under the hand. A room that deals the next hand
 * itself says so; one that waits for a person names the person — this seat, or
 * the one that won the hand the showdown read.
 */
function waitLine(state: TableState, move: DealerMove | null): string {
  if (move !== null) return 'あなたが次のハンドを配ります'
  if (state.nextDeal !== null) return 'まもなく次の手'
  // The room's own dealer with nothing to deal: not enough players at the table.
  if (state.dealer !== null) return `${MIN_PLAYERS} 人からはじめられます`
  return '勝った人が次のハンドを配ります'
}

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
 * two cards, turned up — but only for the hand that was read at the showdown,
 * because a hand a fold settled never turned one up. Nobody else's cards:
 * whoever won is visible across the table.
 *
 * The way out of the room is here rather than only on the way in: a hand ends
 * and another one comes, so a player who is done has to be able to say so from
 * the screen that says the hand is over.
 *
 * The dealer's own phone deals the next hand from here, and so does the seat
 * that won the hand: it is the one the table waits on, so the room leaves a
 * showdown standing rather than dealing over the result. See `waitLine`.
 */
export function Showdown({
  state,
  onDealerMove,
  onLeave,
  onAway,
  onRevive,
  warnLostSeat = false,
  armed = false,
}: {
  state: TableState
  /** Deal the next hand from the dealer's own seat. */
  onDealerMove: (move: DealerAction) => void
  onLeave: () => void
  /** Step back in from the seat this screen was reached on. */
  onAway: (away: boolean) => void
  /** Buy back in after being cleaned out: the two answers `BustedSheet` offers. */
  onRevive: () => void
  warnLostSeat?: boolean
  /** Dev gallery only: show the way out already asking. */
  armed?: boolean
}) {
  const delta = state.delta
  // Both of these are chips that moved in the hand this screen is about: what it
  // paid is counted up from nothing, and the stack it left is counted from the
  // stack it was dealt to, so the two ends of the hand are the same movement.
  const paid = useCountUp(delta, 0)
  const stack = useCountUp(state.stack, state.stack - delta)
  // Who starts the next hand. The room waits for a person after a showdown, and
  // in a room with no dealer that person is the seat that won it — the room sends
  // it the deal the same way it sends the dealer's.
  const move = dealerMove(state.dealer, state.phase)
  // A room with a dealer keeps its board on the dealer's screen, and this one
  // draws no band and no cards at all rather than a second copy of a board the
  // table already has in front of it — the rule the table itself reads with
  // `hasDealer`. A room with none deals the board to every phone in it.
  const showBoard = !state.hasDealer
  // The board cards this hand was made of. The room names a hand only at the
  // showdown it read, so a pot won by folds — a board and no 役 — has nothing on
  // the board to point at.
  const used = showBoard && state.handName !== null ? usedOnBoard(state.holeCards, state.community) : []
  // The two rows as the screen has room for them: the board keeps the width the
  // band measures unless it is the room under it that is short, and the pair is
  // placed under the board and sized to what is left of the screen.
  const { band, box } = useBoardRow(BOARD)
  const rows = stackedRows(box, ROWS)
  const pair = showBoard ? rows.pair : PAIR_ONLY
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
        {formatSigned(paid)}
      </div>

      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(STACK_TOP),
          textAlign: 'center',
          fontSize: 13,
          color: 'var(--muted)',
        }}
      >
        スタック {formatAmount(stack)}
      </div>

      {/* 花吹雪 on the phone that won it (issue #226). It is laid in after the
          result so the petals cross it, and before the board and the buttons so
          neither the cards the hand was read on nor the press that deals the next
          one is ever behind them. */}
      {delta > 0 && <Petals />}

      {/* The room the row has to share: the screen less its two margins. */}
      {showBoard && (
        <>
          <div
            ref={band}
            style={{ position: 'absolute', left: x(BOARD.left), right: x(BOARD.left), top: 0, height: 0 }}
          />

          {/* The board the hand was read on: the same row a player's phone draws on
              the table, and the cards of it this hand took standing out of it. */}
          <Board
            cards={state.community}
            used={used}
            width={rows.board.card}
            top={y(BOARD.top)}
            place={(index) => `calc(${x(BOARD.left)} + ${rows.board.offset + index * rows.board.step}px)`}
          />
        </>
      )}

      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: pair.top,
          display: 'flex',
          justifyContent: 'center',
        }}
      >
        {/* A hand is turned up here only when it reached the showdown. A pot
            won by folds was settled with nothing shown, and the screen that says
            the hand is over does not show it after the fact. */}
        {state.wentToShowdown && <CardRow cards={state.holeCards} width={pair.card} />}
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
        {waitLine(state, move)}
      </div>
      {move !== null && (
        <Pill primary onPress={() => onDealerMove(move.move)} style={{ top: y(678) }}>
          {move.label}
        </Pill>
      )}
      {/* The bar belongs to the countdown the room runs itself, and it is drawn
          in the band the deal button takes — so a seat that may deal now is
          offered the button and no bar. The button starts the hand before the
          room's own timer would; two answers to the same question on one screen
          is the one thing this must not do. The wait itself can move — a seat
          stepping away changes what the room measures from — and the key makes
          that a new countdown rather than an old one still running to an end the
          room no longer deals at. */}
      {state.nextDeal !== null && move === null && (
        <NextHandBar
          key={`${state.nextDeal.since}:${state.nextDeal.at}`}
          since={state.nextDeal.since}
          at={state.nextDeal.at}
        />
      )}

      <LeaveConfirm onLeave={onLeave} warnLostSeat={warnLostSeat} armed={armed} label="退室する" />

      {/* Last, so it covers the band the seat would wait in: a seat that has been
          cleaned out is not waiting for the next hand, it is choosing whether
          there is one. The result and the cards it lost with stay above it. */}
      {state.busted && <BustedSheet onRevive={onRevive} onLeave={onLeave} />}
    </div>
  )
}
