import { useTranslation } from 'react-i18next'
import { handName } from '../i18n/hand'
import { fitBottom, u } from '../ui/design'
import { usePrefersReducedMotion } from '../ui/usePrefersReducedMotion'
import { ODDS } from './peek'

/** Where the seven rows start inside the card, how far apart they are, in design px. */
const ROWS = { top: u(42), line: u(20) }

/**
 * What the hand is likely to become, read while a thumb is on the cards
 * (designs/111, palm-table-peek).
 *
 * It is a face of its own on the felt rather than text laid on the ground: the
 * odds arrive over the dimmed table, beside the hand they are about, so they sit
 * in the corner as one object (rule 18 — the odds card is at most 152 wide). The rows are
 * "this or better" — a table asks whether it will make a flush, not whether a
 * flush will be exactly what it ends with — so each is the sum of that category
 * and every stronger one. Seven rows, one pair through four of a kind: a straight
 * flush is rare enough to live inside the flush row, and a high card is not a
 * hand anyone is waiting for.
 *
 * The rows rise from one pair to four of a kind, so the numbers fall as the hand
 * gets rarer — the shape reads at a glance without reading a word.
 */
export function OddsPanel({
  odds,
  peeking,
}: {
  odds: { category: number; probability: number }[]
  peeking: boolean
}) {
  const still = usePrefersReducedMotion()
  const { t } = useTranslation()
  return (
    <div
      style={{
        position: 'absolute',
        left: u(ODDS.left),
        // The design's 606, or as high as a frame squarer than the design's has
        // to hold the card, its last row and the air under it (#271).
        top: fitBottom(ODDS.top, ODDS.height),
        width: u(ODDS.width),
        height: u(ODDS.height),
        borderRadius: u(24),
        background: 'var(--bg-800)',
        boxShadow: 'inset 0 0 0 1px rgba(246, 244, 238, 0.06)',
        pointerEvents: 'none',
        opacity: peeking ? 1 : 0,
        transition: still ? undefined : 'opacity 120ms linear',
      }}
    >
      <span className="cap" style={title}>
        {t('odds.title')}
      </span>
      <div style={{ position: 'absolute', left: u(16), right: u(16), top: ROWS.top }}>
        {odds.map((odd) => (
          <div
            key={odd.category}
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: u(6),
              height: ROWS.line,
            }}
          >
            <span className="cap" style={{ ...row, whiteSpace: 'nowrap', color: 'var(--muted)' }}>
              {handName(odd.category, t)}
            </span>
            <span className="cap num" style={{ ...row, flexShrink: 0, fontWeight: 600, color: 'var(--fg)' }}>
              {format(odd.probability)}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

const title = {
  position: 'absolute',
  left: u(16),
  top: u(19),
  fontSize: u(10),
  fontWeight: 600,
  letterSpacing: '0.14em',
  color: 'var(--muted)',
} as const

const row = {
  fontSize: u(11),
  lineHeight: 1,
} as const
/** A whole percentage as a whole number, and anything smaller with one decimal. */
function format(probability: number): string {
  const percent = probability * 100
  return `${percent < 1 ? percent.toFixed(1) : Math.round(percent)}%`
}
