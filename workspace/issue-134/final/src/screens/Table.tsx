import { useState } from 'react'
import type { CSSProperties } from 'react'
import { Hand } from '../table/Hand'
import { Numbers } from '../table/Numbers'
import { OddsPanel } from '../table/OddsPanel'
import { RaiseSheet } from '../table/RaiseSheet'
import { AwayButton } from '../table/AwayButton'
import { MoveSheet } from '../table/MoveSheet'
import { SeatChip } from '../table/SeatChip'
import { blindStyle, timings } from '../table/motion'
import { LiveEdge } from '../ui/LiveEdge'
import { Pill } from '../ui/Pill'
import { x, y } from '../ui/design'
import { usePrefersReducedMotion } from '../ui/usePrefersReducedMotion'
import { dealerMove, type DealerAction } from '../dealerMove'
import { enterFullscreenOnce } from '../fullscreenOnce'
import { vibrate } from '../haptics'
import { sound } from '../sound'
import { atLeastOdds, handOdds } from '../../game/odds'
import { betAction, formatAmount, type Action, type TableState } from '../game'

/** The action row's margins and the gap between its pills, in design px. */
const ACTIONS = { left: 24, gap: 9 }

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
  /** A line the room said about this table, such as a move it had to drop. */
  notice?: string | null
  /** Dev gallery only: hold the cards lifted, the raise sheet or the move sheet open. */
  peek?: boolean
  raise?: boolean
  sheet?: boolean
}) {
  const [held, setHolding] = useState(false)
  const [raising, setRaising] = useState(openRaise === true)
  const [moving, setMoving] = useState(openSheet)
  const peeking = peek === true || held
  const [odds, setOdds] = useState<{ category: number; probability: number }[]>(() =>
    peek === true ? atLeastOdds(handOdds(state.holeCards, state.community)) : [],
  )
  const move = dealerMove(state.dealer, state.phase)
  const folded = state.actionResult?.action === 'fold'
  // The blind this seat posted comes forward in the design's 240ms beat, and the
  // ante is not part of it: the number is the bet the room sent (palm-motion).
  const still = usePrefersReducedMotion()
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
    if (!state.isTurn) return
    vibrate('light')
    setRaising(true)
  }

  const confirmRaise = (amount: number) => {
    setRaising(false)
    vibrate('medium')
    sound.confirm()
    onAction(betAction(amount, state.stack + state.bet), amount)
  }

  const answer = state.callAmount > 0 ? `コール ${formatAmount(state.callAmount)}` : 'チェック'

  return (
    <div className="screen" onPointerDown={enterFullscreenOnce}>
      <LiveEdge on={state.isTurn || move !== null} />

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
          fontSize: 13,
          color: 'var(--muted)',
        }}
      >
        <span style={{ letterSpacing: '0.06em' }}>{state.roomId}</span>
        <span>
          {state.smallBlind}/{state.bigBlind}
          {state.ante > 0 ? ` ・ アンティ ${formatAmount(state.ante)}` : ''}
        </span>
        {/* The seat chip's lane: it is placed on its own so its 30px height sits
            where the design draws it, and this keeps the blinds in the middle. */}
        <span style={{ width: 72 }} />
      </div>

      {state.seat !== null && (
        <SeatChip seat={state.seat} moveTo={state.moveTo} onPress={() => setMoving(true)} />
      )}

      {/* The far side: the badge this seat wears, and the word for whose turn it
          is. Both are read from across the table, so both are the size of text
          rather than the size of a caption. */}
      <div
        style={{
          position: 'absolute',
          left: x(24),
          right: x(24),
          top: y(68),
          height: 48,
          display: 'flex',
          alignItems: 'center',
          gap: 20,
        }}
      >
        {state.post !== null && <Badge post={state.post} state={state} arrive={arrive} />}
        <span
          style={{
            fontSize: 21,
            letterSpacing: '-0.01em',
            color: state.isTurn ? 'var(--acc)' : 'var(--fg-64)',
            whiteSpace: 'nowrap',
          }}
        >
          {state.away
            ? '離席中'
            : state.isTurn
              ? 'あなたの番'
              : state.waitingForBigBlind
                ? // Back at the table, but the big blind has not come round yet:
                  // the seat is in the ring and is dealt nothing until it does.
                  'BB待ち'
                : state.toAct === null
                  ? ''
                  : `${state.toAct + 1}番の番`}
        </span>
      </div>

      <Numbers bet={state.bet} stack={state.stack} dim={!state.isTurn} arrive={arrive} />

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
            fontSize: 13,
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
        <Pill primary onPress={() => onDealerMove(move.move)} style={{ top: y(468) }}>
          {move.label}
        </Pill>
      ) : (
        <div
          style={{
            position: 'absolute',
            left: x(ACTIONS.left),
            right: x(ACTIONS.left),
            top: y(468),
            display: 'flex',
            gap: ACTIONS.gap,
          }}
        >
          <ActionButton
            label="フォールド"
            fontSize={12}
            disabled={!state.isTurn}
            onPress={() => {
              if (!state.isTurn) return
              setHolding(false)
              press('fold')
            }}
          />
          <ActionButton
            label={answer}
            fontSize={14}
            tone="fill"
            disabled={!state.isTurn}
            onPress={() => press(state.callAmount > 0 ? 'call' : 'check')}
          />
          <ActionButton
            label="レイズ"
            fontSize={13}
            disabled={!state.isTurn}
            onPress={raise}
          />
        </div>
      )}

      {/* Lifting the cards puts everything above them back: the bet, the
          buttons, the badge. Only the hand and its odds stay lit. */}
      {peeking && <div className="layer" style={{ background: 'rgba(7, 7, 8, 0.55)' }} />}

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
            unit: state.currentBet > 0 ? state.currentBet : state.bigBlind,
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
    </div>
  )
}

/** The button badge: 朱 for the button, an outline for a blind (designs/111). */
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
        height: 48,
        padding: '0 18px',
        borderRadius: 24,
        fontSize: 21,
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

/** One of the three actions: a pill wide enough for the longest word, and pressable. */
function ActionButton({
  label,
  fontSize,
  tone = 'outline',
  disabled,
  onPress,
}: {
  label: string
  fontSize: number
  tone?: 'outline' | 'fill'
  disabled: boolean
  onPress: () => void
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onPress}
      style={{
        flex: 1,
        height: 50,
        borderRadius: 25,
        fontSize,
        whiteSpace: 'nowrap',
        background: tone === 'fill' ? 'var(--fg)' : 'transparent',
        color: tone === 'fill' ? 'var(--bg-950)' : 'var(--fg)',
        border: tone === 'fill' ? 'none' : '1px solid rgba(246, 244, 238, 0.18)',
        // A button this seat cannot press says so before it is pressed: the row
        // is one shape at full strength all through the other seats' turns.
        opacity: disabled ? 0.4 : 1,
        cursor: disabled ? 'default' : 'pointer',
      }}
    >
      {label}
    </button>
  )
}
