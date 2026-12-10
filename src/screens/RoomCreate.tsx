import { x, y } from '../ui/design'
import { Felt } from '../ui/Felt'
import { InviteLink } from '../ui/InviteLink'
import { LiveEdge } from '../ui/LiveEdge'
import { Pill } from '../ui/Pill'
import { Qr } from '../ui/Qr'
import { path } from '../routes'
import type { Room } from '../api'

/**
 * 02 — the room you just made: the QR to read, the code to say out loud, what
 * the room is playing for (spec §4).
 */
const QR_SIZE = () => Math.min(216, Math.round(window.innerWidth * (216 / 390)))

export function RoomCreate({
  room,
  ready,
  error,
  onStart,
}: {
  room: Room | null
  ready: boolean
  error: string | null
  onStart: () => void
}) {
  // The one link a guest opens: what the QR carries and what the buttons share.
  const url = room === null ? null : `${window.location.origin}${path.room(room.code)}`

  return (
    <div className="screen">
      <Felt />
      <LiveEdge on={false} />

      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(112),
          textAlign: 'center',
          fontSize: 13,
          letterSpacing: '0.04em',
          color: 'var(--ivory-64)',
        }}
      >
        ルームを作成しました
      </div>

      <div
        style={{
          position: 'absolute',
          left: x(69),
          top: y(142),
          width: x(252),
          aspectRatio: '1',
          borderRadius: 22,
          background: 'rgba(0,0,0,0.35)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: x(65),
          top: y(138),
          width: x(260),
          aspectRatio: '1',
          borderRadius: 22,
          background: 'var(--ivory)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {url !== null && <Qr text={url} size={QR_SIZE()} />}
      </div>

      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(448),
          textAlign: 'center',
          fontSize: 15,
        }}
      >
        この QR を読み取ってもらう
      </div>
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(476),
          textAlign: 'center',
          fontSize: 11,
          color: 'var(--ivory-50)',
        }}
      >
        読み取れないときは、コードを伝える
      </div>

      {room && (
        <div
          style={{
            position: 'absolute',
            left: x(150),
            top: y(494),
            width: x(90),
            height: 34,
            borderRadius: 17,
            border: '1px solid rgba(224,174,85,0.3)',
          }}
        >
          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: 5,
              textAlign: 'center',
              fontSize: 15,
              letterSpacing: '0.22em',
              textIndent: '0.22em',
              color: 'var(--brass)',
            }}
          >
            {room.code.split('').join(' ')}
          </div>
        </div>
      )}

      {url !== null && <InviteLink url={url} top={y(544)} />}

      {room && (
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: y(604),
            textAlign: 'center',
            fontSize: 13,
            color: 'var(--ivory-50)',
          }}
        >
          ブラインド {room.smallBlind} / {room.bigBlind} ・ {room.seats} 人まで
        </div>
      )}

      <Pill quiet={!ready} disabled={!ready} onPress={onStart} style={{ top: y(706) }}>
        <span style={{ fontSize: 15 }}>全員そろったら、はじめる</span>
      </Pill>

      {error !== null && (
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: y(786),
            textAlign: 'center',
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
