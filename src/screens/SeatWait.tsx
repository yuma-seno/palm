import { BustedSheet } from '../table/BustedSheet'
import { SeatMap } from '../table/SeatMap'
import { enterFullscreen } from '../fullscreen'
import { LeaveConfirm } from '../ui/LeaveConfirm'
import { LiveEdge } from '../ui/LiveEdge'
import { Pill } from '../ui/Pill'
import { RoomInvite } from '../ui/RoomInvite'
import { u, x, y } from '../ui/design'
import { dealerMove, type DealerAction } from '../dealerMove'
import { MIN_PLAYERS, type TableState } from '../game'

/**
 * 04 — seated, waiting for the first hand (designs/111, palm-wait). The ring is
 * the chooser's ring, with this device's own seat ringed in 朱 and filled, so the
 * screen that says you are in the room is the same picture as the one that put
 * you there.
 *
 * The room is at the top of it: a room with no dealer has no board showing the
 * code and the QR, so the wait does — above the ring, where it can be held up to
 * the next person to join (`RoomInvite`). The count under the ring is the room's,
 * sent again on every change.
 *
 * The first hand is dealt from here too: a waiting table is on this screen, so
 * this is where the deal button belongs — for the dealer's own seat, and for any
 * seat of a room that has no dealer, which is the room with nobody else to start
 * it. The way out is here twice: the seat's, and the table's — a room with no
 * board has no other screen to disband from (`waitingForPlayers` in
 * game/engine.ts lets a seat ask it).
 *
 * A room falls back to this screen when too few players are left to deal to, and
 * that is where a seat that stepped away is waiting too: the table and the
 * showdown are the screens that offer 復席, and neither is drawn on this phase, so
 * the line under the ring carries it (`onAway`).
 *
 * A seat that was cleaned out is the other one the fallback can strand: the hand
 * that took its chips is what took the room down to one player to deal to, and a
 * seat with nothing on it is dealt nothing until it answers — so the wait asks the
 * same question the table and the showdown ask (`BustedSheet`). Without it the
 * room would wait for a player who is not being asked anything.
 */
export function SeatWait({
  state,
  onMove,
  onDealerMove,
  onLeave,
  onClose,
  onAway,
  onRevive,
  warnLostSeat = false,
  armed = false,
  sheet = false,
}: {
  state: TableState
  /** Ask for another seat: here every empty seat on the ring is one press away. */
  onMove: (seat: number) => void
  onDealerMove: (move: DealerAction) => void
  onLeave: () => void
  /** Disband the room: what the dealer's board does instead of leaving a seat. */
  onClose: () => void
  /**
   * Step away from the seat, or come back to it. A seat that stepped away waits
   * the hands out on this screen when the room is short of players, and the table
   * and the showdown — the two screens that carry 復席 — are not drawn here.
   */
  onAway: (away: boolean) => void
  /** Buy back in after being cleaned out: the two answers `BustedSheet` offers. */
  onRevive: () => void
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
          fontSize: u(13),
          color: 'var(--muted)',
        }}
      >
        <span>
          {state.smallBlind}/{state.bigBlind}
          {state.ante > 0 ? ` ・ アンティ ${state.ante}` : ''}
        </span>
        <span style={{ fontVariantNumeric: 'tabular-nums' }}>
          {seated === null ? '' : `${seated + 1}番`}
        </span>
      </div>

      <RoomInvite code={state.roomId} open={sheet} />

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
          left: u(0),
          right: u(0),
          top: y(556),
          textAlign: 'center',
          fontSize: u(17),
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
          left: u(0),
          right: u(0),
          top: y(590),
          textAlign: 'center',
          fontSize: u(13),
          color: 'var(--fg-64)',
        }}
      >
        {state.away ? (
          // Away, and this is the only screen the room draws it: the way back is
          // here or it is nowhere, and without it the seat could not be dealt to
          // again — the room has no other press that brings it back.
          <button
            type="button"
            onClick={() => onAway(false)}
            style={{
              padding: `${u(6)} ${u(24)}`,
              fontSize: u(13),
              lineHeight: 1,
              letterSpacing: '0.08em',
              color: 'var(--fg)',
            }}
          >
            復席
          </button>
        ) : state.waitingForBigBlind ? (
          // The seat is back and the ring includes it, but nothing is dealt
          // until the big blind reaches it.
          'BBが回ると配られます'
        ) : move !== null ? (
          'あなたが配ります'
        ) : state.hasDealer && state.dealer === null ? (
          'ディーラーがはじめるのを待っています'
        ) : (
          `${MIN_PLAYERS} 人からはじめられます`
        )}
      </div>
      <div
        style={{
          position: 'absolute',
          left: u(0),
          right: u(0),
          top: y(624),
          textAlign: 'center',
          fontSize: u(12),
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

      {/* Two ways out of a waiting room, both quiet: the seat, and the table. A
          room with a dealer has the board's 解散 for the second; a room with no
          board has only this screen, so the same question is here for both — the
          room lets a seat ask it while it is waiting for people, and refuses it
          once a hand is running. */}
      <LeaveConfirm
        onLeave={onLeave}
        warnLostSeat={warnLostSeat}
        armed={armed}
        label="退出する"
        style={{ left: x(24), right: 'auto' }}
      />
      <LeaveConfirm closing onLeave={onClose} style={{ left: 'auto', right: x(24) }} />

      {/* Last, so it covers both ways out: a cleaned-out seat's two answers are the
          sheet's own, and the quiet 退出する under a リバイする would be the same
          answer said twice. The room's code and QR stay above it — the room is
          waiting for people, and this seat is one of the people it waits for. */}
      {state.busted && <BustedSheet onRevive={onRevive} onLeave={onLeave} />}
    </div>
  )
}
