import { useState } from 'react'
import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { Hand } from '../table/Hand'
import { Numbers } from '../table/Numbers'
import { OddsPanel } from '../table/OddsPanel'
import { RaiseSheet } from '../table/RaiseSheet'
import { AwayButton } from '../table/AwayButton'
import { BustedSheet } from '../table/BustedSheet'
import { MoveSheet } from '../table/MoveSheet'
import { RowButton } from '../table/RowButton'
import { SeatChip } from '../table/SeatChip'
import { blindStyle, timings } from '../table/motion'
import { Board, useBoardDeal, useBoardRow } from '../ui/Board'
import { LiveEdge } from '../ui/LiveEdge'
import { Pill } from '../ui/Pill'
import { u, x, y } from '../ui/design'
import { useUnit } from '../ui/Stage'
import { usePrefersReducedMotion } from '../ui/usePrefersReducedMotion'
import { useCountUp } from '../ui/countUp'
import { dealerMove, type DealerAction } from '../dealerMove'
import { vibrate } from '../haptics'
import { sound } from '../sound'
import { atLeastOdds, handOdds } from '../../game/odds'
import { betAction, formatAmount, type Action, type TableState } from '../game'

/** The action row's margins, its top and the gap between its pills, in design px. */
const ACTIONS = { left: 24, top: 470, gap: { three: 9, two: 12 } }

/** Where the turn's word is written: the design's 100 baseline at 20px, trimmed to its cap. */
const TURN = { top: 85.5 }

/**
 * The board band of a room with no dealer (designs/142 §4): the pot, then five
 * slots eight apart from the 24 margin, in the room between the numbers and the
 * row of actions.
 *
 * The pot is here because nothing else in such a room shows it: the dealer's
 * screen does, and a room without one has no such screen, so a call and a raise
 * would both be sized against a figure nobody can read. It also names the band —
 * a second word over the cards says nothing the pot has not already said.
 *
 * The design gives the pot's label its baseline at 300 and its value at 332, and
 * the cards at 346. A cap is trimmed to its baseline rather than to its box, so
 * each line is placed at its baseline less its cap: 8 at 11px, 20.4 at 28.
 *
 * The 62 is the width a 390 phone gives a card, which is the frame the design is
 * drawn in; the band is measured before the row is placed, so it is also what
 * stands in for that measure until the first paint.
 */
const BOARD = { left: 24, width: 62, gap: 8, top: 346, potLabel: 292, potValue: 311.6, potSize: 28 }

/**
 * 05, 06 and 08 — the table (designs/111, palm-table).
 *
 * Read top to bottom, the screen is the table's depth: the far side at the top
 * is what the seats opposite read from your phone — the bet, your stack and the
 * badge you are wearing — and the near side at the bottom is what only you see,
 * the two cards. Between them is the one row that is yours to press.
 *
 * There is no gesture left on this screen. Fold, call and raise are buttons, the
 * cards turn over under a thumb, and the only thing that drags is the amount on
 * the raise sheet. A hand cannot be folded by accident because nothing on the
 * felt folds it.
 */
export function Table({
  state,
  onAction,
  onAway,
  onMove,
  onDealerMove,
  onRevive,
  onLeave,
  notice = null,
  peek,
  raise: openRaise,
  sheet: openSheet = false,
}: {
  state: TableState
  onAction: (action: Action, amount?: number) => void
  /** Step away from the table, or come back to it. The room keeps the seat. */
  onAway: (away: boolean) => void
  /**
   * Ask for another seat, or `null` to take the request back. A hand in progress
   * makes the room hold it for the deal.
   */
  onMove: (seat: number | null) => void
  onDealerMove: (move: DealerAction) => void
  /** Buy back in after being cleaned out: the two answers `BustedSheet` offers. */
  onRevive: () => void
  /** Give the seat up, which is the other half of the same question. */
  onLeave: () => void
  /** A line the room said about this table, such as a move it had to drop. */
  notice?: string | null
  /** Dev gallery only: hold the cards lifted, the raise sheet or the move sheet open. */
  peek?: boolean
  raise?: boolean
  sheet?: boolean
}) {
  const { t, i18n } = useTranslation()
  const [held, setHolding] = useState(false)
  const [raising, setRaising] = useState(openRaise === true)
  const [moving, setMoving] = useState(openSheet)
  const peeking = peek === true || held
  const [odds, setOdds] = useState<{ category: number; probability: number }[]>(() =>
    peek === true ? atLeastOdds(handOdds(state.holeCards, state.community)) : [],
  )
  const move = dealerMove(state.dealer, state.hand, t)
  const folded = state.actionResult?.action === 'fold'
  // The five cards share the room between the margins rather than each keeping
  // the design's 62 (designs/142 §1), and the band is watched rather than read
  // once, so a turned phone does not keep a width that no longer fits.
  const unit = useUnit()
  const { band, row } = useBoardRow({ width: BOARD.width * unit, gap: BOARD.gap * unit })
  // The street that has just arrived, and whether its cards are still being laid
  // and turned. The room opens a street and gives this seat the turn in the same
  // snapshot, so the row waits for the board it is acting on rather than offering
  // a bet on cards nobody has read yet (issue #290) — in a room with a dealer too,
  // where the board this seat waits for is the one on the table's own screen.
  const deal = useBoardDeal(state.community.length, !state.hasDealer)
  const acting = state.isTurn && !deal.dealing
  // The blind this seat posted comes forward in the design's 240ms beat, and the
  // ante is not part of it: the number is the bet the room sent (palm-motion).
  const still = usePrefersReducedMotion()
  const pot = useCountUp(state.pot)
  const arrive: CSSProperties | undefined =
    state.post === 'small' || state.post === 'big' ? blindStyle(state.post, timings(still)) : undefined

  // The odds are only read when the cards are lifted, and only from the cards
  // this seat holds: sampling a preflop runout is a thousand hands of work, and
  // a screen that rendered it would stall the deal.
  const lift = (on: boolean) => {
    setHolding(on)
    if (on) setOdds(atLeastOdds(handOdds(state.holeCards, state.community)))
  }

  const press = (action: Action, amount?: number) => {
    vibrate('light')
    sound.confirm()
    onAction(action, amount)
  }

  const raise = () => {
    if (!acting) return
    vibrate('light')
    setRaising(true)
  }

  const confirmRaise = (amount: number) => {
    setRaising(false)
    vibrate('medium')
    sound.confirm()
    onAction(betAction(amount, state.stack + state.bet), amount)
  }

  const answer =
    state.callAmount > 0
      ? t('table.call', { amount: formatAmount(state.callAmount, i18n.language) })
      : t('table.check')
  // The one row is either three choices or two: with nothing to call there is
  // nothing to fold to, and a fold button that always folds would be the only
  // thing on the screen worth pressing twice (rule 16).
  const canCheck = state.callAmount === 0
  // Nothing to call is not the same as nothing to raise: the big blind with the
  // bet brought back to it has nothing to call and is still facing a bet, so its
  // one aggressive choice is a raise and its sizing is measured against the
  // round's own bet. Only a street nobody has bet opens with a bet of its own.
  const opening = state.currentBet === 0
  const aggressive = opening ? t('table.bet') : t('table.raise')

  return (
    <div className="screen">
      {/* The line at the top is this seat's turn and nothing else: waiting for
          it is not a dimmed line, it is none (rule 15). */}
      {(state.isTurn || move !== null) && <LiveEdge on />}

      {/* The top line is the room's own: which table this is, what it costs to
          sit in it, and — in the lane on the right — the seat you took, which is
          also the way to another one. */}
      <div
        style={{
          position: 'absolute',
          left: x(24),
          right: x(24),
          top: y(30),
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          fontSize: u(13),
          color: 'var(--muted)',
        }}
      >
        <span style={{ letterSpacing: '0.06em' }}>{state.roomId}</span>
        <span>
          {state.smallBlind}/{state.bigBlind}
          {state.ante > 0 ? t('common.ante', { amount: formatAmount(state.ante, i18n.language) }) : ''}
        </span>
        {/* The seat chip's lane: it is placed on its own so its 30px height sits
            where the design draws it, and this keeps the blinds in the middle. */}
        <span style={{ width: u(72) }} />
      </div>

      {state.seat !== null && (
        <SeatChip seat={state.seat} moveTo={state.moveTo} onPress={() => setMoving(true)} />
      )}

      {/* The far side: the badge this seat wears, and the word for whose turn it
          is. Both are read from across the table, so both are the size of text
          rather than the size of a caption. The word is where the turn is
          written whether or not it is yours: the accent means this seat and nothing
          else, so somebody else's turn is the same words in grey, in the same
          place at the same size — the row does not move when the turn arrives
          (rule 15). */}
      <div
        style={{
          position: 'absolute',
          left: x(24),
          right: x(24),
          top: y(68),
          height: u(48),
          display: 'flex',
          alignItems: 'center',
        }}
      >
        {state.post !== null && <Badge post={state.post} state={state} arrive={arrive} />}
      </div>
      <span
        className="cap"
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(TURN.top),
          textAlign: 'center',
          fontSize: u(20),
          fontWeight: 600,
          letterSpacing: '0.14em',
          color: state.isTurn ? 'var(--acc)' : 'var(--muted)',
          whiteSpace: 'nowrap',
        }}
      >
        {state.away
          ? t('table.away')
          : state.isTurn
            ? t('table.yourTurn')
            : state.waitingForBigBlind
              ? // Back at the table, but the big blind has not come round yet:
                // the seat is in the ring and is dealt nothing until it does.
                t('table.waitingBigBlind')
              : state.toAct === null
                ? ''
                : t('table.seatTurn', { seat: state.toAct + 1 })}
      </span>

      <Numbers bet={state.bet} stack={state.stack} arrive={arrive} />

      {/* Stepping away sits at the right end of the badge row (designs/134):
          out of the lane the bet and the stack own, and the first thing a thumb
          reaching for the phone's edge would otherwise find by accident. It is
          not on the screen at all once the cards are lifted. */}
      <AwayButton
        away={state.away}
        canAway={state.canAway}
        hidden={peeking || moving}
        onPress={onAway}
      />

      {/* What the room said about this table, in the gap between the badge row
          and the bet: a move it had to drop because the seat went to somebody
          else while the hand was running. */}
      {notice !== null && (
        <div
          style={{
            position: 'absolute',
            left: x(24),
            right: x(24),
            top: y(126),
            textAlign: 'center',
            fontSize: u(13),
            color: 'var(--acc)',
          }}
        >
          {notice}
        </div>
      )}

      {/* The middle of the screen is the row of actions, or the dealer's one
          button where a street is waiting to be opened. It cannot be both: a
          street that has closed has no bet to fold to. */}
      {move !== null ? (
        <Pill
          primary
          onPress={() => onDealerMove(move.move)}
          // The pill's word is part of the picture here (design.ts: `t()` is for
          // the screens a reader reads, not for the table).
          style={{ top: y(468), fontSize: u(17) }}
        >
          {move.label}
        </Pill>
      ) : (
        acting && (
          // Waiting is not a row of buttons greyed out: it is no row at all. The
          // place it would take is still here, so the hand and the numbers do
          // not jump when the turn comes (rule 15).
          <div
            style={{
              position: 'absolute',
              left: x(ACTIONS.left),
              right: x(ACTIONS.left),
              top: y(ACTIONS.top),
              display: 'flex',
              gap: u(canCheck ? ACTIONS.gap.two : ACTIONS.gap.three),
            }}
          >
            {!canCheck && (
              <RowButton
                label={t('table.fold')}
                fontSize={12}
                onPress={() => {
                  setHolding(false)
                  press('fold')
                }}
              />
            )}
            <RowButton
              label={answer}
              fontSize={14}
              tone="fill"
              onPress={() => press(state.callAmount > 0 ? 'call' : 'check')}
            />
            <RowButton label={aggressive} fontSize={canCheck ? 14 : 13} onPress={raise} />
          </div>
        )
      )}

      {/* Lifting the cards puts everything above them back: the bet, the
          buttons, the badge. Only the hand and its odds stay lit. */}
      {peeking && <div className="layer" style={{ background: 'rgba(7, 7, 8, 0.55)' }} />}

      {/* A room with no dealer deals the board to every phone in it (designs/142
          §4): the pot, then the same five slots the dealer's screen draws,
          between the numbers above and the row of actions below. A room with a
          dealer keeps its board on that screen, so this one draws no band at all
          rather than a second copy of the cards the table already has in front
          of it — and its pot stays there too, where the whole table reads it.

          It comes after the veil on purpose: the lifted cards are read against
          these, and the odds beside them are counted on these, so a board left
          under the veil would leave the numbers without their grounds. The pot
          is the other half of that count and stays lit with them. */}
      {!state.hasDealer && (
        <>
          {/* The room the row has to share: the screen less its two margins. */}
          <div
            ref={band}
            style={{ position: 'absolute', left: x(BOARD.left), right: x(BOARD.left), top: 0, height: 0 }}
          />
          {/* The row is drawn before the pot, so a card on its way down to it
              passes behind the number rather than across it: the pot is what the
              chips are counted in, and it is never the thing obscured. */}
          <Board
            cards={state.community}
            width={row.card}
            top={y(BOARD.top)}
            place={(index) => `calc(${x(BOARD.left)} + ${index * row.step}px)`}
            dealt={deal.dealt}
          />
          <span
            className="cap"
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: y(BOARD.potLabel),
              textAlign: 'center',
              fontSize: u(11),
              fontWeight: 500,
              letterSpacing: '0.12em',
              color: 'var(--muted)',
            }}
          >
            {t('table.pot')}
          </span>
          {/* Accented, as the bet above is: this is chips that have gone in. It is the
              size of a caption next to a 132 bet, so the two numbers that turn a
              hand never read as one. */}
          <span
            className="num cap"
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: y(BOARD.potValue),
              textAlign: 'center',
              fontSize: u(BOARD.potSize),
              lineHeight: 1,
              color: 'var(--acc)',
            }}
          >
            {formatAmount(pot, i18n.language)}
          </span>
        </>
      )}

      {state.holeCards.length > 0 && (
        <Hand
          cards={state.holeCards}
          folded={folded}
          dimmed={state.away}
          fixed={peek}
          onPeek={lift}
        />
      )}

      <OddsPanel odds={odds} peeking={peeking} />

      {raising && (
        <RaiseSheet
          track={{
            // A street nobody has bet is opened with a bet, sized against the pot
            // the middle holds; a round that already has a bet is raised, sized
            // against what it takes to match it (`currentBet`), of which this
            // seat's own bet is already part. Either way the two ends are the
            // engine's: the smallest legal total, and the whole stack.
            kind: opening ? 'bet' : 'raise',
            basis: opening ? state.pot : state.currentBet,
            min: state.minBet,
            max: state.stack + state.bet,
          }}
          onConfirm={confirmRaise}
          onClose={() => setRaising(false)}
        />
      )}

      {moving && state.seat !== null && (
        <MoveSheet
          seats={state.seats}
          taken={state.taken}
          seat={state.seat}
          moveTo={state.moveTo}
          isTurn={state.isTurn}
          onMove={(seat) => {
            vibrate('light')
            setMoving(false)
            onMove(seat)
          }}
          onClose={() => setMoving(false)}
        />
      )}

      {state.busted && <BustedSheet onRevive={onRevive} onLeave={onLeave} />}
    </div>
  )
}

/** The button badge: accented for the button, an outline for a blind (designs/111). */
function Badge({
  post,
  state,
  arrive,
}: {
  post: 'button' | 'small' | 'big'
  state: TableState
  /** How a blind comes forward: the very same arrival the bet number makes. */
  arrive?: CSSProperties
}) {
  const label = post === 'button' ? 'BTN' : post === 'small' ? `SB ${state.smallBlind}` : `BB ${state.bigBlind}`
  const filled = post === 'button'
  return (
    <span
      style={{
        display: 'grid',
        placeItems: 'center',
        height: u(48),
        padding: `0 ${u(18)}`,
        borderRadius: u(24),
        fontSize: u(21),
        lineHeight: 1,
        whiteSpace: 'nowrap',
        background: filled ? 'var(--acc)' : 'transparent',
        color: filled ? 'var(--bg-950)' : 'var(--fg-64)',
        border: filled ? 'none' : '1px solid rgba(246, 244, 238, 0.18)',
        ...arrive,
      }}
    >
      {label}
    </span>
  )
}
