import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import { boardBox, type BoardBox } from '../dealerBoard'
import { enterFullscreenOnce } from '../fullscreenOnce'
import { formatAmount, MIN_PLAYERS, type DealerSeat, type DealerState, type Phase } from '../game'
import { CardFace } from '../ui/Card'
import { Felt } from '../ui/Felt'
import { LeaveConfirm } from '../ui/LeaveConfirm'
import { LiveEdge } from '../ui/LiveEdge'
import { Pill } from '../ui/Pill'
import type { Connection } from '../room'

/**
 * The room creator's screen: the board itself, lying on the table in landscape
 * while the players hold their own phones. The room deals and opens by itself,
 * so the one move left here is the hand it leaves standing — the one a showdown
 * decided by comparing hands — and the board says what else it is waiting for.
 *
 * The board is landscape even in an upright hand: it is turned on the spot there
 * (see `boardBox`) rather than the phone being asked to turn.
 */

/**
 * The board is read from across the table, so the two things on it are the size
 * of the felt's own furniture: the cards at 88 and the pot at 40. Everything a
 * player reads for themselves is on their screen, not here.
 */
const CARD_W = 88
const SLOT = { width: CARD_W, height: CARD_W * 1.44, borderRadius: CARD_W * 0.1 }

/**
 * The ring the seats sit on, as a share of the screen. Three quarters of the
 * circle, starting at the bottom left: the bottom edge is where the dealer is,
 * and the two moves belong there rather than among the players. The ring is
 * pushed out to the edges because the middle now belongs to the cards: a seat
 * carries a number and a word, so the ring only has to clear the board.
 */
const RING_X = 43
const RING_Y = 41
const RING_START = Math.PI * 0.75
const RING_SPAN = Math.PI * 1.5

const PHASE_LABEL: Record<Phase, string> = {
  waiting: '着席待ち',
  preflop: 'プリフロップ',
  flop: 'フロップ',
  turn: 'ターン',
  river: 'リバー',
  showdown: 'ショーダウン',
}

/**
 * Where the way out sits on this screen. The middle of the bottom edge is the
 * deal button's here, so the question goes in the corner it is not using.
 */
const LEAVE = { left: 20, right: 'auto' } as const

export function Dealer({
  state,
  connection,
  error,
  onDeal,
  onLeave,
}: {
  state: DealerState | null
  connection: Connection
  error: string | null
  onDeal: () => void
  onLeave: () => void
}) {
  const board = useBoard()

  if (state === null) {
    return (
      <div className="screen">
        <Felt />
        <LiveEdge on={false} />
        <div style={{ ...CENTRE, fontSize: 13, color: 'var(--fg-64)' }}>
          {connection === 'lost'
            ? 'つながりを待っています'
            : error !== null
              ? error
              : 'ディーラーとして接続しています…'}
        </div>
        <LeaveConfirm closing onLeave={onLeave} style={LEAVE} />
      </div>
    )
  }

  const pot = state.players.reduce((sum, player) => sum + player.totalBet, 0)
  // The room deals and opens on its own timer; the hand it does not deal itself
  // is the one a showdown decided, and that one waits for this button. A street
  // still waiting is the room's to open too, so the board offers no move for it.
  const next =
    state.canDeal && state.wentToShowdown
      ? { label: '次のハンドを配る', press: onDeal }
      : null

  return (
    <div className="screen gesture" style={boardStyle(board)} onPointerDown={enterFullscreenOnce}>
      <Felt />
      <LiveEdge on={next !== null} />

      <div
        style={{
          position: 'absolute',
          left: 20,
          top: 12,
          display: 'flex',
          alignItems: 'baseline',
          gap: 10,
        }}
      >
        <span style={{ fontSize: 17, letterSpacing: '0.22em', color: 'var(--acc)' }}>
          {state.roomId}
        </span>
        <span style={{ fontSize: 13, color: 'var(--fg-50)' }}>{PHASE_LABEL[state.phase]}</span>
        {state.hand > 0 && (
          <span className="num" style={{ fontSize: 13, color: 'var(--fg-50)' }}>
            ハンド {state.hand}
          </span>
        )}
      </div>
      <div style={{ position: 'absolute', right: 20, top: 14, fontSize: 13, color: 'var(--fg-50)' }}>
        ブラインド {state.smallBlind} / {state.bigBlind}
      </div>

      {state.players.map((player) => (
        <Seat
          key={player.seat}
          player={player}
          seats={state.seats}
          button={state.button === player.seat}
        />
      ))}

      <div style={{ ...CENTRE, width: '100%' }}>
        {/* The label is set outside the number rather than before it, so the pot
            keeps the line the cards under it are centred on. It costs no height
            either: a landscape phone is short, and the board has to leave the
            seats their ring. */}
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <div style={{ position: 'relative', display: 'inline-block' }}>
            <div
              className="num"
              style={{ fontSize: 40, lineHeight: 1.1, fontWeight: 700, color: 'var(--acc)' }}
            >
              {formatAmount(pot)}
            </div>
            <div
              style={{
                position: 'absolute',
                right: '100%',
                top: '50%',
                transform: 'translateY(-50%)',
                marginRight: 10,
                fontSize: 13,
                letterSpacing: '0.08em',
                whiteSpace: 'nowrap',
                color: 'var(--fg-50)',
              }}
            >
              ポット
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 10 }}>
          {Array.from({ length: 5 }, (_, index) => {
            const card = state.community[index]
            return card === undefined ? (
              <div key={index} style={{ ...SLOT, border: '1px dashed rgba(241,241,239,0.16)' }} />
            ) : (
              <CardFace key={index} rank={card.rank} suit={card.suit} width={CARD_W} />
            )
          })}
        </div>
        <div style={{ fontSize: 13, color: 'var(--fg-64)', marginTop: 10 }}>{statusOf(state)}</div>
        {/* Where the money went. The seats no longer say it, so the pot does: a
            split pot names its parts, and a whole one is already the number
            above, so only its winners are added there. */}
        {state.pots.length > 1 &&
          state.pots.map((dealt, index) => (
            <div
              key={index}
              className="num"
              style={{ fontSize: 13, color: 'var(--fg-50)', marginTop: 2 }}
            >
              {index === 0 ? 'メイン' : `サイド ${index}`} {formatAmount(dealt.amount)}
              {took(dealt.winners)}
            </div>
          ))}
        {state.pots.length === 1 && state.pots[0].winners.length > 0 && (
          <div className="num" style={{ fontSize: 15, color: 'var(--acc)', marginTop: 2 }}>
            {took(state.pots[0].winners)}
          </div>
        )}
      </div>

      {next !== null && (
        <Pill
          onPress={next.press}
          style={{ left: '50%', right: 'auto', width: 240, marginLeft: -120, bottom: 16 }}
        >
          <span style={{ fontSize: 15 }}>{next.label}</span>
        </Pill>
      )}

      {(state.phase === 'waiting' || state.phase === 'showdown') &&
        state.players.length < MIN_PLAYERS && (
          <div
            style={{
              position: 'absolute',
              left: '50%',
              bottom: 84,
              transform: 'translateX(-50%)',
              fontSize: 11,
              color: 'var(--fg-50)',
            }}
          >
            {MIN_PLAYERS} 人からはじめられます
          </div>
        )}

      {connection === 'lost' && (
        <div
          style={{
            position: 'absolute',
            left: '50%',
            bottom: 84,
            transform: 'translateX(-50%)',
            fontSize: 11,
            color: 'var(--red)',
          }}
        >
          つながりを待っています
        </div>
      )}

      <LeaveConfirm closing onLeave={onLeave} style={LEAVE} />

      {error !== null && connection !== 'lost' && (
        <div
          style={{
            position: 'absolute',
            right: 20,
            bottom: 16,
            fontSize: 11,
            color: 'var(--fg-50)',
          }}
        >
          {error}
        </div>
      )}
    </div>
  )
}

function Seat({
  player,
  seats,
  button,
}: {
  player: DealerSeat
  seats: number
  button: boolean
}) {
  const angle = RING_START + (player.seat / seats) * RING_SPAN
  const place = {
    left: `calc(50% + ${(Math.cos(angle) * RING_X).toFixed(2)}%)`,
    top: `calc(50% + ${(Math.sin(angle) * RING_Y).toFixed(2)}%)`,
  }
  // What the board has to say about a seat: who is out, and at the showdown the
  // hand they turned over. The chips are not here — a stack and a bet under
  // every seat were a table of numbers nobody reads across a table, and they
  // were what made the board busy. Who took the pot is said once, under it.
  //
  // One mark line and no more: the ring around a board this size leaves about
  // 34px between the cards and the edge of a landscape phone, and a third line
  // reaches back into the cards.
  const mark = player.folded
    ? 'フォールド'
    : player.handName ?? (player.allIn ? 'オールイン' : null)
  return (
    <div
      style={{
        position: 'absolute',
        ...place,
        transform: 'translate(-50%,-50%)',
        width: 84,
        textAlign: 'center',
        opacity: player.folded ? 0.6 : 1,
      }}
    >
      <div
        style={{
          fontSize: 13,
          lineHeight: 1.5,
          letterSpacing: '0.08em',
          color: button ? 'var(--acc)' : 'var(--fg-50)',
        }}
      >
        {player.seat + 1} 番{button ? ' · BTN' : ''}
      </div>
      {mark !== null && (
        <div style={{ fontSize: 14, lineHeight: 1.5, color: 'var(--fg-64)' }}>{mark}</div>
      )}
    </div>
  )
}

/** ` → 2番・5番`, or nothing while a pot is still waiting on the showdown. */
function took(winners: number[]): string {
  return winners.length === 0 ? '' : ` → ${winners.map((seat) => `${seat + 1}番`).join('・')}`
}

function statusOf(state: DealerState): string {
  if (state.awaitingReveal) return 'まもなく場を開きます'
  if (state.phase === 'showdown') return state.wentToShowdown ? 'ショーダウン（役で勝負）' : 'ショーダウン'
  if (state.phase === 'waiting') {
    return state.players.length < MIN_PLAYERS
      ? `着席を待っています（${state.players.length}人）`
      : 'まもなく配ります'
  }
  return 'ベット中'
}

const CENTRE = {
  position: 'absolute' as const,
  left: '50%' as const,
  top: '50%' as const,
  transform: 'translate(-50%,-50%)',
  textAlign: 'center' as const,
}

/**
 * Where the board is drawn. A phone lying sideways already is the screen. An
 * upright one gets a box with the viewport's two sides swapped, turned a quarter
 * turn about its middle: the board lies landscape without the phone being asked
 * to turn. Pinned to the viewport rather than to the screen, so the middle it
 * turns about is the middle of the glass.
 *
 * Hit testing follows a transform, so the buttons and the way out stay under the
 * finger where they are drawn.
 */
function boardStyle(board: BoardBox): CSSProperties | undefined {
  if (!board.turned) return undefined
  return {
    position: 'fixed',
    left: '50%',
    top: '50%',
    width: board.width,
    height: board.height,
    transform: 'translate(-50%,-50%) rotate(90deg)',
  }
}

/**
 * The board's box, followed as the screen changes under it: the phone is turned,
 * a bar slides away, and the board has to lie the way the glass does now rather
 * than the way it did when the screen opened.
 */
function useBoard(): BoardBox {
  const [board, setBoard] = useState(() => boardBox(window.innerWidth, window.innerHeight))
  useEffect(() => {
    const update = () => setBoard(boardBox(window.innerWidth, window.innerHeight))
    window.addEventListener('resize', update)
    window.addEventListener('orientationchange', update)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('orientationchange', update)
    }
  }, [])
  return board
}
