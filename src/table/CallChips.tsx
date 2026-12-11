import { ChipStack } from '../ui/Chip'
import { thumb, x, CALL_Y } from '../ui/design'
import { formatAmount } from '../game'

/**
 * The call, with the exact chips already pulled out of your stack and waiting
 * under the thumb (spec §4, 06): no number to type, no menu to open.
 */
export function CallChips({
  amount,
  onGrab,
}: {
  amount: number
  onGrab: (event: React.PointerEvent) => void
}) {
  return (
    <div
      className="gesture"
      onPointerDown={onGrab}
      style={{
        position: 'absolute',
        left: x(314),
        top: thumb(CALL_Y),
        width: 54,
        height: 54,
        marginLeft: -27,
        marginTop: -27,
      }}
    >
      <div
        className="grab"
        style={{
          position: 'absolute',
          inset: 0,
          borderRadius: '50%',
          background: 'rgba(241,241,239,0.06)',
          border: '1px dashed rgba(241,241,239,0.45)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: 27,
          top: 35,
          transform: 'translate(-50%, -50%)',
        }}
      >
        <ChipStack denom={100} count={3} width={32} />
      </div>
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: -23,
          textAlign: 'center',
          fontSize: 13,
          whiteSpace: 'nowrap',
        }}
      >
        コール {formatAmount(amount)}
      </div>
    </div>
  )
}
