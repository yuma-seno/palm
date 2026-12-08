import { motion } from 'motion/react'
import { x, y, thumb } from '../ui/design'
import { CardFace } from '../ui/Card'
import { ChipStack } from '../ui/Chip'
import { Felt } from '../ui/Felt'
import { LiveEdge } from '../ui/LiveEdge'
import { formatAmount, formatSigned, type TableState } from '../game'

/**
 * 09 — the showdown. Your two cards, turned up, the hand they make and what the
 * hand did to your stack. Nobody else's cards: whoever won is visible across
 * the table (spec §4).
 */
export function Showdown({ state }: { state: TableState }) {
  const [first, second] = state.holeCards
  const delta = state.actionResult?.delta ?? 0
  return (
    <div className="screen">
      <Felt />
      <LiveEdge on={false} />

      {first && (
        <div style={{ position: 'absolute', left: x(74), top: y(214), transform: 'rotate(-6deg)' }}>
          <CardFace rank={first.rank} suit={first.suit} width={118} />
        </div>
      )}
      {second && (
        <div style={{ position: 'absolute', left: x(178), top: y(206), transform: 'rotate(5deg)' }}>
          <CardFace rank={second.rank} suit={second.suit} width={118} />
        </div>
      )}

      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(466),
          textAlign: 'center',
          fontSize: 17,
          letterSpacing: '0.06em',
        }}
      >
        {state.actionResult?.hand ?? ''}
      </div>
      <div
        className="num"
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(505),
          textAlign: 'center',
          fontSize: 40,
          fontWeight: 700,
          color: delta >= 0 ? 'var(--brass)' : 'var(--ivory)',
        }}
      >
        {formatSigned(delta)}
      </div>

      <div
        style={{
          position: 'absolute',
          right: 24,
          top: thumb(792),
          transform: 'translateY(-50%)',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
        }}
      >
        <ChipStack denom={500} count={4} width={36} />
        <span className="num" style={{ fontSize: 17 }}>
          {formatAmount(state.stack)}
        </span>
      </div>

      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(628),
          textAlign: 'center',
          fontSize: 11,
          letterSpacing: '0.06em',
          color: 'var(--ivory-50)',
        }}
      >
        まもなく次の手
      </div>
      <div
        style={{
          position: 'absolute',
          left: 24,
          right: 24,
          top: y(654),
          height: 2,
          borderRadius: 1,
          background: 'rgba(242,237,223,0.1)',
          overflow: 'hidden',
        }}
      >
        <motion.div
          initial={{ width: '0%' }}
          animate={{ width: '100%' }}
          transition={{ duration: 8, ease: 'linear' }}
          style={{ height: 2, background: 'rgba(224,174,85,0.7)' }}
        />
      </div>
    </div>
  )
}
