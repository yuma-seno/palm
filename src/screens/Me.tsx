import { DESIGN_W } from '../ui/design'
import type { PlayerStats } from '../../game/stats'
import { CardMark } from '../ui/Card'
import { CardSlot, HomeColumn } from '../ui/HomeColumn'
import { InstallBar } from '../ui/Install'
import { RateBar, rate } from '../ui/RateBar'
import { TableCard } from '../ui/TableCard'

/** The heights palm-home draws the cards at. The column places them. */
const HERO = 184
const CARD = 118
const STATS = 148

/**
 * A position inside the 成績 card, as the design draws it. The card is inset 24
 * either side, so `x()` — a share of the screen — would read this card's own
 * width as if it were the screen's and pull every column toward the left. The
 * card's design width is the screen's minus those two insets.
 */
const cardX = (px: number) => `calc(100% / ${DESIGN_W - 48} * ${px})`

/**
 * 01m — the top with an account (palm-home-me). The order flips once opening a
 * table is something this person can do without asking, and the screen gains the
 * third thing a returning player wants: how they have been playing.
 *
 * Three numbers and no ideal marks on the strip. The strip is a glance; the
 * bands belong on the screen it opens, where there is room for them.
 */
export function Me({
  stats,
  onCreate,
  onJoin,
  onStats,
}: {
  stats: PlayerStats | null
  onCreate: () => void
  onJoin: () => void
  onStats: () => void
}) {
  return (
    <div className="screen">
      {/* The top of the stack: the column is a full-screen scroll area. */}
      <div style={{ position: 'absolute', left: 0, right: 0, top: 0, zIndex: 1 }}>
        {/* The mark and the word are one row, and the word is centred in it —
            the same header 01 draws. */}
        <div
          style={{
            position: 'absolute',
            left: 24,
            top: 40,
            height: 27,
            display: 'flex',
            alignItems: 'center',
            gap: 33,
          }}
        >
          <CardMark size={27} />
          <div style={{ fontSize: 13, fontWeight: 700, lineHeight: 1, letterSpacing: '0.22em' }}>
            PALM POKER
          </div>
        </div>
      </div>

      <HomeColumn>
        <CardSlot height={HERO}>
          <TableCard
            hero
            title="卓を開く"
            sub="友達に QR を見せる"
            top={0}
            height={HERO}
            onPress={onCreate}
          />
        </CardSlot>
        <CardSlot height={CARD} gap={20}>
          <TableCard
            title="卓に入る"
            sub="QR か 4 文字のコード"
            top={0}
            height={CARD}
            onPress={onJoin}
          />
        </CardSlot>

        {/* The mock-up leaves 6 between this card and the row above: the two read
            as one block, which is why it is closer than the 20 between the
            others. */}
        <button
          type="button"
          onClick={onStats}
          style={{
            position: 'relative',
            margin: '6px 24px 0',
            flexShrink: 0,
            height: STATS,
            borderRadius: 26,
            background: 'var(--bg-800)',
            textAlign: 'left',
          }}
        >
          <div
            style={{
              position: 'absolute',
              left: 24,
              top: 22,
              fontSize: 11,
              lineHeight: 1,
              fontWeight: 600,
              letterSpacing: '0.14em',
              color: 'var(--fg-50)',
            }}
          >
            成績
          </div>
          <div
            className="num"
            style={{ position: 'absolute', left: 24, top: 55, fontSize: 36, lineHeight: 1 }}
          >
            {stats === null ? '—' : stats.hands.toLocaleString('en-US')}
          </div>
          <div
            style={{
              position: 'absolute',
              left: 24,
              top: 103,
              fontSize: 11,
              lineHeight: 1,
              fontWeight: 500,
              color: 'var(--muted)',
            }}
          >
            ハンド
          </div>
          {(['vpip', 'pfr'] as const).map((key) => {
            const value = stats === null ? null : rate(stats[key])
            // A share of the card, so the two columns keep the design's gap to
            // its right edge at every width.
            const left = cardX(key === 'vpip' ? 134 : 238)
            return (
              <div key={key}>
                <div
                  className="num"
                  style={{
                    position: 'absolute',
                    left,
                    top: 59,
                    fontSize: 22,
                    fontWeight: 500,
                    lineHeight: 1,
                  }}
                >
                  {value === null ? '—' : `${Math.round(value * 100)}%`}
                </div>
                <RateBar value={value} style={{ left, width: cardX(96), top: 93 }} />
                <div
                  style={{
                    position: 'absolute',
                    left,
                    top: 103,
                    fontSize: 11,
                    lineHeight: 1,
                    fontWeight: 500,
                    color: 'var(--muted)',
                  }}
                >
                  {key === 'vpip' ? 'VPIP' : 'PFR'}
                </div>
              </div>
            )
          })}
        </button>
      </HomeColumn>

      <InstallBar />
    </div>
  )
}
