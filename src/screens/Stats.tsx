import type { CSSProperties } from 'react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { motion } from 'motion/react'
import type { PlayerStats, Ratio } from '../../game/stats'
import { useUnit } from '../ui/Stage'
import { x, y, u, t } from '../ui/design'
import { RateBar, rate } from '../ui/RateBar'
import { useSheetDismiss } from '../ui/useSheetDismiss'

/**
 * 12 — the statistics screen (palm-stats). The three numbers checked first are
 * rings, because an arc against two ticks is read before the digits beside it;
 * the six that follow are lines, because they are read one against another; and
 * the three folds are bars side by side, because they are one measure on three
 * streets and the shape is the point.
 *
 * Each group is one card (rule 19): a face laid on the black with 20 of padding
 * inside, so nine numbers are read as three things. The values stay paper and
 * only the arcs and the bars sit back at 72%, which leaves the digits the
 * brightest mark on the card. The band a good rate sits in is the paper at 85%
 * and lives on the bars alone — a ring has no scale to read a tick against.
 *
 * Nothing here is red. The accent means a bet, a turn, or the dealer button (rule 4),
 * and none of these numbers is any of those.
 *
 * Every name carries an i: the definition and the band a good one sits in, from
 * the wording this screen already had, on the sheet the app already uses.
 */

/**
 * What each rate is called, what it counts, and the band a good one sits in — as
 * dictionary keys, so the sheet the i opens carries the same name the row does.
 */
const METRICS = {
  vpip: { name: 'stats.vpip', definition: 'stats.def.vpip', ideal: 'stats.ideal.vpip' },
  pfr: { name: 'stats.pfr', definition: 'stats.def.pfr', ideal: 'stats.ideal.pfr' },
  won: { name: 'stats.won', definition: 'stats.def.won', ideal: 'stats.ideal.won' },
  ats: { name: 'stats.ats', definition: 'stats.def.ats', ideal: 'stats.ideal.ats' },
  threeBet: {
    name: 'stats.threeBet',
    definition: 'stats.def.threeBet',
    ideal: 'stats.ideal.threeBet',
  },
  wtsd: { name: 'stats.wtsd', definition: 'stats.def.wtsd', ideal: 'stats.ideal.wtsd' },
  wsd: { name: 'stats.wsd', definition: 'stats.def.wsd', ideal: 'stats.ideal.wsd' },
  wwsf: { name: 'stats.wwsf', definition: 'stats.def.wwsf', ideal: 'stats.ideal.wwsf' },
  folds: { name: 'stats.folds', definition: 'stats.def.folds', ideal: 'stats.ideal.folds' },
  aggression: {
    name: 'stats.aggression',
    definition: 'stats.def.aggression',
    ideal: 'stats.ideal.aggression',
  },
} as const

export type Metric = keyof typeof METRICS

/** The bands the bars mark: the range a good rate sits in. */
const BAND = {
  vpip: [0.2, 0.3],
  pfr: [0.16, 0.24],
  ats: [0.35, 0.5],
  threeBet: [0.05, 0.08],
  wtsd: [0.25, 0.3],
  wsd: [0.5, 0.6],
  wwsf: [0.3, 0.35],
  aggression: [0.5, 0.6],
} as const

function percent(ratio: Ratio): string {
  if (ratio.denominator === 0) return '—'
  return `${Math.round((ratio.numerator / ratio.denominator) * 100)}%`
}

/** The three at the top, in the order they are read. */
const RINGED = [
  { name: 'stats.vpip', key: 'vpip' },
  { name: 'stats.pfr', key: 'pfr' },
  { name: 'stats.won', key: 'won' },
] as const

const ROWED = [
  { name: 'stats.ats', key: 'ats' },
  { name: 'stats.threeBet', key: 'threeBet' },
  { name: 'stats.wtsd', key: 'wtsd' },
  { name: 'stats.wsd', key: 'wsd' },
  { name: 'stats.wwsf', key: 'wwsf' },
  { name: 'stats.aggression', key: 'aggression' },
] as const

const STREETS = [
  { name: 'stats.flop', key: 'flop' },
  { name: 'stats.turn', key: 'turn' },
  { name: 'stats.river', key: 'river' },
] as const

/** A face on the black, the ground of one group. */
const FACE: CSSProperties = { background: 'var(--bg-800)' }

/**
 * Where the three cards sit on the 844 the design was drawn at, and the heights
 * it draws them at. The row of rings starts 96 under the top, every pair of
 * cards keeps the same 16, and 96 + 144 + 16 + 344 + 16 + 156 leaves the
 * design's own 72 under the fold card — which is the whole screen, neither more
 * nor less. The heights stay px: only where a card sits depends on the screen.
 */
const CARD_TOP = 96
const CARD_GAP = 16
const FOOT = 72
const ROWS_H = 344
const FOLDS_H = 156

/**
 * The line under the title: the 44-high box the word is drawn in ends at 84, and
 * the column is clipped here so that a card travelling up on a short screen does
 * not pass through the word, which has no ground of its own to pass behind.
 */
const HEADER_BOTTOM = 84

const INFO: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: u(44),
  height: u(44),
  marginLeft: u(-5),
  marginRight: u(-13),
}

/** The i beside a name; pressing it opens the definition. */
function InfoButton({ onPress, label }: { onPress: () => void; label: string }) {
  // A drawing is a length like a box: it takes the frame's share, while the
  // viewBox inside it is left in the mark's own units.
  const { t: tr } = useTranslation()
  const unit = useUnit()
  return (
    <button type="button" onClick={onPress} aria-label={tr('stats.about', { name: label })} style={INFO}>
      <svg width={14 * unit} height={14 * unit} viewBox="0 0 14 14" aria-hidden="true">
        <circle cx={7} cy={7} r={6.5} fill="none" stroke="var(--fg)" strokeOpacity={0.34} />
        <text x={7} y={10.2} fontSize={9.5} fontWeight={600} fill="var(--muted)" textAnchor="middle">
          i
        </text>
      </svg>
    </button>
  )
}

/** The square a ring is drawn in, and the arc inside it. */
const RING = 72
const RING_R = 30
const RING_W = 5.5

/**
 * One ring: the groove, and the arc the value draws. No band marks: a ring has
 * no ends to read a tick between, so the range a good rate sits in is shown on
 * the bars, where the scale is a line.
 */
function Ring({ value }: { value: number | null }) {
  const c = RING / 2
  const share = value ?? 0
  const arc =
    share <= 0.01
      ? null
      : (() => {
          const a = -Math.PI / 2 + share * 2 * Math.PI
          return [c + RING_R * Math.cos(a), c + RING_R * Math.sin(a)]
        })()
  const unit = useUnit()
  return (
    <svg width={RING * unit} height={RING * unit} viewBox={`0 0 ${RING} ${RING}`} aria-hidden="true">
      <circle
        cx={c}
        cy={c}
        r={RING_R}
        fill="none"
        stroke="var(--fg)"
        strokeOpacity={0.06}
        strokeWidth={RING_W}
      />
      {arc !== null && (
        <path
          d={`M${c} ${c - RING_R} A${RING_R} ${RING_R} 0 ${share > 0.5 ? 1 : 0} 1 ${arc[0]} ${arc[1]}`}
          fill="none"
          stroke="var(--fg)"
          strokeOpacity={0.72}
          strokeWidth={RING_W}
          strokeLinecap="butt"
        />
      )}
    </svg>
  )
}

export function Stats({
  stats,
  failed,
  onBack,
  onRetry,
  defaultOpen,
}: {
  stats: PlayerStats | null
  failed: boolean
  onBack: () => void
  onRetry: () => void
  /** Dev gallery only: the sheet already open, without a tap. */
  defaultOpen?: Metric
}) {
  const { t: tr } = useTranslation()
  const unit = useUnit()
  const [open, setOpen] = useState<Metric | null>(defaultOpen ?? null)

  if (stats === null || stats.hands === 0) {
    return (
      <div className="screen">
        <Title onBack={onBack} />
        <div
          style={{
            position: 'absolute',
            left: u(32),
            right: u(32),
            top: y(340),
            textAlign: 'center',
            fontSize: t(13),
            lineHeight: 1.9,
            color: 'var(--fg-64)',
          }}
        >
          {failed
            ? tr('stats.failed')
            : stats === null
              ? tr('stats.counting')
              : tr('stats.empty')}
          {failed && (
            <button
              type="button"
              onClick={onRetry}
              style={{
                minWidth: u(44),
                minHeight: u(44),
                marginTop: u(6),
                padding: `0 ${u(20)}`,
                fontSize: t(13),
                letterSpacing: '0.03em',
                color: 'var(--fg-64)',
              }}
            >
              {tr('stats.retry')}
            </button>
          )}
          {!failed && stats !== null && (
            <div style={{ paddingTop: u(10), fontSize: t(11), color: 'var(--fg-50)' }}>
              {tr('stats.note')}
            </div>
          )}
        </div>
      </div>
    )
  }

  const sheet = open === null ? null : METRICS[open]

  return (
    <div className="screen">
      {/* Before the column, not after: this is the way back, so it comes first in
          the tab order and the reading order. The column is clipped above 84 by
          its clip-path, so drawing it later would put nothing over the word. */}
      <Title onBack={onBack} hands={stats.hands} />

      {/* The three cards laid in flow in one column, the shape both home screens
          took (src/ui/HomeColumn.tsx). Each card used to keep an absolute y — a
          share of a screen 844 tall — while its height stayed px, so on anything
          shorter the cards moved up and the fold card landed on the six rows:
          below about 806 the two overlapped, and at 667 the last row was under
          it. In flow a card follows the card above it, so the screen's height
          decides only whether the column scrolls — and at 844 the cards land on
          the design's own y, 96, 256 and 616, with nothing to scroll. */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          gap: u(CARD_GAP),
          overflowY: 'auto',
          clipPath: `inset(${u(HEADER_BOTTOM)} 0 0 0)`,
          paddingTop: u(CARD_TOP),
          // The design's 72 under the fold card is also what keeps the last card
          // clear of the home indicator once the column scrolls.
          paddingBottom: u(FOOT),
          // Both cards are inset 24 by the design, and the rings' row with them.
          paddingLeft: x(24),
          paddingRight: x(24),
        }}
      >
        {/* Three cards, one number each: the ring sits 56 below the card's top,
            and the name and the count under it are read as the caption. */}
        <div style={{ display: 'flex', justifyContent: 'space-between', flexShrink: 0 }}>
          {RINGED.map((ring) => {
            const ratio = stats[ring.key]
            return (
              <div
                key={ring.key}
                style={{
                  position: 'relative',
                  width: u(106),
                  height: u(144),
                  borderRadius: u(22),
                  ...FACE,
                }}
              >
                <div style={{ position: 'absolute', left: u(17), top: u(20), width: RING * unit, height: RING * unit }}>
                  <Ring value={rate(ratio)} />
                  <div
                    className="num"
                    style={{
                      position: 'absolute',
                      inset: 0,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: t(18),
                      fontWeight: 600,
                      pointerEvents: 'none',
                    }}
                  >
                    {percent(ratio)}
                  </div>
                </div>
                <div
                  style={{
                    position: 'absolute',
                    left: u(14),
                    top: u(95),
                    height: u(20),
                    display: 'flex',
                    alignItems: 'center',
                    whiteSpace: 'nowrap',
                    fontSize: t(12),
                    lineHeight: 1,
                    fontWeight: 500,
                  }}
                >
                  {tr(ring.name)}
                  <InfoButton onPress={() => setOpen(ring.key)} label={tr(ring.name)} />
                </div>
                <div
                  style={{
                    position: 'absolute',
                    left: u(14),
                    top: u(121),
                    whiteSpace: 'nowrap',
                    fontSize: t(10),
                    lineHeight: 1,
                    color: 'var(--fg-50)',
                  }}
                >
                  {ring.key === 'won'
                    ? tr('stats.wins', { wins: ratio.numerator })
                    : `${ratio.numerator} / ${ratio.denominator}`}
                </div>
              </div>
            )
          })}
        </div>

        {/* The six lines, one card, a row every 56: the name and the number on
            the row above the bar they belong to. */}
        <div
          style={{
            position: 'relative',
            height: u(ROWS_H),
            borderRadius: u(24),
            flexShrink: 0,
            ...FACE,
          }}
        >
          {ROWED.map((row, index) => {
            const ratio = stats[row.key]
            return (
              <div key={row.key} style={{ position: 'absolute', left: u(20), right: u(20), top: u(2 + index * 56) }}>
                <div
                  style={{
                    height: u(44),
                    display: 'flex',
                    alignItems: 'center',
                    fontSize: t(13),
                    lineHeight: 1,
                    fontWeight: 500,
                  }}
                >
                  {tr(row.name)}
                  <InfoButton onPress={() => setOpen(row.key)} label={tr(row.name)} />
                  <span className="num" style={{ marginLeft: 'auto', fontSize: t(15), fontWeight: 600 }}>
                    {percent(ratio)}
                  </span>
                </div>
                <RateBar value={rate(ratio)} band={BAND[row.key]} height={4} style={{ left: 0, right: 0, top: u(38) }} />
              </div>
            )
          })}
        </div>

        {/* The three folds, on their own card: one scale for the three streets, so
            the bars share a floor and the numbers above them say where each fell. */}
        <div
          style={{
            position: 'relative',
            height: u(FOLDS_H),
            borderRadius: u(24),
            flexShrink: 0,
            ...FACE,
          }}
        >
          <div
            style={{
              position: 'absolute',
              left: u(20),
              top: u(5),
              height: u(44),
              display: 'flex',
              alignItems: 'center',
              fontSize: t(13),
              lineHeight: 1,
              fontWeight: 500,
              color: 'var(--muted)',
            }}
          >
            {tr('stats.folds')}
            <InfoButton onPress={() => setOpen('folds')} label={tr('stats.folds')} />
          </div>
          <div
            style={{
              position: 'absolute',
              left: u(36),
              right: u(36),
              top: 0,
              bottom: u(17),
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'space-between',
            }}
          >
            {STREETS.map((street) => {
              const ratio = stats.folds[street.key]
              // The column is the scale, so a rate past 15% fills it and stops
              // rather than climbing into the row above. The number beside it
              // still says which side of the scale it fell on.
              const height = Math.min(1, (rate(ratio) ?? 0) / 0.14) * 46
              return (
                <div
                  key={street.key}
                  style={{ width: u(64), display: 'flex', flexDirection: 'column', alignItems: 'center' }}
                >
                  <div style={{ fontSize: t(12), lineHeight: 1, fontWeight: 600, marginBottom: u(8) }}>
                    {percent(ratio)}
                  </div>
                  <div style={{ width: u(64), height: u(height), borderRadius: u(4), background: 'var(--fg)', opacity: 0.72 }} />
                  <div style={{ fontSize: t(11), lineHeight: 1, fontWeight: 500, color: 'var(--fg-50)', marginTop: u(14) }}>
                    {tr(street.name)}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {sheet !== null && open !== null && (
        <InfoSheet
          name={tr(sheet.name)}
          value={valueOf(stats, open)}
          definition={tr(sheet.definition)}
          ideal={tr(sheet.ideal)}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  )
}

/** The title, which is also the way back: the design has no room for a button. */
function Title({ onBack, hands }: { onBack: () => void; hands?: number }) {
  const { t: tr, i18n } = useTranslation()
  return (
    <>
      <button
        type="button"
        onClick={onBack}
        style={{
          position: 'absolute',
          left: 0,
          top: y(40),
          minHeight: u(44),
          padding: `0 ${u(24)}`,
          display: 'flex',
          alignItems: 'center',
          fontSize: t(30),
          fontWeight: 500,
          letterSpacing: '-0.01em',
        }}
      >
        {tr('stats.title')}
      </button>
      {hands !== undefined && (
        <div
          className="num"
          style={{
            position: 'absolute',
            right: u(24),
            top: y(59),
            fontSize: t(13),
            fontWeight: 500,
            color: 'var(--fg-50)',
          }}
        >
          {tr('stats.hands', { total: hands.toLocaleString(i18n.language) })}
        </div>
      )}
    </>
  )
}

/** The number the i was pressed beside, as the sheet's right-hand side. */
function valueOf(stats: PlayerStats, metric: Metric): string {
  const ring = RINGED.find((r) => r.key === metric)
  if (ring !== undefined) return percent(stats[ring.key])
  const row = ROWED.find((r) => r.key === metric)
  if (row !== undefined) return percent(stats[row.key])
  return ''
}

/**
 * What the i opens: the name, the value, what it counts, and the band.
 *
 * The sheet is as tall as what it holds. The body is laid out first and the
 * button follows it — 36 under the body, 48 above the bottom of the screen — so
 * a definition that wraps to three lines carries the sheet up instead of
 * running under the button.
 */
function InfoSheet({
  name,
  value,
  definition,
  ideal,
  onClose,
}: {
  name: string
  value: string
  definition: string
  ideal: string
  onClose: () => void
}) {
  const { t: tr } = useTranslation()
  const { sheet, handle } = useSheetDismiss(onClose)

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={name}
      style={{ position: 'absolute', inset: 0, zIndex: 1 }}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label={tr('common.close')}
        style={{
          position: 'absolute',
          inset: 0,
          background: '#000000',
          opacity: 0.58,
        }}
      />
      <motion.div
        {...sheet}
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          display: 'flex',
          flexDirection: 'column',
          padding: `${u(16)} ${u(24)} ${u(48)}`,
          borderTopLeftRadius: 28,
          borderTopRightRadius: 28,
          ...FACE,
        }}
      >
        {/* The handle, and over it the strip the thumb catches it by: the bar is
            4px, and a 4px target is not one. The bar answers nothing itself, so
            the whole strip is the same target. */}
        <div {...handle} />
        <div
          style={{
            width: u(40),
            height: u(4),
            borderRadius: u(2),
            background: 'var(--fg)',
            opacity: 0.16,
            margin: '0 auto',
            pointerEvents: 'none',
          }}
        />
        <div
          style={{
            marginTop: u(32),
            display: 'flex',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            lineHeight: t(30),
          }}
        >
          <div style={{ fontSize: t(24), fontWeight: 600 }}>{name}</div>
          <div className="num" style={{ fontSize: t(26) }}>
            {value}
          </div>
        </div>
        <div style={{ marginTop: u(20), fontSize: t(15), lineHeight: t(30) }}>{definition}</div>
        <div style={{ marginTop: u(22), fontSize: t(13), lineHeight: 1, color: 'var(--muted)' }}>{ideal}</div>
        <button
          type="button"
          onClick={onClose}
          style={{
            marginTop: u(36),
            height: u(56),
            borderRadius: u(28),
            background: 'var(--fg)',
            color: 'var(--ink-on-paper)',
            fontSize: t(17),
            fontWeight: 600,
          }}
        >
          {tr('common.close')}
        </button>
      </motion.div>
    </div>
  )
}
