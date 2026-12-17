import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { path } from '../routes'
import { Qr } from './Qr'
import { RoomCodeSheet } from './RoomCodeSheet'
import { useUnit } from './Stage'
import { usePrefersReducedMotion } from './usePrefersReducedMotion'
import { MOVE_MS, t, u } from './design'

/**
 * The room on the screen that waits for the next seat (designs/249 v4): the
 * plate a camera takes, and the four characters written under it. The two ways
 * in, in the order a person uses them — hold the phone up, or read the code out —
 * with nothing under them saying so again.
 *
 * It is drawn at two sizes. A table waiting on its first seat has the room and
 * shows the bigger plate; once a second seat is taken the ring of seats is what
 * the screen is about, and the plate narrows to leave it that room. Both are the
 * design's own numbers rather than a share of each other, and the change between
 * them is the one thing on this screen that moves.
 *
 * The plate presses into the sheet the chooser's code opens (`RoomCodeSheet`):
 * the QR here is the size a camera at arm's length reads, and the sheet's is the
 * size a camera across a room does.
 */

/**
 * Where the code's line sits under the plate, in design px: the design puts the
 * line's baseline 40 under the plate and the ring of seats 40 under the line, so
 * the band it takes is 80 plus the line itself. A line box carries the baseline
 * about 0.88 of the type's size below its top, and the box is that much shorter
 * than the band above it.
 */
export const CODE_GAP = 40
const BASELINE = 0.88

/**
 * The plate, its radius, the paper a camera needs round the ink, and the size of
 * the code under it. The ink is what a camera reads, so the band is a real
 * margin and not a share the type can swallow.
 */
export const PLATES = {
  /** A table with one seat in it: the plate is what the screen is drawn for. */
  first: { card: 120, radius: 17, band: 11, type: 26 },
  /** A table filling up: the ring of seats is, and the plate gives it the room. */
  filling: { card: 96, radius: 13, band: 9, type: 21 },
} as const

export type InvitePlate = keyof typeof PLATES

export function RoomInvite({
  code,
  open = false,
  plate = 'first',
  unit: drawnUnit,
}: {
  code: string
  /** Dev gallery only: draw the sheet already open. */
  open?: boolean
  plate?: InvitePlate
  /** The unit the room is drawn in, when a screen gives way and `--u` is not the frame's. */
  unit?: number
}) {
  const { t: tr } = useTranslation()
  const still = usePrefersReducedMotion()
  const frameUnit = useUnit()
  const unit = drawnUnit ?? frameUnit
  const [asked, setAsked] = useState(open)
  const url = `${window.location.origin}${path.room(code)}`
  const { card, radius, band, type } = PLATES[plate]
  const move = still ? undefined : `${MOVE_MS}ms var(--ease-out)`
  const above = CODE_GAP - type * BASELINE

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <button
        type="button"
        onClick={() => setAsked(true)}
        aria-label={tr('invite.qrLabel', { code })}
        style={{
          width: u(card),
          height: u(card),
          borderRadius: u(radius),
          background: 'var(--fg)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          transition: still ? undefined : `width ${move}, height ${move}`,
        }}
      >
        <Qr text={url} size={(card - band * 2) * unit} />
      </button>
      <span
        className="num selectable"
        style={{
          marginTop: u(above),
          marginBottom: u(2 * CODE_GAP - above),
          fontSize: t(type),
          fontWeight: 500,
          lineHeight: 1,
          color: 'var(--fg)',
          // The tracking is paid after the last character too, and there it reads
          // as a gap on the right: the negative margin puts the code back on the
          // plate's centre rather than a half letter to its left.
          letterSpacing: '0.22em',
          marginRight: '-0.22em',
          transition: still ? undefined : `font-size ${move}, margin-top ${move}, margin-bottom ${move}`,
        }}
      >
        {code}
      </span>
      {asked && <RoomCodeSheet code={code} onClose={() => setAsked(false)} />}
    </div>
  )
}
