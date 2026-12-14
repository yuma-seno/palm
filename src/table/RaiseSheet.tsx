import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { motion } from 'motion/react'
import { formatAmount, formatMultiple } from '../game'
import { useFrame, useUnit } from '../ui/Stage'
import { u, y } from '../ui/design'
import { useSheetDismiss } from '../ui/useSheetDismiss'
import {
  TRACKS,
  raiseAmount,
  raisePosition,
  raiseReference,
  stepPosition,
  type RaiseTrack,
} from './raise'

/** The chips a stepper moves, either side of the amount. */
const STEPS = [-5, -1, 1, 5] as const

/** The sheet's height at the design's 844, and the least it is ever given. */
const SHEET = 400

/**
 * The raise, from the bottom (designs/111, palm-table-raise).
 *
 * A sheet rather than a gesture: the amount is set on the track — the one drag
 * the design keeps — or by the four chip steppers beside it, and confirmed by
 * the button. It covers the table while it is up, because the amount is the only
 * thing being decided and the felt behind it is dimmed like a thing put down.
 *
 * The bar at its top is not a control: it is where the sheet is caught and taken
 * away, as on every other sheet, and a press on the felt above it does the same.
 * Neither sets the amount, so nothing here can raise by accident.
 *
 * The track counts what the scene makes it count (issue 235): with nothing to
 * call it is fractions of the pot — a third at the left, half of it where the
 * thumb starts — and with something to call it is multiples of the size being
 * raised, three times it where the thumb starts. Either way the largest label
 * sits at seven tenths and the whole stack at the right end, and the button
 * names the scene the same way the row behind it does.
 */
export function RaiseSheet({
  track,
  onConfirm,
  onClose,
}: {
  track: RaiseTrack
  onConfirm: (amount: number) => void
  onClose: () => void
}) {
  const { t, i18n } = useTranslation()
  const [amount, setAmount] = useState(() => raiseReference(track))
  const bar = useRef<HTMLDivElement>(null)
  const held = useRef(false)
  const frame = useFrame()
  const unit = useUnit()
  const { still, sheet, handle } = useSheetDismiss(onClose)
  const reference = raiseReference(track)
  const allIn = amount >= track.max
  const position = raisePosition(amount, track)
  const scale = TRACKS[track.kind]
  const isBet = track.kind === 'bet'

  // The track runs left to right along the frame, and the frame is turned when
  // the glass is landscape: the thumb's own movement is along the glass's other
  // side there, so the fraction is read from the box the browser reports rather
  // than from `clientX`.
  const slide = (event: React.PointerEvent) => {
    const rect = bar.current?.getBoundingClientRect()
    if (!rect) return
    const along = frame.turned
      ? (event.clientY - rect.top) / rect.height
      : (event.clientX - rect.left) / rect.width
    if (!Number.isFinite(along)) return
    setAmount(raiseAmount(along, track))
  }

  const nudge = (chips: number) => setAmount(raiseAmount(raisePosition(amount + chips, track), track))

  return (
    // The table is put down while the amount is being decided, as it is under
    // the other sheets: a press on it is the same close as the back button. Absolute and
    // not fixed, because the sheet's top is a share of the frame, which is the
    // box this wrapper has to be.
    <div style={{ position: 'absolute', inset: 0, zIndex: 2 }}>
      <button
        type="button"
        onClick={onClose}
        aria-label={t('common.close')}
        style={{ position: 'absolute', inset: 0, background: 'var(--bg-950)', opacity: 0.62 }}
      />
      <motion.div
        {...sheet}
        initial={{ y: still ? 0 : SHEET * unit }}
        animate={{ y: 0 }}
        transition={{ duration: still ? 0 : 0.24, ease: [0.2, 0, 0, 1] }}
        className="gesture"
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          // The design starts the sheet at 444 of 844; the min() keeps it deep
          // enough to hold its rows on a shorter phone rather than crowding them.
          top: `min(${y(444)}, calc(100% - ${u(SHEET)}))`,
          bottom: 0,
          background: 'var(--bg-800)',
          borderRadius: `${u(24)} ${u(24)} 0 0`,
          boxShadow: '0 -1px 0 rgba(246, 244, 238, 0.06)',
        }}
      >
        {/* The handle is drawn where the design drew it, and over it the strip a
            thumb catches it by: the bar is 4px, and a 4px target is not one. The
            bar answers nothing itself, so the whole strip is the same target. */}
        <div {...handle} />
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: u(14),
            width: u(44),
            height: u(4),
            marginLeft: u(-22),
            borderRadius: u(2),
            background: 'var(--bg-700)',
            pointerEvents: 'none',
          }}
        />

        {STEPS.map((chips, index) => (
          <button
            key={chips}
            type="button"
            onClick={() => nudge(chips)}
            aria-label={chips > 0 ? t('raise.more', { chips }) : t('raise.less', { chips: -chips })}
            style={{
              position: 'absolute',
              left: u(index < 2 ? 24 + index * 56 : 314 - (3 - index) * 56),
              top: u(52),
              width: u(52),
              height: u(52),
              borderRadius: '50%',
              border: '1px solid rgba(246, 244, 238, 0.18)',
              fontSize: u(15),
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {chips > 0 ? `+${chips}` : chips}
          </button>
        ))}

        <div
          className="num"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: u(112),
            textAlign: 'center',
            fontSize: u(allIn ? 48 : 60),
            lineHeight: 1.1,
          }}
        >
          {allIn ? t('table.allIn') : formatAmount(amount, i18n.language)}
        </div>

        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: u(190),
            textAlign: 'center',
            fontSize: u(12),
            letterSpacing: '0.04em',
            color: 'var(--muted)',
          }}
        >
          {t('raise.sizing', {
            amount: formatAmount(reference, i18n.language),
            basis: isBet ? t('table.pot') : t('raise.size'),
            multiple: track.basis > 0 ? formatMultiple(amount / track.basis) : '0',
          })}
        </div>

        {/* The track. The finger owns the whole row, not the 1px line: the line is
            the scale, and a scale you have to hit exactly is not a slider. */}
        <div
          ref={bar}
          onPointerDown={(event) => {
            held.current = true
            event.currentTarget.setPointerCapture(event.pointerId)
            slide(event)
          }}
          onPointerMove={(event) => {
            if (held.current) slide(event)
          }}
          onPointerUp={() => {
            held.current = false
          }}
          onPointerCancel={() => {
            held.current = false
          }}
          style={{ position: 'absolute', left: u(24), right: u(24), top: u(226), height: u(44) }}
        >
          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: '50%',
              // A hairline stays one device px at every size: measured in design px
              // it would thin away to nothing on the smallest glass.
              height: 1,
              background: 'rgba(246, 244, 238, 0.18)',
            }}
          />
          {scale.steps.map(({ multiple }) => (
            <div
              key={multiple}
              style={{
                position: 'absolute',
                left: `${stepPosition(track.kind, multiple) * 100}%`,
                top: '50%',
                width: 1,
                height: u(12),
                marginTop: u(-6),
                background: 'rgba(246, 244, 238, 0.18)',
              }}
            />
          ))}
          <div
            style={{
              position: 'absolute',
              left: `${position * 100}%`,
              top: '50%',
              width: u(18),
              height: u(18),
              marginLeft: u(-9),
              marginTop: u(-9),
              borderRadius: '50%',
              background: 'var(--acc)',
            }}
          />
        </div>

        {scale.steps.map(({ multiple, label }) => (
          <span
            key={label}
            style={{
              position: 'absolute',
              left: `calc(${u(24)} + (100% - ${u(48)}) * ${stepPosition(track.kind, multiple)})`,
              top: u(264),
              transform: 'translateX(-50%)',
              fontSize: u(11),
              color: 'var(--muted)',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {label}
          </span>
        ))}
        {/* A raise's left end is the smallest raise, which no multiple spells: it
            is labelled rather than left as the bar's own beginning. */}
        {!isBet && (
          <span
            style={{
              position: 'absolute',
              left: u(24),
              top: u(264),
              transform: 'translateX(-50%)',
              fontSize: u(11),
              color: 'var(--muted)',
            }}
          >
            min
          </span>
        )}
        <span style={{ position: 'absolute', right: u(24), top: u(264), fontSize: u(11), color: 'var(--muted)' }}>
          {t('table.allIn')}
        </span>

        <div
          style={{
            position: 'absolute',
            left: u(24),
            right: u(24),
            // The home indicator is the glass's, not the frame's: it is the one
            // length here that does not scale with the frame.
            bottom: `calc(var(--safe-bottom) + ${u(15)})`,
            display: 'flex',
            gap: u(12),
          }}
        >
          <button
            type="button"
            onClick={() => onConfirm(amount)}
            style={{
              flex: 1,
              height: u(55),
              borderRadius: u(28),
              background: 'var(--fg)',
              color: 'var(--bg-950)',
              fontSize: u(17),
            }}
          >
            {allIn ? t('table.allIn') : isBet ? t('table.bet') : t('table.raise')}
          </button>
          <button
            type="button"
            onClick={onClose}
            style={{
              width: u(78),
              height: u(55),
              borderRadius: u(28),
              border: '1px solid rgba(246, 244, 238, 0.18)',
              fontSize: u(15),
            }}
          >
            {t('common.back')}
          </button>
        </div>
      </motion.div>
    </div>
  )
}
