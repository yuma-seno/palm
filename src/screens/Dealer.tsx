import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import { boardBox, type BoardBox } from '../dealerBoard'
import { dealerMove } from '../dealerMove'
import { enterFullscreenOnce } from '../fullscreenOnce'
import { formatAmount, type DealerState } from '../game'
import { path } from '../routes'
import { CardFace } from '../ui/Card'
import { LeaveConfirm } from '../ui/LeaveConfirm'
import { Pill } from '../ui/Pill'
import { Qr } from '../ui/Qr'
import type { Connection } from '../room'

/**
 * 10–11 — the room creator's screen (palm-dealer): the board the table is played
 * on, lying landscape while the players hold their own phones. Nothing here is
 * about a player: no seats, no stacks, no bets. What the room has to say to
 * everyone at once is the pot and the cards, and what a newcomer has to be told
 * is the code.
 *
 * Opening a room lands here rather than on a screen of its own, so the wait for
 * the first hand and the hand itself are two states of one screen: the code and
 * the QR while the seats fill, the board once they have.
 *
 * The board is landscape even in an upright hand: it is turned on the spot there
 * (see `boardBox`) rather than the phone being asked to turn. Every position
 * below is a share of that box, so the board lies the same either way.
 */

/** The box the design draws the board in. */
const DW = 844
const DH = 390

const bx = (px: number) => `calc(100% / ${DW} * ${px})`
const by = (px: number) => `calc(100% / ${DH} * ${px})`

const CARD_W = 118
const CARD_GAP = 12
const CARD_Y = 160
/** The five slots centred in the box, wherever the box's edges are. */
const BOARD_X = DW / 2 - (5 * CARD_W + 4 * CARD_GAP) / 2

/** The corner the way out sits in, per state. */
const CORNER: CSSProperties = { left: 'auto', right: 4, bottom: 0 }
const TOP_CORNER: CSSProperties = { left: 'auto', right: 4, top: 0, bottom: 'auto' }

export function Dealer({
  code,
  state,
  connection,
  error,
  onDeal,
  onReveal,
  onLeave,
}: {
  /** The room's code, so the wait has something to show before the first snapshot. */
  code: string
  state: DealerState | null
  connection: Connection
  error: string | null
  onDeal: () => void
  onReveal: () => void
  onLeave: () => void
}) {
  const board = useBoard()
  const waiting = state === null || state.phase === 'waiting'
  const roomId = state?.roomId ?? code
  // The engine's figure, the same one a player is sent: the seats carry bets,
  // and the ante is none of them.
  const pot = state === null ? 0 : state.pot
  const url = `${window.location.origin}${path.room(roomId)}`
  const trouble = connection === 'lost' ? '接続しています' : error
  // The room deals and opens a street on its own timer too, so the board offers
  // the moves it would otherwise take: the hand a showdown decided (the room
  // leaves that one standing) and a street the room is about to open. The words
  // come from `dealerMove`, so the board and the dealer's own phone agree.
  const move =
    state === null
      ? null
      : dealerMove(
          { canDeal: state.canDeal && state.wentToShowdown, canReveal: state.awaitingReveal },
          state.phase,
        )

  return (
    <div className="screen gesture" style={boardStyle(board)} onPointerDown={enterFullscreenOnce}>
      {waiting ? (
        <>
          <div
            style={{
              position: 'absolute',
              left: bx(120),
              top: by(70),
              fontSize: 9.5,
              fontWeight: 600,
              lineHeight: 1,
              letterSpacing: '0.2em',
              color: 'var(--fg-50)',
            }}
          >
            参加コード
          </div>
          <div
            className="num"
            style={{
              position: 'absolute',
              left: bx(118),
              top: by(110),
              fontSize: 64,
              lineHeight: 1,
              letterSpacing: '0.18em',
            }}
          >
            {roomId}
          </div>
          <div
            style={{
              position: 'absolute',
              left: bx(120),
              top: by(196),
              fontSize: 11,
              lineHeight: 1,
              color: 'var(--muted)',
            }}
          >
            QR か、4文字のコードで参加
          </div>
          <div
            style={{
              position: 'absolute',
              left: bx(574),
              top: by(112),
              width: bx(150),
              height: bx(150),
              borderRadius: 18,
              background: 'var(--fg)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Qr text={url} size={122} />
          </div>
          <Pill
            primary
            quiet={state === null || !state.canDeal}
            disabled={state === null || !state.canDeal}
            onPress={onDeal}
            style={{ left: bx(120), right: 'auto', top: by(246), width: bx(200), height: 50 }}
          >
            <span style={{ fontSize: 15, fontWeight: 600 }}>配る</span>
          </Pill>
          <LeaveConfirm closing onLeave={onLeave} style={TOP_CORNER} />
        </>
      ) : (
        <>
          <div
            style={{
              position: 'absolute',
              left: bx(24),
              top: by(36),
              fontSize: 12,
              fontWeight: 600,
              lineHeight: 1,
              letterSpacing: '0.18em',
            }}
          >
            {roomId}
          </div>
          <div
            style={{
              position: 'absolute',
              left: bx(756),
              top: by(24),
              width: 56,
              height: 56,
              borderRadius: 7,
              background: 'var(--fg)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Qr text={url} size={44} />
          </div>

          <div
            style={{
              position: 'absolute',
              left: '50%',
              top: by(64),
              transform: 'translateX(-50%)',
              fontSize: 10,
              fontWeight: 600,
              lineHeight: 1,
              letterSpacing: '0.18em',
              color: 'var(--fg-50)',
            }}
          >
            ポット
          </div>
          <div
            className="num"
            style={{
              position: 'absolute',
              left: '50%',
              top: by(92),
              transform: 'translateX(-50%)',
              fontSize: 58,
              lineHeight: 1,
              color: 'var(--acc)',
            }}
          >
            {formatAmount(pot)}
          </div>

          {Array.from({ length: 5 }, (_, index) => {
            const card = state.community[index]
            const left = bx(BOARD_X + index * (CARD_W + CARD_GAP))
            return card === undefined ? (
              <div
                key={index}
                style={{
                  position: 'absolute',
                  left,
                  top: by(CARD_Y),
                  width: CARD_W,
                  height: CARD_W * 1.44,
                  borderRadius: 8,
                  border: '1px dashed rgba(246,244,238,0.16)',
                }}
              />
            ) : (
              <div key={index} style={{ position: 'absolute', left, top: by(CARD_Y) }}>
                <CardFace rank={card.rank} suit={card.suit} width={CARD_W} />
              </div>
            )
          })}

          {move !== null && (
            <Pill
              primary
              onPress={move.move === 'deal' ? onDeal : onReveal}
              style={{
                left: '50%',
                right: 'auto',
                width: 240,
                marginLeft: -120,
                height: 44,
                borderRadius: 22,
                // Clear of the board: the cards end at 330 in the design's box,
                // and a pill sitting on them hides the river.
                bottom: 6,
              }}
            >
              <span style={{ fontSize: 15, fontWeight: 600 }}>{move.label}</span>
            </Pill>
          )}
          <LeaveConfirm closing onLeave={onLeave} style={CORNER} />
        </>
      )}

      {trouble !== null && (
        <div
          style={{
            position: 'absolute',
            left: bx(24),
            bottom: by(18),
            fontSize: 11,
            lineHeight: 1,
            color: 'var(--fg-50)',
          }}
        >
          {trouble}
        </div>
      )}
    </div>
  )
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
