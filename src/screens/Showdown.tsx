import { useLayoutEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { usedOnBoard } from '../../game/hand'
import { CardRow } from '../table/Cards'
import { BustedSheet } from '../table/BustedSheet'
import { Petals } from '../table/Petals'
import { Board, useBoardRow } from '../ui/Board'
import { LeaveConfirm, clearOfFoot } from '../ui/LeaveConfirm'
import { LiveEdge } from '../ui/LiveEdge'
import { PILL_HEIGHT, Pill } from '../ui/Pill'
import { DESIGN_H, fitText, x, y, u, t } from '../ui/design'
import { useFrame } from '../ui/Stage'
import { frameUnit, type Frame } from '../ui/frame'
import { countdownFraction } from '../countdown'
import { dealerMove, type DealerAction, type DealerMove } from '../dealerMove'
import { useCountUp } from '../ui/countUp'
import { formatAmount, type NextDeal, type TableState } from '../game'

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

/** Where the seat's own two cards are drawn, and the width the drawing gives them. */
const PAIR_W = 148

/** How tall a card is for its width, as `CardRow` draws it. */
const CARD_SHAPE = 1.44

/** The air above the hand and below the board, and the line it has to clear. */
const GAP = 8
const WAIT_TOP = 648
/** Where the design puts the button that deals the next hand, and the air it keeps. */
const PILL_TOP = 678
const WAIT_GAP = 6
/** A line of the wait's own type, which is what the button has to sit under. */
const WAIT_LINE = 16

/**
 * Where the near side hangs from and how wide a card of it may be, on a frame of
 * any shape. The board's cards are as wide as the frame's band makes them and its
 * top is a share of the frame's height, so how much room is left under it depends
 * on the frame's shape: a hand at the design's 148 on a frame squarer than the
 * design's ran into the board above it and into the line under it. So the row
 * hangs from the board's bottom edge and is as wide as the room down to the line
 * allows — the design's 148 on the design's own frame, and smaller on a frame
 * with less column to give.
 *
 * `from` is the place to hang from instead, in design px, for the screens that
 * draw no board: a room with a dealer keeps its board on the dealer's screen, so
 * the hand there hangs from the place the drawing gives it. That place is fitted
 * to the line under it the same way, so a screen with no board cannot run the
 * hand into it either.
 *
 * `line` is where the screen measured that line, in frame px: the design's place
 * for it is a share of the frame's height, while the foot of the screen is a row
 * of fixed pixels above the home indicator, so on a frame squarer than the
 * design's the line is drawn above its place and the hand is fitted to it there.
 */
export function nearSide(frame: Frame, boardCard: number, from?: number, line?: number): { top: number; width: number } {
  const unit = frameUnit(frame)
  const gap = GAP * unit
  const top = from === undefined ? (frame.height * BOARD.top) / DESIGN_H + boardCard * CARD_SHAPE + gap : (frame.height * from) / DESIGN_H
  const waitTop = line ?? (frame.height * WAIT_TOP) / DESIGN_H
  const width = Math.max(0, Math.min(PAIR_W * unit, (waitTop - top - gap) / CARD_SHAPE))
  return { top, width }
}

/**
 * Where the drawing puts the near side when there is no board on this screen to
 * hang it under: a room with a dealer keeps its board where the dealer is.
 */
export const PAIR_TOP = 400

/** Where the result is written, and where the stack it is told over. */
const RESULT_TOP = 178
const STACK_TOP = 280
/** The line the result is written on, and the air kept above the stack under it. */
const RESULT_LINE = 1.05
const RESULT_AIR = 10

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
        left: u(24),
        right: u(24),
        top: y(700),
        height: u(2),
        borderRadius: u(1),
        background: 'var(--bg-700)',
        overflow: 'hidden',
      }}
    >
      <motion.div
        initial={{ width: `${countdownFraction(since, at, now) * 100}%` }}
        animate={{ width: '100%' }}
        transition={{ duration: Math.max(at - now, 0) / 1000, ease: 'linear' }}
        style={{ height: u(2), background: 'var(--fg-64)' }}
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
  if (state.nextDeal !== null) return 'まもなく次のハンド'
  return '勝った人が次のハンドを配ります'
}

/**
 * The result is drawn as big as its digits allow: four of them still have to fit
 * between the margins, and a number that runs off the screen is a number nobody
 * reads.
 */
function resultSize(won: number): number {
  return won >= 10000 ? 56 : won >= 1000 ? 68 : 76
}

/**
 * 09 — the showdown (designs/111, palm-showdown), read in the same three
 * depths as the table: the far side at the top is the stack this hand left you,
 * the middle is what the hand paid you — the pots you took, less the chips you
 * still had in front of you when it ended, which is neither the pot nor what the
 * hand did to the stack (issue #252) — and the near side is your two
 * cards, turned up — but only for the hand that was read at the showdown,
 * because a hand a fold settled never turned one up. Nobody else's cards:
 * whoever won is visible across the table.
 *
 * The way out of the room is here rather than only on the way in: a hand ends
 * and another one comes, so a player who is done has to be able to say so from
 * the screen that says the hand is over.
 *
 * The seat that won the hand deals the next one from here — in a room with a
 * dealer and in one without alike — so the room leaves a showdown standing
 * rather than dealing over the result. The dealer's phone is told whose press
 * the table waits on. See `waitLine`.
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
  /** Deal the next hand from this seat, when it is the one that won the hand. */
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
  const won = state.won
  // What the hand paid this seat, counted up from nothing: the pots it took less
  // the bet it still had out when the hand ended, so a raise the table folded to
  // does not read as a win of its own chips (issue #252). The stack under it is
  // counted from the stack the hand was dealt to, so the two ends of the hand are
  // the same movement.
  const paid = useCountUp(won, 0)
  const stack = useCountUp(state.stack, state.stack - state.delta)
  // Who starts the next hand: the seat that won it, in a room with a dealer and
  // in one without alike. The room hands that seat the deal the way it hands the
  // dealer the street it opens.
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
  const { band, row } = useBoardRow(BOARD)
  // The near side hangs from the board's bottom edge rather than from a place on
  // the screen: see `nearSide` for why, and for the width it may take. The result
  // is fitted to the column it is written in the same way.
  const frame = useFrame()
  const unit = frameUnit(frame)
  // Where the line under the hand is drawn: the design's place until the foot of
  // the screen lifts it (`clearOfFoot` below), and then where the browser put it.
  // The hand is fitted to that, so a frame too short for the design's own places
  // draws a smaller hand rather than one over the line and the button under it.
  const line = useRef<HTMLDivElement>(null)
  const [lineTop, setLineTop] = useState<number | null>(null)
  // Read back after every render, and watched as well: where the line is drawn
  // changes with the shape of the frame, and the glass can change that without
  // changing the line's own box — a phone that reports its notch a moment after
  // the first paint moves the foot under it.
  const readLine = () => {
    const element = line.current
    if (element !== null) setLineTop(element.offsetTop)
  }
  useLayoutEffect(readLine)
  useLayoutEffect(() => {
    const element = line.current
    const screen = element?.parentElement ?? null
    if (element === null) return
    const watcher = new ResizeObserver(readLine)
    watcher.observe(element)
    if (screen !== null) watcher.observe(screen)
    return () => watcher.disconnect()
  }, [])
  // A room with a dealer draws no board here, so the hand hangs from the place
  // the drawing gives it rather than from a bottom edge that is not drawn.
  const near = showBoard
    ? nearSide(frame, row.card, undefined, lineTop ?? undefined)
    : nearSide(frame, 0, PAIR_TOP, lineTop ?? undefined)
  const resultRoom = (frame.height * (STACK_TOP - RESULT_TOP)) / DESIGN_H - RESULT_AIR * unit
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
          fontSize: t(13),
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
            padding: `${u(8)} 0 ${u(8)} ${u(12)}`,
            fontSize: t(11),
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
          fontSize: t(17),
          letterSpacing: '0.04em',
          color: 'var(--fg-64)',
        }}
      >
        {state.handName ?? ''}
      </div>

      {/* The result is the number the hand turns on, so it is the biggest thing
          on the screen: what the hand paid this seat, and 0 for a hand that paid
          it nothing. The colour is the only thing saying which of the two it is —
          the number carries no sign, because a pot paid is never negative. The
          size is read off the target and not off `paid`, so the number does not
          change size on the way through the three-digit mark. It is capped by the
          room between its own place and the line under it: a number is sized from
          the frame's width and its place from the frame's height, so on a frame
          squarer than the design's the design's 76 runs into the stack it is told
          over. */}
      <div
        className="num"
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(RESULT_TOP),
          textAlign: 'center',
          fontSize: fitText(resultSize(won), resultRoom),
          lineHeight: RESULT_LINE,
          color: won > 0 ? 'var(--acc)' : 'var(--fg-64)',
        }}
      >
        {formatAmount(paid)}
      </div>

      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(STACK_TOP),
          textAlign: 'center',
          fontSize: t(13),
          color: 'var(--muted)',
        }}
      >
        スタック {formatAmount(stack)}
      </div>

      {/* 花吹雪 on the phone the pot paid (issue #226). It is laid in after the
          result so the petals cross it, and before the board and the buttons so
          neither the cards the hand was read on nor the press that deals the next
          one is ever behind them. */}
      {won > 0 && <Petals />}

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
            width={row.card}
            top={y(BOARD.top)}
            place={(index) => `calc(${x(BOARD.left)} + ${index * row.step}px)`}
          />
        </>
      )}

      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: near.top,
          display: 'flex',
          justifyContent: 'center',
        }}
      >
        {/* A hand is turned up here only when it reached the showdown. A pot
            won by folds was settled with nothing shown, and the screen that says
            the hand is over does not show it after the fact. */}
        {state.wentToShowdown && <CardRow cards={state.holeCards} width={near.width} />}
      </div>

      <div
        ref={line}
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          // The line and the button under it are held off the way out: the design's
          // places where the frame has the design's shape, and the room above that
          // row where it has not (issue #251).
          top: `min(${y(WAIT_TOP)}, ${clearOfFoot(PILL_HEIGHT + WAIT_GAP + WAIT_LINE)})`,
          textAlign: 'center',
          fontSize: t(11),
          letterSpacing: '0.06em',
          color: 'var(--fg-50)',
        }}
      >
        {waitLine(state, move)}
      </div>
      {move !== null && (
        <Pill
          primary
          onPress={() => onDealerMove(move.move)}
          style={{ top: `min(${y(PILL_TOP)}, ${clearOfFoot(PILL_HEIGHT)})` }}
        >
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

      <LeaveConfirm onLeave={onLeave} warnLostSeat={warnLostSeat} armed={armed} label="退出する" />

      {/* Last, so it covers the band the seat would wait in: a seat that has been
          cleaned out is not waiting for the next hand, it is choosing whether
          there is one. The result and the cards it lost with stay above it. */}
      {state.busted && <BustedSheet onRevive={onRevive} onLeave={onLeave} />}
    </div>
  )
}
