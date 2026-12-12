import { useState } from 'react'
import type { CSSProperties } from 'react'
import { Hand } from '../table/Hand'
import { Numbers } from '../table/Numbers'
import { OddsPanel } from '../table/OddsPanel'
import { RaiseSheet } from '../table/RaiseSheet'
import { blindStyle, timings } from '../table/motion'
import { Board } from '../ui/Board'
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

/** The action row's margins, its top and the gap between its pills, in design px. */
const ACTIONS = { left: 24, top: 470, gap: { three: 9, two: 12 } }

/** Where 「あなたの番」 is written: the design's 100 baseline at 20px, trimmed to its cap. */
const TURN = { top: 85.5 }

/**
 * The board band of a room with no dealer (designs/142): five 62-wide slots,
 * eight apart from the 24 margin, in the room between the numbers and the row of
 * actions. The design gives the label's baseline at 322 and the cards at 330; a
 * cap is trimmed to its baseline rather than to its box, so the label is placed
 * at 322 less the 11px cap that ends on it.
 */
const BOARD = { left: 24, width: 62, gap: 8, top: 330, label: 314 }

/**
 * Where the way out sits: under the seat's own number at the top right, in the
 * row the badge is read from. The band the board takes is the strip of the
 * screen it used to sit in, and designs/142 keeps the board's five cards where
 * the screen's controls are not.
 */
const AWAY = { top: 74 }

/**
 * How long the way out takes to go while the cards are lifted (designs/142 §3):
 * the 120ms linear the seat's own furniture moves in, and none of it when the
 * phone asks for less movement.
 */
const AWAY_FADE = 120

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
  onDealerMove,
  peek,
  raise: openRaise,
}: {
  state: TableState
  onAction: (action: Action, amount?: number) => void
  /** Step away from the table, or come back to it. The room keeps the seat. */
  onAway: (away: boolean) => void
  onDealerMove: (move: DealerAction) => void
  /** Dev gallery only: hold the cards lifted, or the raise sheet open. */
  peek?: boolean
  raise?: boolean
}) {
  const [held, setHolding] = useState(false)
  const [raising, setRaising] = useState(openRaise === true)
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
  // The one row is either three choices or two: with nothing to call there is
  // nothing to fold to, and a fold button that always folds would be the only
  // thing on the screen worth pressing twice (rule 16).
  const canCheck = state.callAmount === 0

  return (
    <div className="screen" onPointerDown={enterFullscreenOnce}>
      {/* The line at the top is this seat's turn and nothing else: waiting for
          it is not a dimmed line, it is none (rule 15). */}
      {(state.isTurn || move !== null) && <LiveEdge on />}

      {/* The top line is the room's own: which table this is, what it costs to
          sit in it, and which seat you took. */}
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

      {/* The far side: the badge this seat wears, and the word for whose turn it
          is. Both are read from across the table, so both are the size of text
          rather than the size of a caption. The word is where 「あなたの番」 is
          written whether or not it is yours: 朱 means this seat and nothing
          else, so somebody else's turn is the same words in grey, in the same
          place at the same size — the row does not move when the turn arrives
          (rule 15). */}
      <div
        style={{
          position: 'absolute',
          left: x(24),
          right: x(24),
          top: y(68),
          height: 48,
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
          fontSize: 20,
          fontWeight: 600,
          letterSpacing: '0.14em',
          color: state.isTurn ? 'var(--acc)' : 'var(--muted)',
          whiteSpace: 'nowrap',
        }}
      >
        {state.away
          ? '離席中'
          : state.isTurn
            ? 'あなたの番'
            : state.toAct === null
              ? ''
              : `${state.toAct + 1}番の番`}
      </span>

      <Numbers bet={state.bet} stack={state.stack} arrive={arrive} />

      {/* Stepping away sits under the seat's own number, out of the lane the bet
          and the stack own: it is what a player reaches for when putting the
          phone down, not something to catch on the way to a raise. Lifting the
          cards puts it back as well — the two cards and the board are what the
          thumb is on, and this is the one control it would land on by accident —
          in the same fade the rest of the seat's furniture moves in. */}
      <button
        type="button"
        onClick={() => onAway(!state.away)}
        tabIndex={peeking ? -1 : undefined}
        aria-hidden={peeking}
        style={{
          position: 'absolute',
          right: x(24),
          top: y(AWAY.top),
          padding: '8px 0 8px 12px',
          fontSize: 11,
          letterSpacing: '0.08em',
          color: state.away ? 'var(--fg)' : 'var(--fg-50)',
          opacity: peeking ? 0 : 1,
          pointerEvents: peeking ? 'none' : undefined,
          transition: still ? undefined : `opacity ${AWAY_FADE}ms linear`,
        }}
      >
        {state.away ? '復席' : '離席'}
      </button>

      {/* The middle of the screen is the row of actions, or the dealer's one
          button where a street is waiting to be opened. It cannot be both: a
          street that has closed has no bet to fold to. */}
      {move !== null ? (
        <Pill primary onPress={() => onDealerMove(move.move)} style={{ top: y(468) }}>
          {move.label}
        </Pill>
      ) : (
        state.isTurn && (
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
              gap: canCheck ? ACTIONS.gap.two : ACTIONS.gap.three,
            }}
          >
            {!canCheck && (
              <ActionButton
                label="フォールド"
                fontSize={12}
                onPress={() => {
                  setHolding(false)
                  press('fold')
                }}
              />
            )}
            <ActionButton
              label={answer}
              fontSize={14}
              tone="fill"
              onPress={() => press(state.callAmount > 0 ? 'call' : 'check')}
            />
            <ActionButton label="レイズ" fontSize={canCheck ? 14 : 13} onPress={raise} />
          </div>
        )
      )}

      {/* Lifting the cards puts everything above them back: the bet, the
          buttons, the badge. Only the hand and its odds stay lit. */}
      {peeking && <div className="layer" style={{ background: 'rgba(7, 7, 8, 0.55)' }} />}

      {/* A room with no dealer deals the board to every phone in it (designs/142):
          the same five slots the dealer's screen draws, between the numbers above
          and the row of actions below. A room with a dealer keeps its board on
          that screen, so this one draws no band at all rather than a second copy
          of the cards the table already has in front of it.

          It comes after the veil on purpose: the lifted cards are read against
          these, and the odds beside them are counted on these, so a board left
          under the veil would leave the numbers without their grounds. */}
      {!state.hasDealer && (
        <>
          <span
            className="cap"
            style={{
              position: 'absolute',
              left: x(BOARD.left),
              top: y(BOARD.label),
              fontSize: 11,
              fontWeight: 500,
              letterSpacing: '0.12em',
              color: 'var(--muted)',
            }}
          >
            ボード
          </span>
          <Board
            cards={state.community}
            width={BOARD.width}
            gap={BOARD.gap}
            left={BOARD.left}
            top={y(BOARD.top)}
            unit={x}
          />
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
            unit: state.currentBet > 0 ? state.currentBet : state.bigBlind,
            min: state.minBet,
            max: state.stack + state.bet,
          }}
          onConfirm={confirmRaise}
          onClose={() => setRaising(false)}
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

/** One of the actions: a pill wide enough for the longest word, and pressable. */
function ActionButton({
  label,
  fontSize,
  tone = 'outline',
  onPress,
}: {
  label: string
  fontSize: number
  tone?: 'outline' | 'fill'
  onPress: () => void
}) {
  return (
    <button
      type="button"
      onClick={onPress}
      style={{
        flex: 1,
        height: 58,
        borderRadius: 29,
        fontSize,
        whiteSpace: 'nowrap',
        background: tone === 'fill' ? 'var(--fg)' : 'var(--bg-800)',
        color: tone === 'fill' ? 'var(--bg-950)' : 'var(--fg)',
        // Every pill carries an edge, transparent where it is not drawn: the row
        // is a row of equals, and a fill without one would be 2px the thinner.
        border: `1px solid ${tone === 'fill' ? 'transparent' : 'rgba(246, 244, 238, 0.14)'}`,
        cursor: 'pointer',
      }}
    >
      {label}
    </button>
  )
}
