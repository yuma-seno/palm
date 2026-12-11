import type { CSSProperties } from 'react'
import { useState } from 'react'
import type { PlayerStats, Ratio } from '../../game/stats'
import { x, y } from '../ui/design'
import { RateBar, rate } from '../ui/RateBar'

/**
 * 12 — the statistics screen (palm-stats). The three numbers checked first are
 * rings, because an arc against two ticks is read before the digits beside it;
 * the six that follow are lines, because they are read one against another; and
 * the three folds are bars side by side, because they are one measure on three
 * streets and the shape is the point.
 *
 * Nothing here is red. 朱 means a bet, a turn, or the dealer button (rule 4),
 * and none of these numbers is any of those.
 *
 * Every name carries an i: the definition and the band a good one sits in, from
 * the wording this screen already had, on the sheet the app already uses.
 */

/** What each rate counts, and the band a good one sits in. */
const DEFS: Record<string, { definition: string; ideal: string }> = {
  VPIP: {
    definition: 'プリフロップでブラインド以外のチップを出したハンドの割合',
    ideal: '理想 20〜30%（25% 前後）',
  },
  PFR: {
    definition: 'プリフロップでレイズしたハンドの割合',
    ideal: '理想 16〜24%（20% 前後）・VPIP との差が 2〜6pt だと収まります',
  },
  勝率: {
    definition: '参加したハンドのうち勝った割合',
    ideal: '目安はなし（人数で変わるため）。記録はログイン後のハンドだけです',
  },
  ATS: {
    definition: '自分の前に全員フォールドした状態で CO・BTN・SB からレイズした割合',
    ideal: '理想 35〜50%',
  },
  '3-BET': {
    definition: 'プリフロップで再レイズした割合',
    ideal: '理想 5〜8%',
  },
  WTSD: {
    definition: 'フロップを見たハンドのうち、ショーダウンまで行った割合',
    ideal: '理想 25〜30%',
  },
  WSD: {
    definition: 'ショーダウンまで行ったハンドのうち勝った割合',
    ideal: '理想 50〜60%',
  },
  WWSF: {
    definition: 'フロップを見たハンドのうち勝った割合',
    ideal: '理想 30〜35%・上の WSD と並べて見ます',
  },
  ストリート別フォールド: {
    definition: 'フロップ・ターン・リバーのそれぞれでフォールドした割合',
    ideal: '理想 10〜20% → 10〜15% → 5〜10%（下流ほど下がる）',
  },
  アグレッション: {
    definition: 'フォールド以外のアクションのうち bet・all-in の割合（check も分母）',
    ideal: '理想 50〜60%',
  },
}

/** The bands the bars and rings mark: the range a good rate sits in. */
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
  { name: 'VPIP', key: 'vpip' },
  { name: 'PFR', key: 'pfr' },
  { name: '勝率', key: 'won' },
] as const

const ROWED = [
  { name: 'ATS', key: 'ats' },
  { name: '3-BET', key: 'threeBet' },
  { name: 'WTSD', key: 'wtsd' },
  { name: 'WSD', key: 'wsd' },
  { name: 'WWSF', key: 'wwsf' },
  { name: 'アグレッション', key: 'aggression' },
] as const

const STREETS = [
  { name: 'フロップ', key: 'flop' },
  { name: 'ターン', key: 'turn' },
  { name: 'リバー', key: 'river' },
] as const

const INFO: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 44,
  height: 44,
  marginLeft: -5,
  marginRight: -13,
}

/** The i beside a name; pressing it opens the definition. */
function InfoButton({ onPress, label }: { onPress: () => void; label: string }) {
  return (
    <button type="button" onClick={onPress} aria-label={`${label} の説明`} style={INFO}>
      <svg width={14} height={14} viewBox="0 0 14 14" aria-hidden="true">
        <circle cx={7} cy={7} r={6.5} fill="none" stroke="var(--fg)" strokeOpacity={0.34} />
        <text x={7} y={10.2} fontSize={9.5} fontWeight={600} fill="var(--muted)" textAnchor="middle">
          i
        </text>
      </svg>
    </button>
  )
}

/**
 * One ring: the track, the arc the value draws, and the band as two ticks
 * outside it. The ticks are on the outside because the arc already owns the
 * inside, where a tick would be read as part of the value.
 */
function Ring({ value, band }: { value: number | null; band?: readonly number[] }) {
  const r = 44
  const w = 7
  const c = 56
  const end = (share: number, radius: number) => {
    const a = -Math.PI / 2 + share * 2 * Math.PI
    return [c + radius * Math.cos(a), c + radius * Math.sin(a)]
  }
  const share = value ?? 0
  const arc = share <= 0.01 ? null : end(share, r)
  return (
    <svg width={112} height={112} viewBox="0 0 112 112" aria-hidden="true">
      <circle cx={c} cy={c} r={r} fill="none" stroke="var(--fg)" strokeOpacity={0.07} strokeWidth={w} />
      {arc !== null && (
        <path
          d={`M${c} ${c - r} A${r} ${r} 0 ${share > 0.5 ? 1 : 0} 1 ${arc[0]} ${arc[1]}`}
          fill="none"
          stroke="var(--fg)"
          strokeWidth={w}
        />
      )}
      {band?.map((at) => {
        const [x0, y0] = end(at, r + w / 2 + 2)
        const [x1, y1] = end(at, r + w / 2 + 8)
        return (
          <line
            key={at}
            x1={x0}
            y1={y0}
            x2={x1}
            y2={y1}
            stroke="var(--fg)"
            strokeOpacity={0.9}
            strokeWidth={2}
          />
        )
      })}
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
  defaultOpen?: string
}) {
  const [open, setOpen] = useState<string | null>(defaultOpen ?? null)

  if (stats === null || stats.hands === 0) {
    return (
      <div className="screen">
        <Title onBack={onBack} />
        <div
          style={{
            position: 'absolute',
            left: 32,
            right: 32,
            top: y(340),
            textAlign: 'center',
            fontSize: 13,
            lineHeight: 1.9,
            color: 'var(--fg-64)',
          }}
        >
          {failed
            ? '成績を読めませんでした'
            : stats === null
              ? '集計しています…'
              : 'まだデータがありません'}
          {failed && (
            <button
              type="button"
              onClick={onRetry}
              style={{
                minWidth: 44,
                minHeight: 44,
                marginTop: 6,
                padding: '0 20px',
                fontSize: 13,
                letterSpacing: '0.03em',
                color: 'var(--fg-64)',
              }}
            >
              開き直す
            </button>
          )}
          {!failed && stats !== null && (
            <div style={{ paddingTop: 10, fontSize: 11, color: 'var(--fg-50)' }}>
              ログインしてから打ったハンドが、ここに貯まります
            </div>
          )}
        </div>
      </div>
    )
  }

  const sheet = open === null ? null : DEFS[open]

  return (
    <div className="screen">
      <Title onBack={onBack} hands={stats.hands} />

      {RINGED.map((ring, index) => {
        const ratio = stats[ring.key]
        return (
          <div key={ring.key} style={{ position: 'absolute', left: x(40 + index * 99), top: y(144) }}>
            <Ring value={rate(ratio)} band={ring.key === 'won' ? undefined : BAND[ring.key]} />
            <div
              className="num"
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 22,
                fontWeight: 600,
                pointerEvents: 'none',
              }}
            >
              {percent(ratio)}
            </div>
            <div
              style={{
                position: 'absolute',
                left: '50%',
                top: 110,
                height: 44,
                transform: 'translateX(-50%)',
                display: 'flex',
                alignItems: 'center',
                whiteSpace: 'nowrap',
                fontSize: 15,
                lineHeight: 1,
              }}
            >
              {ring.name}
              <InfoButton onPress={() => setOpen(ring.name)} label={ring.name} />
            </div>
            <div
              className="num"
              style={{
                position: 'absolute',
                left: '50%',
                top: 147,
                transform: 'translateX(-50%)',
                whiteSpace: 'nowrap',
                fontSize: 11,
                lineHeight: 1,
                color: 'var(--fg-50)',
                pointerEvents: 'none',
              }}
            >
              {ring.key === 'won'
                ? `${ratio.numerator} 勝`
                : `${ratio.numerator} / ${ratio.denominator}`}
            </div>
          </div>
        )
      })}

      <div
        style={{
          position: 'absolute',
          left: 24,
          right: 24,
          top: y(336),
          height: 1,
          background: 'var(--fg)',
          opacity: 0.07,
        }}
      />

      {ROWED.map((row, index) => {
        const ratio = stats[row.key]
        return (
          <div key={row.key} style={{ position: 'absolute', left: 0, right: 0, top: y(352 + index * 50) }}>
            <div
              style={{
                position: 'absolute',
                left: 24,
                right: 24,
                top: 0,
                height: 44,
                display: 'flex',
                alignItems: 'center',
                fontSize: 15,
                lineHeight: 1,
              }}
            >
              {row.name}
              <InfoButton onPress={() => setOpen(row.name)} label={row.name} />
              <span className="num" style={{ marginLeft: 'auto', fontSize: 17 }}>
                {percent(ratio)}
              </span>
            </div>
            <RateBar value={rate(ratio)} band={BAND[row.key]} style={{ left: 24, right: 24, top: 38 }} />
          </div>
        )
      })}

      <div style={{ position: 'absolute', left: 24, right: 0, top: y(660) }}>
        <div
          style={{
            height: 44,
            display: 'flex',
            alignItems: 'center',
            fontSize: 13,
            lineHeight: 1,
            color: 'var(--muted)',
          }}
        >
          ストリート別フォールド
          <InfoButton
            onPress={() => setOpen('ストリート別フォールド')}
            label="ストリート別フォールド"
          />
        </div>
      </div>
      {STREETS.map((street, index) => {
        const ratio = stats.folds[street.key]
        const value = rate(ratio)
        // The column is the scale, so a rate past 15% fills it and stops rather
        // than climbing into the row above. The number beside it still says
        // which side of the scale it fell on.
        const height = Math.min(1, (value ?? 0) / 0.15) * 78
        return (
          <div key={street.key} style={{ position: 'absolute', left: x(24 + index * 118), top: y(698) }}>
            <div
              className="num"
              style={{
                position: 'absolute',
                left: 64,
                top: 82 - height,
                transform: 'translateX(-100%)',
                fontSize: 13,
                color: 'var(--muted)',
              }}
            >
              {percent(ratio)}
            </div>
            <div
              style={{
                position: 'absolute',
                left: 0,
                top: 102 - height,
                width: 64,
                height,
                borderRadius: 3,
                background: 'var(--fg)',
              }}
            />
            <div
              style={{
                position: 'absolute',
                left: 0,
                top: 112,
                width: 96,
                fontSize: 12,
                lineHeight: 1,
                whiteSpace: 'nowrap',
                color: 'var(--fg-50)',
              }}
            >
              {street.name}
            </div>
          </div>
        )
      })}

      {sheet !== undefined && sheet !== null && open !== null && (
        <InfoSheet name={open} value={valueOf(stats, open)} definition={sheet.definition} ideal={sheet.ideal} onClose={() => setOpen(null)} />
      )}
    </div>
  )
}

/** The title, which is also the way back: the design has no room for a button. */
function Title({ onBack, hands }: { onBack: () => void; hands?: number }) {
  return (
    <>
      <button
        type="button"
        onClick={onBack}
        style={{
          position: 'absolute',
          left: 0,
          top: y(40),
          minHeight: 44,
          padding: '0 24px',
          display: 'flex',
          alignItems: 'center',
          fontSize: 30,
          fontWeight: 500,
          letterSpacing: '-0.01em',
        }}
      >
        成績
      </button>
      {hands !== undefined && (
        <div
          className="num"
          style={{
            position: 'absolute',
            right: 24,
            top: y(59),
            fontSize: 13,
            color: 'var(--fg-50)',
          }}
        >
          {hands.toLocaleString('en-US')} ハンド
        </div>
      )}
    </>
  )
}

/** The number the i was pressed beside, as the sheet's right-hand side. */
function valueOf(stats: PlayerStats, name: string): string {
  if (name === '勝率') return percent(stats.won)
  const ring = RINGED.find((r) => r.name === name)
  if (ring !== undefined) return percent(stats[ring.key])
  const row = ROWED.find((r) => r.name === name)
  if (row !== undefined) return percent(stats[row.key])
  return ''
}

/** What the i opens: the name, the value, what it counts, and the band. */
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
        aria-label="閉じる"
        style={{
          position: 'absolute',
          inset: 0,
          background: '#000000',
          opacity: 0.58,
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          top: y(500),
          borderTopLeftRadius: 24,
          borderTopRightRadius: 24,
          background: 'var(--bg-700)',
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: 14,
            width: 36,
            height: 4,
            marginLeft: -18,
            borderRadius: 2,
            background: 'var(--fg)',
            opacity: 0.18,
          }}
        />
        <div style={{ position: 'absolute', left: 32, top: 64, display: 'flex', alignItems: 'baseline', right: 32 }}>
          <div style={{ fontSize: 24, fontWeight: 600 }}>{name}</div>
          <div className="num" style={{ marginLeft: 'auto', fontSize: 24, color: 'var(--muted)' }}>
            {value}
          </div>
        </div>
        <div
          style={{
            position: 'absolute',
            left: 32,
            right: 32,
            top: 110,
            fontSize: 14,
            lineHeight: 1.85,
          }}
        >
          {definition}
        </div>
        <div
          style={{
            position: 'absolute',
            left: 32,
            right: 32,
            top: 192,
            fontSize: 12,
            color: 'var(--fg-50)',
          }}
        >
          {ideal}
        </div>
        <button
          type="button"
          onClick={onClose}
          style={{
            position: 'absolute',
            left: 32,
            right: 32,
            bottom: 52,
            height: 56,
            borderRadius: 28,
            background: 'var(--fg)',
            color: 'var(--ink-on-paper)',
            fontSize: 16,
            fontWeight: 600,
          }}
        >
          閉じる
        </button>
      </div>
    </div>
  )
}
