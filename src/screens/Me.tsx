import { useTranslation } from 'react-i18next'
import { DESIGN_W, u, t } from '../ui/design'
import { useUnit } from '../ui/Stage'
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
 * A position inside the stats card, as the design draws it. The card is inset 24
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
  const { t: tr } = useTranslation()
  const unit = useUnit()
  return (
    <div className="screen">
      {/* The top of the stack: the column is a full-screen scroll area. */}
      <div style={{ position: 'absolute', left: 0, right: 0, top: 0, zIndex: 1 }}>
        {/* The mark and the word are one row, and the word is centred in it —
            the same header 01 draws. */}
        <div
          style={{
            position: 'absolute',
            left: u(24),
            top: u(40),
            height: u(27),
            display: 'flex',
            alignItems: 'center',
            gap: u(33),
          }}
        >
          <CardMark size={27 * unit} />
          <div style={{ fontSize: t(13), fontWeight: 700, lineHeight: 1, letterSpacing: '0.22em' }}>
            PALM POKER
          </div>
        </div>
      </div>

      <HomeColumn heights={[HERO, CARD, STATS]}>
        <CardSlot height={HERO}>
          <TableCard
            hero
            title={tr('home.open')}
            top={0}
            height={HERO}
            onPress={onCreate}
          />
        </CardSlot>
        <CardSlot height={CARD}>
          <TableCard
            title={tr('home.join')}
            top={0}
            height={CARD}
            onPress={onJoin}
          />
        </CardSlot>

        <button
          type="button"
          onClick={onStats}
          style={{
            position: 'relative',
            margin: `0 ${u(24)}`,
            flexShrink: 0,
            height: u(STATS),
            borderRadius: u(26),
            background: 'var(--bg-800)',
            textAlign: 'left',
          }}
        >
          <div
            style={{
              position: 'absolute',
              left: u(24),
              top: u(22),
              fontSize: t(11),
              lineHeight: 1,
              fontWeight: 600,
              letterSpacing: '0.14em',
              color: 'var(--fg-50)',
            }}
          >
            {tr('me.stats')}
          </div>
          <div
            className="num"
            style={{ position: 'absolute', left: u(24), top: u(55), fontSize: t(36), lineHeight: 1 }}
          >
            {stats === null ? '—' : stats.hands.toLocaleString('en-US')}
          </div>
          <div
            style={{
              position: 'absolute',
              left: u(24),
              top: u(103),
              fontSize: t(11),
              lineHeight: 1,
              fontWeight: 500,
              color: 'var(--muted)',
            }}
          >
            {tr('me.hands')}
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
                    top: u(59),
                    fontSize: t(22),
                    fontWeight: 500,
                    lineHeight: 1,
                  }}
                >
                  {value === null ? '—' : `${Math.round(value * 100)}%`}
                </div>
                <RateBar value={value} style={{ left, width: cardX(72), top: u(93) }} />
                <div
                  style={{
                    position: 'absolute',
                    left,
                    top: u(103),
                    fontSize: t(11),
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
