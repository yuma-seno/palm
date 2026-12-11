import { ChipStack } from '../ui/Chip'
import { thumb, FEET } from '../ui/design'
import { formatAmount } from '../game'

/**
 * Your stack, at the thumb. Pressing it carries chips toward the pot; holding
 * it takes the whole stack (spec §4, 06 and §5).
 *
 * The number is read from the other side of the table as much as from your own
 * thumb: the seats at a real table glance at each other's screens, so the chips
 * are a mark beside it and the amount is what the row is sized for.
 */
export function Stack({
  stack,
  dim,
  onGrab,
}: {
  stack: number
  dim: boolean
  onGrab: (event: React.PointerEvent) => void
}) {
  return (
    <div
      className="gesture grab"
      onPointerDown={onGrab}
      style={{
        position: 'absolute',
        right: 24,
        top: thumb(FEET),
        transform: 'translateY(-50%)',
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        borderRadius: 24,
        opacity: dim ? 0.35 : 1,
      }}
    >
      <ChipStack denom={500} count={4} width={36} />
      <span className="num" style={{ fontSize: 26 }}>
        {formatAmount(stack)}
      </span>
    </div>
  )
}
