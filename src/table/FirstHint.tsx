import { useState } from 'react'
import { motion } from 'motion/react'
import { x, y, thumb, HAND_CY } from '../ui/design'
import { CardBack } from '../ui/Card'

interface Page {
  title: string
  note: string
  at: { x: number; y: number }
  arrow: 'down' | 'up' | 'knock'
}

/**
 * 10 — the hint that appears on your first turn and never again (spec §4): a
 * fingertip, a ghost of where the cards go, and one line. The other two
 * gestures are drawn in the same shape.
 *
 * It is a help, not a step in the game, so it never moves on its own: a tap
 * turns the page, so a player who is reading is not hurried and one who already
 * knows the gestures is one tap from the table.
 */
const PAGES: Page[] = [
  { title: '押したまま、手前に', note: '離すと、伏せたまま戻ります', at: { x: 196, y: 700 }, arrow: 'down' },
  { title: '卓を 2 回たたく', note: 'ノックでチェック', at: { x: 195, y: 410 }, arrow: 'knock' },
  { title: 'カードを上へ', note: 'スワイプでフォールド', at: { x: 196, y: 700 }, arrow: 'up' },
]

export function FirstHint({ onDone }: { onDone: () => void }) {
  const [page, setPage] = useState(0)
  const last = page + 1 >= PAGES.length

  const next = () => {
    if (last) onDone()
    else setPage(page + 1)
  }

  const current = PAGES[page]

  return (
    <div
      className="gesture"
      onPointerDown={next}
      style={{ position: 'absolute', inset: 0, background: 'rgba(8,8,10,0.62)' }}
    >
      {/* where the cards will be once they are held: a ghost centred under each
          lifted card */}
      <div
        style={{ position: 'absolute', left: x(65), top: thumb(HAND_CY + 40), marginTop: -69, opacity: 0.3 }}
      >
        <CardBack width={108} />
      </div>
      <div
        style={{ position: 'absolute', left: x(159), top: thumb(HAND_CY + 36), marginTop: -69, opacity: 0.22 }}
      >
        <CardBack width={108} />
      </div>

      <div
        style={{
          position: 'absolute',
          left: x(current.at.x),
          top: y(current.at.y),
          width: 68,
          height: 76,
          marginLeft: -34,
          marginTop: -38,
          borderRadius: '50%',
          background: 'rgba(241,241,239,0.13)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: x(current.at.x),
          top: y(current.at.y),
          width: 42,
          height: 42,
          marginLeft: -21,
          marginTop: -21,
          borderRadius: '50%',
          border: '2px solid rgba(241,241,239,0.85)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: x(current.at.x),
          top: y(current.at.y),
          width: 12,
          height: 12,
          marginLeft: -6,
          marginTop: -6,
          borderRadius: '50%',
          background: 'rgba(241,241,239,0.55)',
        }}
      />

      {current.arrow === 'knock' ? (
        <svg
          width={120}
          height={120}
          style={{
            position: 'absolute',
            left: x(current.at.x),
            top: y(current.at.y),
            marginLeft: -60,
            marginTop: -60,
          }}
        >
          <circle cx={60} cy={60} r={34} fill="none" stroke="rgba(241,241,239,0.4)" strokeWidth={2} />
          <circle cx={60} cy={60} r={52} fill="none" stroke="rgba(241,241,239,0.18)" strokeWidth={2} />
        </svg>
      ) : (
        <svg
          width={40}
          height={70}
          style={{
            position: 'absolute',
            left: x(196),
            marginLeft: -20,
            top: current.arrow === 'down' ? y(726) : y(724),
          }}
        >
          <g
            transform={current.arrow === 'up' ? 'rotate(180 20 35)' : undefined}
            fill="none"
            stroke="var(--acc)"
            strokeLinecap="round"
          >
            <path d="M20 2 V58" strokeWidth={2} strokeOpacity={0.55} strokeDasharray="1 8" />
            <path d="M11 48 l9 14 l9 -14" strokeWidth={2} strokeOpacity={0.9} />
          </g>
        </svg>
      )}

      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(448),
          textAlign: 'center',
          fontSize: 17,
          letterSpacing: '0.04em',
        }}
      >
        {current.title}
      </div>
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(477),
          textAlign: 'center',
          fontSize: 13,
          color: 'var(--fg-64)',
        }}
      >
        {current.note}
      </div>

      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(529),
          display: 'flex',
          justifyContent: 'center',
          gap: 18,
        }}
      >
        {PAGES.map((_, index) => (
          <motion.div
            key={index}
            animate={{ opacity: index === page ? 0.9 : 0.22 }}
            style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--acc)' }}
          />
        ))}
      </div>

      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(803),
          textAlign: 'center',
          fontSize: 11,
          letterSpacing: '0.04em',
          color: 'var(--fg-64)',
        }}
      >
        どこでもタップで{last ? '閉じる' : '次へ'}
      </div>
    </div>
  )
}
