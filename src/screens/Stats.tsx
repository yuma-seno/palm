import type { CSSProperties } from 'react'
import type { PlayerStats, Ratio } from '../../game/stats'
import { y } from '../ui/design'
import { Felt } from '../ui/Felt'

/**
 * The statistics screen: the ten numbers a player's hands add up to, each with
 * what it counts and what a good one looks like.
 *
 * The ideals are the ones for online 6-max, which is a reference and not a
 * target: a friendly table in the same room is looser and swings wider, and the
 * screen says so once at the top rather than on every card.
 *
 * A ratio the player has no sample for — never having faced a raise, say — reads
 * as a dash rather than 0%, because 0 out of 0 is not a rate.
 */

const CARD: CSSProperties = {
  padding: '12px 14px 11px',
  borderRadius: 14,
}

const NAME: CSSProperties = { fontSize: 15, letterSpacing: '0.04em' }

const DEFINITION: CSSProperties = {
  paddingTop: 6,
  fontSize: 11,
  lineHeight: 1.65,
  letterSpacing: '0.01em',
  color: 'var(--fg-64)',
}

const IDEAL: CSSProperties = {
  paddingTop: 5,
  fontSize: 11,
  letterSpacing: '0.01em',
  color: 'var(--fg-50)',
}

function percent(ratio: Ratio): string {
  if (ratio.denominator === 0) return '—'
  return `${Math.round((ratio.numerator / ratio.denominator) * 100)}%`
}

/** One value: how often, and out of how many. */
function Value({ label, ratio, size }: { label?: string; ratio: Ratio; size: number }) {
  return (
    <div style={{ textAlign: label === undefined ? 'right' : 'center' }}>
      {label !== undefined && (
        <div style={{ fontSize: 10, letterSpacing: '0.02em', color: 'var(--fg-50)' }}>
          {label}
        </div>
      )}
      <div
        className="num"
        style={{ fontSize: size, fontWeight: 700, lineHeight: 1.3, color: 'var(--fg)' }}
      >
        {percent(ratio)}
      </div>
      <div className="num" style={{ fontSize: 10, color: 'var(--fg-50)' }}>
        {ratio.numerator}/{ratio.denominator}
      </div>
    </div>
  )
}

/**
 * One card. A statistic with three values — the streets — puts them in a row
 * under its name; everything else has the one number opposite the name.
 */
function StatCard({
  name,
  definition,
  ideal,
  values,
}: {
  name: string
  definition: string
  ideal: string
  values: { label?: string; ratio: Ratio }[]
}) {
  return (
    <section className="mat" style={CARD}>
      {values.length > 1 ? (
        <>
          <div style={NAME}>{name}</div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: `repeat(${values.length}, 1fr)`,
              paddingTop: 8,
            }}
          >
            {values.map((value) => (
              <Value key={value.label} label={value.label} ratio={value.ratio} size={18} />
            ))}
          </div>
        </>
      ) : (
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
          <div style={NAME}>{name}</div>
          <Value ratio={values[0].ratio} size={22} />
        </div>
      )}
      <div style={DEFINITION}>{definition}</div>
      <div style={IDEAL}>{ideal}</div>
    </section>
  )
}

export function Stats({
  stats,
  failed,
  onBack,
  onRetry,
}: {
  stats: PlayerStats | null
  failed: boolean
  onBack: () => void
  onRetry: () => void
}) {
  return (
    <div className="screen">
      <Felt />

      <div style={{ position: 'absolute', left: 0, right: 0, top: y(72), textAlign: 'center' }}>
        <div style={{ fontSize: 17, letterSpacing: '0.08em' }}>成績</div>
      </div>
      {/* The label is drawn where it always was; the 12px padding around it is
          what makes the target 44px tall without moving the type. */}
      <button
        type="button"
        onClick={onBack}
        style={{
          position: 'absolute',
          left: 8,
          top: `calc(${y(72)} - 14px)`,
          minHeight: 44,
          padding: '0 12px',
          display: 'flex',
          alignItems: 'center',
          fontSize: 13,
          letterSpacing: '0.03em',
          color: 'var(--fg-64)',
        }}
      >
        ‹ トップ
      </button>

      {stats !== null && stats.hands > 0 ? (
        <>
          <div
            style={{
              position: 'absolute',
              left: 20,
              right: 20,
              top: y(112),
              fontSize: 11,
              lineHeight: 1.6,
              color: 'var(--fg-50)',
            }}
          >
            {`ログインしてから打った ${stats.hands} ハンドの記録です。理想値はオンライン 6-max の経験的な目安で、対面の気楽な卓では振れ幅が大きく出ます。`}
          </div>

          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: y(186),
              bottom: 0,
              overflowY: 'auto',
              overscrollBehavior: 'contain',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              padding: '0 16px 40px',
            }}
          >
            <StatCard
              name="VPIP"
              definition="プリフロップでブラインド以外のチップを出したハンドの割合"
              ideal="理想 20〜30%（25% 前後）"
              values={[{ ratio: stats.vpip }]}
            />
            <StatCard
              name="PFR"
              definition="プリフロップでレイズしたハンドの割合"
              ideal="理想 16〜24%（20% 前後）・VPIP との差が 2〜6pt だと収まります"
              values={[{ ratio: stats.pfr }]}
            />
            <StatCard
              name="ATS"
              definition="自分の前に全員フォールドした状態で CO・BTN・SB からレイズした割合"
              ideal="理想 35〜50%"
              values={[{ ratio: stats.ats }]}
            />
            <StatCard
              name="3-BET"
              definition="プリフロップで再レイズした割合"
              ideal="理想 5〜8%"
              values={[{ ratio: stats.threeBet }]}
            />
            <StatCard
              name="WTSD"
              definition="フロップを見たハンドのうち、ショーダウンまで行った割合"
              ideal="理想 25〜30%"
              values={[{ ratio: stats.wtsd }]}
            />
            <StatCard
              name="WSD"
              definition="ショーダウンまで行ったハンドのうち勝った割合"
              ideal="理想 50〜60%"
              values={[{ ratio: stats.wsd }]}
            />
            <StatCard
              name="WWSF"
              definition="フロップを見たハンドのうち勝った割合"
              ideal="理想 30〜35%・上の WSD と並べて見ます"
              values={[{ ratio: stats.wwsf }]}
            />
            <StatCard
              name="ストリート別フォールド率"
              definition="フロップ・ターン・リバーのそれぞれでフォールドした割合"
              ideal="理想 10〜20% → 10〜15% → 5〜10%（下流ほど下がる）"
              values={[
                { label: 'フロップ', ratio: stats.folds.flop },
                { label: 'ターン', ratio: stats.folds.turn },
                { label: 'リバー', ratio: stats.folds.river },
              ]}
            />
            <StatCard
              name="Aggression frequency"
              definition="フォールド以外のアクションのうち bet・all-in の割合（check も分母）"
              ideal="理想 50〜60%"
              values={[{ ratio: stats.aggression }]}
            />
            <StatCard
              name="勝率"
              definition="参加したハンドのうち勝った割合"
              ideal="目安はなし（人数で変わるため）。記録はログイン後のハンドだけです"
              values={[{ ratio: stats.won }]}
            />
          </div>
        </>
      ) : (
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
      )}
    </div>
  )
}
