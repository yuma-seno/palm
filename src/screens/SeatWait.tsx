import { x, y } from '../ui/design'
import { enterFullscreen } from '../fullscreen'
import { LiveEdge } from '../ui/LiveEdge'
import { Felt } from '../ui/Felt'

/** 04 — seated, waiting for the host to deal (spec §4). */
export function SeatWait({ seat, onLeave }: { seat: number; onLeave: () => void }) {
  return (
    // The first tap a seated player makes. It is the one moment a browser will
    // grant fullscreen, and a guest is the one who needs it: no app installed,
    // so an address bar otherwise stays on the screen for the whole game.
    <div className="screen" onPointerDown={enterFullscreen}>
      <Felt />
      <LiveEdge on={false} />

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
          background: 'rgba(224,174,85,0.04)',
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
          border: '1px dashed rgba(224,174,85,0.18)',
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
          background: 'var(--felt-700)',
          border: '1px solid rgba(224,174,85,0.35)',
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
          background: 'var(--brass)',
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
          color: 'var(--ivory-64)',
        }}
      >
        ディーラーがはじめるのを待っています
      </div>

      <button
        type="button"
        onClick={onLeave}
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(780),
          textAlign: 'center',
          fontSize: 13,
          letterSpacing: '0.04em',
          color: 'var(--ivory-50)',
        }}
      >
        ルームを出る
      </button>
    </div>
  )
}
