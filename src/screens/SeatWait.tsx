import { SeatMap } from '../table/SeatMap'
import { enterFullscreen } from '../fullscreen'
import { LeaveConfirm } from '../ui/LeaveConfirm'
import { LiveEdge } from '../ui/LiveEdge'
import { Pill } from '../ui/Pill'
import { RoomCode } from '../ui/RoomCode'
import { x, y } from '../ui/design'
import { dealerMove, type DealerAction } from '../dealerMove'
import { MIN_PLAYERS, type TableState } from '../game'

/**
 * 04 — seated, waiting for the first hand (designs/111, palm-wait). The ring is
 * the chooser's ring, with this device's own seat ringed in 朱 and filled, so the
 * screen that says you are in the room is the same picture as the one that put
 * you there.
 *
 * The first hand is dealt from here too: a waiting table is on this screen, so
 * this is where the deal button belongs — for the dealer's own seat, and for any
 * seat of a room that has no dealer, which is the room with nobody else to start
 * it.
 */
export function SeatWait({
  state,
  onMove,
  onDealerMove,
  onLeave,
  warnLostSeat = false,
  armed = false,
  sheet = false,
}: {
  state: TableState
  /** Ask for another seat: here every empty seat on the ring is one press away. */
  onMove: (seat: number) => void
  onDealerMove: (move: DealerAction) => void
  onLeave: () => void
  warnLostSeat?: boolean
  /** Dev gallery only: show the way out already asking. */
  armed?: boolean
  /** Dev gallery only: show the room-code sheet already open (designs/144). */
  sheet?: boolean
}) {
  const move = dealerMove(state.dealer, 'waiting')
  const seated = state.seat
  const count = state.taken.filter(Boolean).length
  return (
    // The first tap a seated player makes. It is the one moment a browser will
    // grant fullscreen, and a guest is the one who needs it: no app installed,
    // so an address bar otherwise stays on the screen for the whole game.
    <div className="screen" onPointerDown={enterFullscreen}>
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
        <RoomCode code={state.roomId} open={sheet} />
        <span>
          {state.smallBlind}/{state.bigBlind}
          {state.ante > 0 ? ` ・ アンティ ${state.ante}` : ''}
        </span>
        <span style={{ fontVariantNumeric: 'tabular-nums' }}>
          {seated === null ? '' : `${seated + 1}番`}
        </span>
      </div>

      <SeatMap
        seats={state.seats}
        taken={state.taken}
        mine={seated}
        chosen={state.moveTo}
        onChoose={seated === null ? undefined : onMove}
      />

      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(556),
          textAlign: 'center',
          fontSize: 17,
        }}
      >
        {seated === null ? '' : `${seated + 1}番に着席しました`}
      </div>
      {/* The line names this seat's own condition rather than a person who may not
          be there (designs/142 §4). A room with no dealer has nobody to wait for:
          its first hand is the table's to start, so the seat holding the deal is
          told so, and every other seat is told how many make it dealable — two
          seats with someone in them who has not stepped away, `canDeal` in
          game/engine.ts, and not every one of the ten. */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(590),
          textAlign: 'center',
          fontSize: 13,
          color: 'var(--fg-64)',
        }}
      >
        {state.waitingForBigBlind
          ? // The seat is back and the ring includes it, but nothing is dealt
            // until the big blind reaches it.
            'BBが回ると配られます'
          : move !== null
            ? 'あなたが配ります'
            : state.hasDealer && state.dealer === null
              ? 'ディーラーがはじめるのを待っています'
              : `${MIN_PLAYERS} 人からはじめられます`}
      </div>
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(624),
          textAlign: 'center',
          fontSize: 12,
          color: 'var(--muted)',
        }}
      >
        {count}人が着席
      </div>

      {move !== null && (
        <Pill primary onPress={() => onDealerMove(move.move)} style={{ top: y(660) }}>
          {move.label}
        </Pill>
      )}

      <LeaveConfirm onLeave={onLeave} warnLostSeat={warnLostSeat} armed={armed} label="退出する" />
    </div>
  )
}
