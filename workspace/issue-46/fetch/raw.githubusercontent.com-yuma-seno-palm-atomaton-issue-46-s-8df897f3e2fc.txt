import { useEffect, useState } from 'react'
import { enterFullscreenOnce } from '../fullscreenOnce'
import { formatAmount, MIN_PLAYERS, type DealerSeat, type DealerState, type Phase } from '../game'
import { CardFace } from '../ui/Card'
import { Felt } from '../ui/Felt'
import { LiveEdge } from '../ui/LiveEdge'
import { Pill } from '../ui/Pill'
import type { Connection } from '../room'

/**
 * The room creator's screen: the board itself, lying on the table in landscape
 * while the players hold their own phones. Two moves are here — deal a hand, and
 * open the street the betting just closed — because those are the dealer's work
 * at a real table. Everything else at the table is the players'.
 */

const CARD_W = 64
const SLOT = { width: CARD_W, height: CARD_W * 1.44, borderRadius: CARD_W * 0.1 }

/**
 * The ring the seats sit on, as a share of the screen. Three quarters of the
 * circle, starting at the bottom left: the bottom edge is where the dealer is,
 * and the two moves belong there rather than among the players.
 */
const RING_X = 38
const RING_Y = 30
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

const TAG = { fontSize: 10, letterSpacing: '0.04em', color: 'var(--ivory-64)' }

export function Dealer({
  state,
  connection,
  error,
  onDeal,
  onReveal,
  onLeave,
}: {
  state: DealerState | null
  connection: Connection
  error: string | null
  onDeal: () => void
  onReveal: () => void
  onLeave: () => void
}) {
  const landscape = useLandscape()

  if (!landscape) {
    return (
      <div className="screen">
        <Felt />
        <LiveEdge on={false} />
        <div style={{ ...CENTRE, fontSize: 17 }}>端末を横向きにしてください</div>
        <div style={{ ...CENTRE, marginTop: 34, fontSize: 12, color: 'var(--ivory-50)' }}>
          この画面は卓のボードです
        </div>
        <Leave onLeave={onLeave} />
      </div>
    )
  }

  if (state === null) {
    return (
      <div className="screen">
        <Felt />
        <LiveEdge on={false} />
        <div style={{ ...CENTRE, fontSize: 13, color: 'var(--ivory-64)' }}>
          {connection === 'lost'
            ? 'つながりを待っています'
            : error !== null
              ? error
              : 'ディーラーとして接続しています…'}
        </div>
        <Leave onLeave={onLeave} />
      </div>
    )
  }

  const pot = state.players.reduce((sum, player) => sum + player.totalBet, 0)
  const next = state.awaitingReveal
    ? { label: '場を開く', press: onReveal }
    : state.canDeal
      ? { label: state.phase === 'showdown' ? '次のハンドを配る' : '配る', press: onDeal }
      : null

  return (
    <div className="screen gesture" onPointerDown={enterFullscreenOnce}>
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
        <span style={{ fontSize: 15, letterSpacing: '0.22em', color: 'var(--brass)' }}>
          {state.roomId}
        </span>
        <span style={{ fontSize: 11, color: 'var(--ivory-50)' }}>{PHASE_LABEL[state.phase]}</span>
        {state.hand > 0 && (
          <span className="num" style={{ fontSize: 11, color: 'var(--ivory-50)' }}>
            ハンド {state.hand}
          </span>
        )}
      </div>
      <div style={{ position: 'absolute', right: 20, top: 14, fontSize: 11, color: 'var(--ivory-50)' }}>
        ブラインド {state.smallBlind} / {state.bigBlind}
      </div>

      {state.players.map((player) => (
        <Seat
          key={player.seat}
          player={player}
          seats={state.seats}
          button={state.button === player.seat}
          won={state.pots.some((dealt) => dealt.winners.includes(player.seat))}
        />
      ))}

      <div style={{ ...CENTRE, width: '100%' }}>
        <div style={{ fontSize: 11, letterSpacing: '0.08em', color: 'var(--ivory-50)' }}>ポット</div>
        <div className="num" style={{ fontSize: 28, fontWeight: 700, color: 'var(--brass)' }}>
          {formatAmount(pot)}
        </div>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 8 }}>
          {Array.from({ length: 5 }, (_, index) => {
            const card = state.community[index]
            return card === undefined ? (
              <div key={index} style={{ ...SLOT, border: '1px dashed rgba(242,237,223,0.16)' }} />
            ) : (
              <CardFace key={index} rank={card.rank} suit={card.suit} width={CARD_W} />
            )
          })}
        </div>
        <div style={{ fontSize: 12, color: 'var(--ivory-64)', marginTop: 10 }}>{statusOf(state)}</div>
        {state.pots.map((dealt, index) => (
          <div
            key={index}
            className="num"
            style={{ fontSize: 11, color: 'var(--ivory-50)', marginTop: 2 }}
          >
            {state.pots.length > 1 ? (index === 0 ? 'メイン' : `サイド ${index}`) : 'ポット'}{' '}
            {formatAmount(dealt.amount)}
            {dealt.winners.length > 0 &&
              ` → ${dealt.winners.map((seat) => `${seat + 1}番`).join('・')}`}
          </div>
        ))}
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
              color: 'var(--ivory-50)',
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

      <Leave onLeave={onLeave} />

      {error !== null && connection !== 'lost' && (
        <div
          style={{
            position: 'absolute',
            right: 20,
            bottom: 16,
            fontSize: 11,
            color: 'var(--ivory-50)',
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
  won,
}: {
  player: DealerSeat
  seats: number
  button: boolean
  won: boolean
}) {
  const word = wordOf(player)
  const angle = RING_START + (player.seat / seats) * RING_SPAN
  const place = {
    left: `calc(50% + ${(Math.cos(angle) * RING_X).toFixed(2)}%)`,
    top: `calc(50% + ${(Math.sin(angle) * RING_Y).toFixed(2)}%)`,
  }
  return (
    <div
      style={{
        position: 'absolute',
        ...place,
        transform: 'translate(-50%,-50%)',
        width: 104,
        textAlign: 'center',
        opacity: player.folded ? 0.42 : 1,
      }}
    >
      <div style={{ fontSize: 10, letterSpacing: '0.08em', color: button ? 'var(--brass)' : 'var(--ivory-50)' }}>
        {player.seat + 1} 番{button ? ' · BTN' : ''}
      </div>
      <div className="num" style={{ fontSize: 15 }}>
        {formatAmount(player.stack)}
      </div>
      {player.bet > 0 && (
        <div className="num" style={{ fontSize: 11, color: 'var(--brass)' }}>
          ベット {formatAmount(player.bet)}
        </div>
      )}
      {player.allIn && <div style={TAG}>オールイン</div>}
      {word !== null && <div style={TAG}>{word}</div>}
      {player.handName !== null && <div style={{ fontSize: 11 }}>{player.handName}</div>}
      {won && <div style={{ ...TAG, color: 'var(--brass)' }}>獲得</div>}
    </div>
  )
}

/**
 * The word a seat needs beyond what its chips say. The chips in front of a seat
 * are a number: they cannot tell a bet from a call, and a check leaves none at
 * all. Folding is the one word that needs no chips either.
 */
function wordOf(player: DealerSeat): string | null {
  if (player.folded) return 'フォールド'
  if (player.result?.action === 'check') return 'チェック'
  if (player.result?.action === 'call') return 'コール'
  return null
}

function statusOf(state: DealerState): string {
  if (state.awaitingReveal) return '場を開いてください'
  if (state.phase === 'showdown') return 'ショーダウン'
  if (state.phase === 'waiting') {
    return state.players.length < MIN_PLAYERS
      ? `着席を待っています（${state.players.length}人）`
      : 'はじめられます'
  }
  return 'ベット中'
}

function Leave({ onLeave }: { onLeave: () => void }) {
  return (
    <button
      type="button"
      onClick={onLeave}
      style={{
        position: 'absolute',
        left: 20,
        bottom: 16,
        fontSize: 12,
        letterSpacing: '0.04em',
        color: 'var(--ivory-50)',
      }}
    >
      ルームを出る
    </button>
  )
}

const CENTRE = {
  position: 'absolute' as const,
  left: '50%' as const,
  top: '50%' as const,
  transform: 'translate(-50%,-50%)',
  textAlign: 'center' as const,
}

/**
 * A board is landscape. The rest of the app is a phone held upright, so this
 * asks for a turn rather than forcing one: rotating the whole document would
 * turn every player's screen too.
 */
function useLandscape(): boolean {
  const [landscape, setLandscape] = useState(() => window.innerWidth >= window.innerHeight)
  useEffect(() => {
    const update = () => setLandscape(window.innerWidth >= window.innerHeight)
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])
  return landscape
}
