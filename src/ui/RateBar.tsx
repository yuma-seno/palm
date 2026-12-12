import type { CSSProperties } from 'react'
import { useUnit } from './Stage'

/**
 * One rate on a line (palm-stats): the bar is the value, and the ideal is a
 * paper tick that runs a little past it. The range is a fact about the scale, so
 * it is drawn on the scale rather than as a grey field under the number.
 *
 * The value sits back at 72% of the paper and the groove under it at 6%, so the
 * digits beside the bar stay the brightest thing on the card. Where the tick
 * crosses the bar the paper would vanish into it, so the card's own colour is
 * laid over the tick's middle — the gap is what makes the two readable at 4px.
 *
 * A rate nobody has a sample for is a null, and draws no bar: 0 out of 0 is not
 * a value of 0.
 */
export function RateBar({
  value,
  band,
  height = 5,
  style,
}: {
  value: number | null
  band?: readonly number[] | null
  height?: number
  style?: CSSProperties
}) {
  const unit = useUnit()
  const filled = value === null ? 0 : Math.max(0, Math.min(1, value))
  // The bar's own measures are design px like the `style` it is placed by: a
  // groove, a mark and the 2 of paper the tick is drawn in, all of the frame.
  const groove = height * unit
  /** How far the mark runs past the bar on either side. */
  const past = 6 * unit
  return (
    <div style={{ position: 'absolute', height: groove, ...style }}>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          borderRadius: groove / 2,
          background: 'var(--fg)',
          opacity: 0.06,
        }}
      />
      {filled > 0 && (
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            height: groove,
            width: `${filled * 100}%`,
            borderRadius: groove / 2,
            background: 'var(--fg)',
            opacity: 0.72,
          }}
        />
      )}
      {band?.map((at) => (
        <div key={at}>
          <div
            style={{
              position: 'absolute',
              left: `calc(${at * 100}% - 1px)`,
              top: -past,
              width: 2 * unit,
              height: groove + past * 2,
              background: 'var(--fg)',
              opacity: 0.85,
            }}
          />
          {at <= filled && (
            <div
              style={{
                position: 'absolute',
                left: `calc(${at * 100}% - 1px)`,
                top: 0,
                width: 2 * unit,
                height: groove,
                background: 'var(--bg-800)',
              }}
            />
          )}
        </div>
      ))}
    </div>
  )
}

/** The value the bar shows, or null when the sample is empty. */
export function rate(ratio: { numerator: number; denominator: number }): number | null {
  return ratio.denominator === 0 ? null : ratio.numerator / ratio.denominator
}
