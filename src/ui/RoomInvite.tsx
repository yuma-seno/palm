import { useState } from 'react'
import { path } from '../routes'
import { Qr } from './Qr'
import { RoomCodeSheet } from './RoomCodeSheet'
import { useUnit } from './Stage'
import { u, y, t } from './design'

/**
 * The room as the table shows it while it waits (designs/144, designs/111).
 *
 * A room with a dealer has a board, and until the first hand the code and the QR
 * on it are what that board is for. A room with no dealer has no board, so its
 * wait is a phone's — and a phone held up across the table has to say the same
 * two things the board says, in the same order: the four characters to read out,
 * and the QR a camera takes. It stands where the chooser puts its title, above
 * the ring, so nothing about the seats moves.
 *
 * The card presses into the same sheet the chooser's code opens (`RoomCodeSheet`):
 * the QR here is the size a camera at arm's length reads, and the sheet's is the
 * size a camera across a room does, with the address and the ways to pass it on
 * under it.
 */

/**
 * The plate the QR is drawn on, in design px. 88 of ink is a module just over 3px
 * for a room's address, and the 12 round it is the four-module margin a camera
 * needs (`RoomCodeSheet` draws its own at the same ratio, bigger).
 *
 * Design px, so the plate and the ink on it are multiplied by the frame's unit
 * like the code beside them: a plate left in glass px grows against its
 * neighbours on a frame smaller than the design, and the band a camera needs
 * becomes the wrong share of it.
 */
const QR_INK = 88
const QR_BAND = 12
const QR_CARD = QR_INK + QR_BAND * 2

export function RoomInvite({ code, open = false }: { code: string; open?: boolean }) {
  const unit = useUnit()
  const [asked, setAsked] = useState(open)
  const url = `${window.location.origin}${path.room(code)}`

  return (
    <div
      style={{
        position: 'absolute',
        left: u(0),
        right: u(0),
        top: y(80),
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
      }}
    >
      <button
        type="button"
        onClick={() => setAsked(true)}
        aria-label={`卓のコード ${code} の QR を出す`}
        style={{ display: 'flex', alignItems: 'center', gap: u(20) }}
      >
        <span style={{ display: 'flex', flexDirection: 'column' }}>
          <span
            style={{
              fontSize: t(9.5),
              fontWeight: 600,
              lineHeight: 1,
              letterSpacing: '0.2em',
              color: 'var(--fg-50)',
            }}
          >
            卓のコード
          </span>
          <span
            className="num"
            style={{
              marginTop: u(10),
              fontSize: t(36),
              lineHeight: 1,
              // The tracking is the gap to the plate: the letter-space is paid
              // after the last character too, and there it reads as one.
              letterSpacing: '0.18em',
            }}
          >
            {code}
          </span>
        </span>
        <span
          style={{
            width: QR_CARD * unit,
            height: QR_CARD * unit,
            borderRadius: u(16),
            background: 'var(--fg)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Qr text={url} size={QR_INK * unit} />
        </span>
      </button>
      <div style={{ marginTop: u(12), fontSize: t(11), lineHeight: 1, color: 'var(--muted)' }}>
        QR か 4 文字のコードで入る
      </div>
      {asked && <RoomCodeSheet code={code} onClose={() => setAsked(false)} />}
    </div>
  )
}
