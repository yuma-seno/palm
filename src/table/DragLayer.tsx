import { ChipStack } from '../ui/Chip'
import { y } from '../ui/design'
import { formatAmount, formatMultiple, type BetScale } from '../game'
import type { DragView } from './useBetDrag'

/**
 * Chips in hand (spec §4, 08): they leave the stack under the finger with no
 * lag, the amount sits above them at 40px, and the trail back to the stack says
 * where they came from. Only the amount and what it is a multiple of are
 * readable while they are carried — the cards and the stack step back.
 */
export function DragLayer({
  drag,
  from,
  scale,
}: {
  drag: DragView
  from: { x: number; y: number }
  /** What a bet drag counts in, and what one of it is called; null for a call. */
  scale: BetScale | null
}) {
  return (
    <div className="layer">
      <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
        <path
          d={`M${from.x} ${from.y} C${from.x - 4} ${from.y - 92} ${drag.x + 36} ${drag.y + 82} ${drag.x} ${drag.y}`}
          fill="none"
          stroke="rgba(241,241,239,0.2)"
          strokeWidth={1.5}
          strokeDasharray="2 7"
        />
      </svg>

      <div
        style={{
          position: 'absolute',
          left: drag.x,
          top: drag.y,
          transform: 'translate(-50%, -50%)',
          filter: 'drop-shadow(0 8px 14px rgba(0,0,0,0.45))',
        }}
      >
        <ChipStack denom={500} count={4} width={48} />
      </div>

      {drag.amount > 0 && (
        <div
          className="num"
          style={{
            position: 'absolute',
            left: drag.x,
            top: drag.y - 100,
            width: 200,
            marginLeft: -100,
            textAlign: 'center',
            fontSize: 40,
            fontWeight: 700,
            // past is said by the lit line and the arcs; the number stays put.
            color: 'var(--fg)',
          }}
        >
          {formatAmount(drag.amount)}
        </div>
      )}

      {/* The multiple the amount is, so a bet is chosen by shape — half the pot,
          three times the bet — and not by reading a number mid-swipe. */}
      {scale !== null && drag.amount > 0 && (
        <div
          className="num"
          style={{
            position: 'absolute',
            left: drag.x,
            top: drag.y - 50,
            width: 200,
            marginLeft: -100,
            textAlign: 'center',
            fontSize: 12,
            letterSpacing: '0.04em',
            color: 'var(--fg-64)',
          }}
        >
          {scale.of === 'pot' ? 'ポット' : 'ベット'}の {formatMultiple(drag.amount / scale.unit)} 倍
        </div>
      )}

      {drag.past && (
        <svg
          width={60}
          height={20}
          style={{ position: 'absolute', left: drag.x - 30, top: drag.y - 80, pointerEvents: 'none' }}
        >
          <g stroke="rgba(241,241,239,0.5)" strokeWidth={1.6} fill="none" strokeLinecap="round">
            <path d="M12 3 a10 10 0 0 0 0 14" />
            <path d="M48 3 a10 10 0 0 1 0 14" />
          </g>
        </svg>
      )}

      {/* The all-in long press is spoken here, in the carry, where it happens
          (issue #67) — and only for a bet carry: the timer lives on the stack's
          grab alone, so the call never promotes. FirstHint keeps to peek,
          knock and fold: hints stay auxiliary and never grow a fourth frame. */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          // Two lines end just above the safe area (810 at 844): the bottom
          // band is the home indicator's.
          top: y(770),
          textAlign: 'center',
          fontSize: 11,
          lineHeight: 1.7,
          color: 'var(--fg-50)',
        }}
      >
        ラインを越えると確定 ・ 手前で離すと戻る
        {drag.kind === 'bet' && (
          <>
            <br />
            押さえたままにするとオールイン
          </>
        )}
      </div>
    </div>
  )
}
