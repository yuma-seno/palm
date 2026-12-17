import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { motion } from 'motion/react'
import { usedOnBoard } from '../../game/hand'
import { handName } from '../i18n/hand'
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
import { USED_LIFT } from '../dealerBoard'
import { dealerMove, type DealerAction } from '../dealerMove'
import type { ShowdownAction } from '../room'
import { useCountUp } from '../ui/countUp'
import { usePrefersReducedMotion } from '../ui/usePrefersReducedMotion'
import { formatAmount, type ShowdownView, type TableState } from '../game'

/**
 * The board band (designs/259 v4): five slots eight apart from the 24 margin, and
 * the top the design puts them at. The whole width of the screen between the same
 * margins, and no label, since there is one board on this screen and nothing to
 * tell it from.
 *
 * The 62 is the width a 390 phone gives a card, which is the frame the design is
 * drawn in; the band is measured before the row is placed, so it is also what
 * stands in for that measure until the first paint.
 */
const BOARD = { left: 24, width: 62, gap: 8 }

/** Where the seat's own two cards are drawn, and the width the drawing gives them. */
const PAIR_W = 148

/** The width the dealer's room gives the pair: no board is drawn under it there. */
const DEALER_PAIR_W = 168

/** Where a room with a dealer, which draws no board here, puts the pair (designs/259 v4). */
export const PAIR_TOP = 357

/** How tall a card is for its width, as `CardRow` draws it. */
const CARD_SHAPE = 1.44

/** The air between the board and the hand under it (designs/259 v4). */
const GAP = 44

/** Where the design puts the button that opens the next hand, and the air it keeps. */
const PILL_TOP = 678
/** Where the muck press sits under the button. */
const MUCK_TOP = 768
/** The aggressor's badge: the chip and the thumb's box it is read in. */
const BADGE_TOP = 87
const BADGE_H = 26

/** Where the result is written, and where the stack it is told over. */
const RESULT_TOP = 153
const STACK_TOP = 266

/** The stack line's font size, in design px (`t(13)`: capped at 13 on a wide frame). */
const STACK_SIZE = 13

/** The room kept between the stack line and the cards that stand lifted under it. */
const AIR = 4

/**
 * Where the board's cards start, in the frame's px: under the stack line, its
 * line-height of 1 and a gap, with the lift of the cards this hand took added so
 * that those, standing out of the row, still clear the text. Measured from the
 * line rather than as a share of the height, since the text and the lift follow
 * the width and a squarer frame would otherwise close the gap.
 */
export function boardTop(frame: Frame): number {
  const unit = frameUnit(frame)
  const line = Math.min(STACK_SIZE, STACK_SIZE * unit)
  return (frame.height * STACK_TOP) / DESIGN_H + line + (AIR + USED_LIFT) * unit
}
/** The line the result is written on, and the air kept above the stack under it. */
const RESULT_LINE = 1.05
const RESULT_AIR = 10

/**
 * Where the near side hangs from and how wide a card of it may be, on a frame of
 * any shape. The board's cards are as wide as the frame's band makes them and its
 * top is a share of the frame's height, so how much room is left under it depends
 * on the frame's shape: a hand at the design's 148 on a frame squarer than the
 * design's ran into the board above it and into the button under it. So the row
 * hangs from the board's bottom edge and is as wide as the room down to the
 * button allows — the design's 148 on the design's own frame, and smaller on a
 * frame with less column to give.
 *
 * `from` is the place to hang from instead, in design px, for the screens that
 * draw no board: a room with a dealer keeps its board on the dealer's screen, so
 * the hand there hangs from the place the drawing gives it. `pairWidth` is the
 * width the drawing gives it there — 168 in a room with a dealer, whose result has
 * no board to share the column with.
 *
 * `line` is where the screen measured the press under the hand, in frame px: the
 * design's place for it is a share of the frame's height, while the foot of the
 * screen is a row of fixed pixels above the home indicator, so on a frame
 * squarer than the design's the press is drawn above its place and the hand is
 * fitted to it there.
 */
export function nearSide(
  frame: Frame,
  boardCard: number,
  from?: number,
  line?: number,
  pairWidth = PAIR_W,
): { top: number; width: number } {
  const unit = frameUnit(frame)
  const gap = GAP * unit
  const top =
    from === undefined
      ? boardTop(frame) + boardCard * CARD_SHAPE + gap
      : (frame.height * from) / DESIGN_H
  const pressTop = line ?? (frame.height * PILL_TOP) / DESIGN_H
  const width = Math.max(0, Math.min(pairWidth * unit, (pressTop - top - gap) / CARD_SHAPE))
  return { top, width }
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
 * The badge on the seat the room offers the first look to: the river's aggressor,
 * or the best position when the river was checked around. It comes down when the
 * first hand is shown, and the i opens the one line of explanation the picture has.
 */
function FirstBadge({ onPress }: { onPress: () => void }) {
  const { t: tr } = useTranslation()
  return (
    <button
      type="button"
      onClick={onPress}
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        top: y(BADGE_TOP),
        height: u(44),
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'transparent',
      }}
    >
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: u(7),
          height: u(BADGE_H),
          padding: `0 ${u(13)}`,
          borderRadius: u(13),
          border: '1px solid rgba(238, 90, 60, 0.55)',
          background: 'rgba(238, 90, 60, 0.10)',
          color: 'var(--acc)',
          fontSize: t(12),
          fontWeight: 500,
          letterSpacing: '0.06em',
          whiteSpace: 'nowrap',
        }}
      >
        <span
          aria-hidden="true"
          style={{
            width: u(13),
            height: u(13),
            borderRadius: '50%',
            border: '1px solid var(--acc)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: t(9),
            lineHeight: 1,
          }}
        >
          i
        </span>
        {tr('showdown.firstOpen')}
      </span>
    </button>
  )
}

/** What the badge means, in the design's own three lines (designs/259 v4, D). */
function FirstDialog({ onClose, still }: { onClose: () => void; still: boolean }) {
  const { t: tr } = useTranslation()
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: still ? 0 : 0.16 }}
      onClick={onClose}
      style={{
        position: 'absolute',
        inset: 0,
        background: 'rgba(7, 7, 8, 0.72)',
        zIndex: 10,
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={tr('showdown.firstOpen')}
        onClick={(event) => event.stopPropagation()}
        style={{
          position: 'absolute',
          left: x(24),
          right: x(24),
          top: y(292),
          height: u(244),
          borderRadius: u(24),
          background: 'var(--bg-700)',
          border: '1px solid rgba(246, 244, 238, 0.10)',
          padding: u(24),
        }}
      >
        <div style={{ fontSize: t(15), fontWeight: 500, letterSpacing: '0.04em' }}>
          {tr('showdown.firstOpen')}
        </div>
        <p
          style={{
            margin: `${u(20)} 0 0`,
            fontSize: t(13),
            lineHeight: 1.55,
            color: 'var(--fg-64)',
          }}
        >
          {tr('showdown.firstBody')}
        </p>
        <p style={{ margin: `${u(8)} 0 0`, fontSize: t(11), color: 'var(--fg-50)' }}>
          {tr('showdown.firstNote')}
        </p>
        <button
          type="button"
          onClick={onClose}
          style={{
            position: 'absolute',
            left: u(24),
            right: u(24),
            bottom: u(24),
            height: u(52),
            borderRadius: u(26),
            border: '1px solid rgba(246, 244, 238, 0.22)',
            color: 'var(--fg)',
            fontSize: t(15),
            letterSpacing: '0.04em',
          }}
        >
          {tr('common.close')}
        </button>
      </div>
    </motion.div>
  )
}

/**
 * 09 — the showdown (designs/259 v4), read in the same three depths as the table:
 * the far side at the top is the stack this hand left you, the middle is what the
 * hand paid you — the pots you took, less the chips you still had in front of you
 * when it ended, which is neither the pot nor what the hand did to the stack
 * (issue #252) — and the near side is your two cards.
 *
 * The result is not on the screen when it settles: a hand that reached the
 * showdown runs its open sequence first. One second after the action ends every
 * seat is offered "open", and the hands are turned up by hand; a seat losing to
 * one already shown may give its hand up with "muck" instead, and an all-in
 * seat is opened by the room one beat in, because it has no decision to make.
 * When every seat still in the hand has chosen, the result waits three seconds —
 * unless the last choice was a muck, which nobody is going to read. Nothing of
 * the result is in the state until then (`ClientState.showdown`), so the screen
 * cannot show what the wire does not carry.
 *
 * The way out of the room is here rather than only on the way in: a hand ends and
 * another one comes, so a player who is done has to be able to say so from the
 * screen that says the hand is over — after the sequence, when the press cannot
 * leave a hand half shown.
 *
 * The seat that won the hand deals the next one from the result screen, in a room
 * with a dealer and in one without alike, and the word there is "carry on": the
 * press is the way on from the result, not a job with a hand to name.
 */
export function Showdown({
  state,
  onDealerMove,
  onShowdown,
  onLeave,
  onAway,
  onRevive,
  warnLostSeat = false,
  armed = false,
}: {
  state: TableState
  /** Deal the next hand from this seat, when it is the one that won the hand. */
  onDealerMove: (move: DealerAction) => void
  /** Open this seat's hand, or give it up: the table's open sequence. */
  onShowdown: (action: ShowdownAction) => void
  onLeave: () => void
  /** Step back in from the seat this screen was reached on. */
  onAway: (away: boolean) => void
  /** Buy back in after being cleaned out: the two answers `BustedSheet` offers. */
  onRevive: () => void
  warnLostSeat?: boolean
  /** Dev gallery only: show the way out already asking. */
  armed?: boolean
}) {
  const { t: tr, i18n } = useTranslation()
  const open: ShowdownView | null = state.showdown
  const running = open !== null && !open.revealed
  const still = usePrefersReducedMotion()
  const won = state.won
  // What the hand paid this seat, counted up from nothing: the pots it took less
  // the bet it still had out when the hand ended, so a raise the table folded to
  // does not read as a win of its own chips (issue #252). The stack under it is
  // counted from the stack the hand was dealt to, so the two ends of the hand are
  // the same movement. Both are 0 until the result is read.
  const paid = useCountUp(won, 0)
  const stack = useCountUp(state.stack, state.stack - state.delta)
  // Who starts the next hand: the seat that won it, in a room with a dealer and
  // in one without alike. The room hands that seat the deal the way it hands the
  // dealer the street it opens.
  const move = dealerMove(state.dealer, state.hand, tr, 'result')
  // A room with a dealer keeps its board on the dealer's screen, and this one
  // draws no band and no cards at all rather than a second copy of a board the
  // table already has in front of it — the rule the table itself reads with
  // `hasDealer`. A room with none deals the board to every phone in it.
  const showBoard = !state.hasDealer
  // The board cards this hand was made of. The room names a hand only when the
  // result is read, so a pot won by folds — a board and no hand name — and a hand still
  // opening have nothing on the board to point at.
  const used = showBoard && state.handCategory !== null ? usedOnBoard(state.holeCards, state.community) : []
  const { band, row } = useBoardRow(BOARD)
  // The near side hangs from the board's bottom edge rather than from a place on
  // the screen: see `nearSide` for why, and for the width it may take. The result
  // is fitted to the column it is written in the same way.
  const frame = useFrame()
  const unit = frameUnit(frame)
  // Where the press under the hand is drawn — the open button, or the deal at the
  // result. The hand is fitted to it, so a frame too short for the design's own
  // places draws a smaller hand rather than one over the button and the way out.
  const pressTop = `min(${y(PILL_TOP)}, ${clearOfFoot(PILL_HEIGHT)})`
  const press = useRef<HTMLDivElement>(null)
  const [pressY, setPressY] = useState<number | null>(null)
  const readPress = () => {
    const element = press.current
    if (element !== null) setPressY(element.offsetTop)
  }
  useLayoutEffect(readPress)
  useLayoutEffect(() => {
    const element = press.current
    const screen = element?.parentElement ?? null
    if (element === null) return
    const watcher = new ResizeObserver(readPress)
    watcher.observe(element)
    if (screen !== null) watcher.observe(screen)
    return () => watcher.disconnect()
  }, [])
  // The wait the sequence is running has to open the button at its own moment,
  // not when the next snapshot happens to arrive. The room still decides — this
  // only lets the screen press at the beat it was told.
  const [now, setNow] = useState(() => Date.now())
  const openAt = open?.openAt ?? null
  const resultAt = open?.resultAt ?? null
  const revealed = open?.revealed ?? false
  useEffect(() => {
    if (openAt === null || revealed) return
    const next = resultAt ?? openAt
    const wait = next - Date.now()
    if (wait <= 0) {
      setNow(Date.now())
      return
    }
    const timer = setTimeout(() => setNow(Date.now()), wait + 20)
    return () => clearTimeout(timer)
  }, [openAt, resultAt, revealed])
  const offered = open !== null && !open.revealed && now >= open.openAt
  const mine = state.seat ?? -1
  // A hand given up stays face down for the result too: it was never shown, and
  // the table read the pots without it. One the seat turned up is the result's.
  const mucked = open !== null && open.mucked[mine] === true
  const turned =
    open === null ? !running : !mucked && (open.revealed || open.opened[mine] === true)
  // A room with a dealer draws no board here, so the hand hangs from the place
  // the drawing gives it rather than from a bottom edge that is not drawn.
  const near = showBoard
    ? nearSide(frame, row.card, undefined, pressY ?? undefined)
    : nearSide(frame, 0, PAIR_TOP, pressY ?? undefined, DEALER_PAIR_W)
  const resultRoom = (frame.height * (STACK_TOP - RESULT_TOP)) / DESIGN_H - RESULT_AIR * unit
  const [explaining, setExplaining] = useState(false)
  return (
    <div className="screen">
      <LiveEdge on={move !== null || (running && offered && open !== null && open.canOpen)} />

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
          {state.ante > 0 ? tr('common.ante', { amount: formatAmount(state.ante, i18n.language) }) : ''}
        </span>
        <span style={{ fontVariantNumeric: 'tabular-nums' }}>
          {state.seat === null ? '' : tr('seat.number', { seat: state.seat + 1 })}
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
          {tr('away.back')}
        </button>
      )}

      {running && offered && open !== null && open.first && !open.opened.some(Boolean) && (
        <FirstBadge onPress={() => setExplaining(true)} />
      )}

      {/* The result is written only once the table has read it. The hand that has
          not opened yet has no hand name, no number and no stack on the screen: those are
          the result, and the result waits for the cards. */}
      {!running && (
        <>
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
            {state.handCategory === null ? '' : handName(state.handCategory, tr)}
          </div>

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
            {formatAmount(paid, i18n.language)}
          </div>

          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: y(STACK_TOP),
              textAlign: 'center',
              fontSize: t(STACK_SIZE),
              lineHeight: 1,
              color: 'var(--muted)',
            }}
          >
            {tr('showdown.stack', { amount: formatAmount(stack, i18n.language) })}
          </div>

          {/* The petals on the phone the pot paid (issue #226). It is laid in after the
              result so the petals cross it, and before the board and the buttons so
              neither the cards the hand was read on nor the press that deals the next
              one is ever behind them. */}
          {won > 0 && <Petals />}
        </>
      )}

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
            top={`${boardTop(frame)}px`}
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
            the hand is over does not show it after the fact. Until this seat
            opens — or the result is read — the cards are the back the table sees. */}
        {state.wentToShowdown && (
          <motion.div
            key={turned ? 'up' : 'down'}
            initial={{ opacity: 0.2 }}
            animate={{ opacity: 1 }}
            transition={{ duration: still ? 0 : 0.16 }}
          >
            <CardRow cards={state.holeCards} width={near.width} faceDown={!turned} />
          </motion.div>
        )}
      </div>

      {/* A hand given up is still two cards on the felt, face down, with the one
          word under them: the table saw the seat fold at the showdown. */}
      {mucked && (
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: near.top + near.width * CARD_SHAPE + u(10),
            textAlign: 'center',
            fontSize: t(11),
            letterSpacing: '0.18em',
            color: 'var(--muted)',
          }}
        >
          {tr('showdown.muck')}
        </div>
      )}

      <div
        ref={press}
        style={{ position: 'absolute', left: 0, right: 0, top: pressTop, height: 0 }}
      />

      {/* The sequence's own two presses: open the hand, and — only for a hand
          losing to one already shown — give it up instead. The all-in seats have
          neither: the room turns them up on its beat. The fade wraps them in a box
          the screen's size: a transform on the wrapper would make it their
          containing block, and move both out from under the hand. */}
      {running && offered && open !== null && open.canOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: still ? 0 : 0.24 }}
          style={{ position: 'absolute', inset: 0 }}
        >
          <Pill primary onPress={() => onShowdown('open')} style={{ top: pressTop }}>
            {tr('showdown.open')}
          </Pill>
          {open.canMuck && (
            <button
              type="button"
              onClick={() => onShowdown('muck')}
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                top: `min(${y(MUCK_TOP)}, ${clearOfFoot(0)})`,
                height: u(44),
                textAlign: 'center',
                fontSize: t(12),
                letterSpacing: '0.08em',
                color: 'var(--fg-64)',
              }}
            >
              {tr('showdown.muck')}
            </button>
          )}
        </motion.div>
      )}

      {/* The 1s before the button and the 3s the opened hands stand are the
          room's waits and are not drawn: a bar of the screen's own drifts from
          the room, and from one phone to the next. The button appearing and the
          result arriving are what those waits say. */}

      {!running && move !== null && (
        <Pill primary onPress={() => onDealerMove(move.move)} style={{ top: pressTop }}>
          {move.label}
        </Pill>
      )}

      {/* The way out waits for the sequence to be read: leaving halfway through
          would take a hand away from the table that has not shown it yet. */}
      {!running && (
        <LeaveConfirm onLeave={onLeave} warnLostSeat={warnLostSeat} armed={armed} />
      )}

      {/* Last, so it covers the band the seat would wait in: a seat that has been
          cleaned out is not waiting for the next hand, it is choosing whether
          there is one. The result and the cards it lost with stay above it. */}
      {!running && state.busted && <BustedSheet onRevive={onRevive} onLeave={onLeave} />}

      {explaining && <FirstDialog onClose={() => setExplaining(false)} still={still} />}
    </div>
  )
}
