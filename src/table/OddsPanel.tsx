import { categoryName } from '../../game/hand'
import { y } from '../ui/design'
import { usePrefersReducedMotion } from '../ui/usePrefersReducedMotion'

/** Where the seven rows start, how far apart they are and how wide, in design px. */
const TOP = 618
const LINE = 17.5
const WIDTH = 86

/**
 * What the hand is likely to become, read while a thumb is on the cards
 * (designs/111, palm-table-peek).
 *
 * The rows are "this or better" — a table asks whether it will make a flush,
 * not whether a flush will be exactly what it ends with — so each is the sum of
 * that category and every stronger one. Seven rows, one pair through four of a
 * kind: a straight flush is rare enough to live inside the flush row, and a high
 * card is not a hand anyone is waiting for.
 *
 * It sits in the room the hand opens by sliding right, to the left of the cards,
 * and takes no pointer events: the thumb stays the hand's. The rows rise from
 * one pair to four of a kind, so the numbers fall as the hand gets rarer — the
 * shape reads at a glance without reading a word.
 */
export function OddsPanel({
  odds,
  peeking,
}: {
  odds: { category: number; probability: number }[]
  peeking: boolean
}) {
  const still = usePrefersReducedMotion()
  return (
    <div
      style={{
        position: 'absolute',
        left: 24,
        width: WIDTH,
        top: y(TOP),
        pointerEvents: 'none',
        fontSize: 12,
        lineHeight: `${LINE}px`,
        color: 'var(--muted)',
        opacity: peeking ? 1 : 0,
        transition: still ? undefined : 'opacity 120ms linear',
      }}
    >
      {odds.map((odd) => (
        <div key={odd.category} style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
          <span style={{ whiteSpace: 'nowrap' }}>{categoryName(odd.category)}</span>
          <span className="num" style={{ color: 'var(--fg)', flexShrink: 0 }}>
            {format(odd.probability)}
          </span>
        </div>
      ))}
    </div>
  )
}

/** A whole percentage as a whole number, and anything smaller with one decimal. */
function format(probability: number): string {
  const percent = probability * 100
  return `${percent < 1 ? percent.toFixed(1) : Math.round(percent)}%`
}
