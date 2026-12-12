import { useRef, useState } from 'react'
import { motion } from 'motion/react'
import { formatAmount, formatMultiple } from '../game'
import { y } from '../ui/design'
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
  const [amount, setAmount] = useState(() => raiseReference(track))
  const bar = useRef<HTMLDivElement>(null)
  const held = useRef(false)
  const { still, sheet, handle } = useSheetDismiss(onClose)
  const reference = raiseReference(track)
  const allIn = amount >= track.max
  const position = raisePosition(amount, track)
  const scale = TRACKS[track.kind]
  const isBet = track.kind === 'bet'

  const slide = (event: React.PointerEvent) => {
    const rect = bar.current?.getBoundingClientRect()
    if (!rect || rect.width === 0) return
    setAmount(raiseAmount((event.clientX - rect.left) / rect.width, track))
  }

  const nudge = (chips: number) => setAmount(raiseAmount(raisePosition(amount + chips, track), track))

  return (
    // The table is put down while the amount is being decided, as it is under
    // the other sheets: a press on it is the same close as 戻る. Absolute and
    // not fixed, because the sheet's top is a share of the screen — the box
    // `.screen` takes the notch off — and this wrapper has to be that box.
    <div style={{ position: 'absolute', inset: 0, zIndex: 2 }}>
      <button
        type="button"
        onClick={onClose}
        aria-label="閉じる"
        style={{ position: 'absolute', inset: 0, background: 'var(--bg-950)', opacity: 0.62 }}
      />
      <motion.div
        {...sheet}
        initial={{ y: still ? 0 : SHEET }}
        animate={{ y: 0 }}
        transition={{ duration: still ? 0 : 0.24, ease: [0.2, 0, 0, 1] }}
        className="gesture"
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          // The design starts the sheet at 444 of 844; the min() keeps it deep
          // enough to hold its rows on a shorter phone rather than crowding them.
          top: `min(${y(444)}, calc(100% - ${SHEET}px))`,
          bottom: 0,
          background: 'var(--bg-800)',
          borderRadius: '24px 24px 0 0',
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
            top: 14,
            width: 44,
            height: 4,
            marginLeft: -22,
            borderRadius: 2,
            background: 'var(--bg-700)',
            pointerEvents: 'none',
          }}
        />

        {STEPS.map((chips, index) => (
          <button
            key={chips}
            type="button"
            onClick={() => nudge(chips)}
            aria-label={chips > 0 ? `${chips} 増やす` : `${-chips} 減らす`}
            style={{
              position: 'absolute',
              left: index < 2 ? 24 + index * 56 : 314 - (3 - index) * 56,
              top: 52,
              width: 52,
              height: 52,
              borderRadius: '50%',
              border: '1px solid rgba(246, 244, 238, 0.18)',
              fontSize: 15,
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
            top: 112,
            textAlign: 'center',
            fontSize: allIn ? 48 : 60,
            lineHeight: 1.1,
          }}
        >
          {allIn ? 'オールイン' : formatAmount(amount)}
        </div>

        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 190,
            textAlign: 'center',
            fontSize: 12,
            letterSpacing: '0.04em',
            color: 'var(--muted)',
          }}
        >
          {`基準 ${formatAmount(reference)}・${isBet ? 'ポット' : 'サイズ'}比 ${
            track.basis > 0 ? formatMultiple(amount / track.basis) : '0'
          }`}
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
          style={{ position: 'absolute', left: 24, right: 24, top: 226, height: 44 }}
        >
          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: '50%',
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
                height: 12,
                marginTop: -6,
                background: 'rgba(246, 244, 238, 0.18)',
              }}
            />
          ))}
          <div
            style={{
              position: 'absolute',
              left: `${position * 100}%`,
              top: '50%',
              width: 18,
              height: 18,
              marginLeft: -9,
              marginTop: -9,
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
              left: `calc(24px + (100% - 48px) * ${stepPosition(track.kind, multiple)})`,
              top: 264,
              transform: 'translateX(-50%)',
              fontSize: 11,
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
              left: 24,
              top: 264,
              transform: 'translateX(-50%)',
              fontSize: 11,
              color: 'var(--muted)',
            }}
          >
            min
          </span>
        )}
        <span style={{ position: 'absolute', right: 24, top: 264, fontSize: 11, color: 'var(--muted)' }}>
          オールイン
        </span>

        <div
          style={{
            position: 'absolute',
            left: 24,
            right: 24,
            bottom: `calc(var(--safe-bottom) + 15px)`,
            display: 'flex',
            gap: 12,
          }}
        >
          <button
            type="button"
            onClick={() => onConfirm(amount)}
            style={{
              flex: 1,
              height: 55,
              borderRadius: 28,
              background: 'var(--fg)',
              color: 'var(--bg-950)',
              fontSize: 17,
            }}
          >
            {allIn ? 'オールイン' : isBet ? 'ベット' : 'レイズ'}
          </button>
          <button
            type="button"
            onClick={onClose}
            style={{
              width: 78,
              height: 55,
              borderRadius: 28,
              border: '1px solid rgba(246, 244, 238, 0.18)',
              fontSize: 15,
            }}
          >
            戻る
          </button>
        </div>
      </motion.div>
    </div>
  )
}
