import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { RoomCodeSheet } from './RoomCodeSheet'
import { u } from './design'

/**
 * The room's four characters on the seat chooser (designs/144 §2,
 * `SeatSelect.tsx`): the one screen before a hand that shows them as type rather
 * than as the invite card the wait draws (`RoomInvite`).
 *
 * It looks exactly as it did: 13px, `--muted`, `0.06em`, and no mark. What it
 * does is the sheet's — a late friend is let in from here. So the press has no
 * sign at all, and the only thing added is the target it can be hit in: 48×44,
 * grown past the type by an empty child.
 *
 * The child is absolute rather than the button's own height, because the row it
 * sits in is a baseline-aligned flex row: a button that brought a height of its
 * own would move every word on the row off the line it was drawn on.
 */
export function RoomCode({
  code,
  open = false,
}: {
  code: string
  /** Dev gallery only: draw the sheet already open. */
  open?: boolean
}) {
  const { t } = useTranslation()
  const [asked, setAsked] = useState(open)

  return (
    <>
      <button
        type="button"
        onClick={() => setAsked(true)}
        aria-label={t('invite.qrLabel', { code })}
        style={{ position: 'relative', letterSpacing: '0.06em' }}
      >
        {code}
        <span aria-hidden="true" style={{ position: 'absolute', inset: `${u(-13)} ${u(-8)}` }} />
      </button>
      {asked && <RoomCodeSheet code={code} onClose={() => setAsked(false)} />}
    </>
  )
}
