import { x, y } from '../ui/design'
import { enterFullscreen } from '../fullscreen'
import { LeaveConfirm } from '../ui/LeaveConfirm'
import { LiveEdge } from '../ui/LiveEdge'
import { Felt } from '../ui/Felt'
import { Pill } from '../ui/Pill'
import { dealerMove, type DealerAction } from '../dealerMove'
import { MIN_PLAYERS, type TableState } from '../game'

/**
 * 04 — seated, waiting for the host to deal (spec §4). The dealer's own phone
 * deals from here too: a waiting hand is on this screen, so this is where the
 * deal button belongs for the one seat that may start it.
 */
export function SeatWait({
  seat,
  dealer,
  onDealerMove,
  onLeave,
  warnLostSeat = false,
  armed = false,
}: {
  seat: number
  /** The dealer's moves, non-null only for the seat holding the room's account. */
  dealer: TableState['dealer']
  onDealerMove: (move: DealerAction) => void
  onLeave: () => void
  warnLostSeat?: boolean
  /** Dev gallery only: show the way out already asking. */
  armed?: boolean
}) {
  const move = dealerMove(dealer, 'waiting')
  return (
    // The first tap a seated player makes. It is the one moment a browser will
    // grant fullscreen, and a guest is the one who needs it: no app installed,
    // so an address bar otherwise stays on the screen for the whole game.
    <div className="screen" onPointerDown={enterFullscreen}>
      <Felt />
      <LiveEdge on={move !== null} />

      <div
        style={{
          position: 'absolute',
          left: x(195),
          top: y(374),
          width: 132,
          height: 132,
          marginLeft: -66,
          marginTop: -66,
          borderRadius: '50%',
          background: 'rgba(241,241,239,0.04)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: x(195),
          top: y(374),
          width: 112,
          height: 112,
          marginLeft: -56,
          marginTop: -56,
          borderRadius: '50%',
          border: '1px dashed rgba(241,241,239,0.18)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: x(195),
          top: y(374),
          width: 84,
          height: 84,
          marginLeft: -42,
          marginTop: -42,
          borderRadius: '50%',
          background: 'var(--bg-700)',
          border: '1px solid rgba(241,241,239,0.35)',
        }}
      />
      {/* The brass dot on the ring marks your seat's angle at the table. */}
      <div
        style={{
          position: 'absolute',
          left: x(195),
          top: y(332),
          width: 6,
          height: 6,
          marginLeft: -3,
          marginTop: -3,
          borderRadius: '50%',
          background: 'var(--acc)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(358),
          textAlign: 'center',
          fontSize: 26,
          fontWeight: 500,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {seat + 1}
      </div>

      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(470),
          textAlign: 'center',
          fontSize: 17,
        }}
      >
        {seat + 1} 番目に着席しました
      </div>
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(504),
          textAlign: 'center',
          fontSize: 13,
          color: 'var(--fg-64)',
        }}
      >
        {dealer === null
          ? 'ディーラーがはじめるのを待っています'
          : move !== null
            ? 'あなたが配ります'
            : `${MIN_PLAYERS} 人からはじめられます`}
      </div>

      {move !== null && (
        <Pill onPress={() => onDealerMove(move.move)} style={{ top: y(538) }}>
          {move.label}
        </Pill>
      )}

      <LeaveConfirm onLeave={onLeave} warnLostSeat={warnLostSeat} armed={armed} />
    </div>
  )
}
