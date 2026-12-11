import { ChipStack } from '../ui/Chip'
import { y, Y_BET } from '../ui/design'
import { formatAmount } from '../game'

/**
 * What you have already pushed out toward the pot, and nothing else about it.
 * Like the stack, the amount is sized to be read from another seat: it is the
 * number the rest of the table came to see.
 */
export function BetZone({ amount, dim }: { amount: number; dim: boolean }) {
  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        top: y(Y_BET),
        transform: 'translateY(-50%)',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 10,
        opacity: dim ? 0.5 : 1,
        pointerEvents: 'none',
      }}
    >
      <ChipStack denom={500} count={2} width={34} />
      <span className="num" style={{ fontSize: 26, color: dim ? 'var(--fg-64)' : 'var(--fg)' }}>
        {formatAmount(amount)}
      </span>
    </div>
  )
}
