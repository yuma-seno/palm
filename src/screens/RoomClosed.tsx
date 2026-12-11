import { Felt } from '../ui/Felt'
import { LiveEdge } from '../ui/LiveEdge'
import { Pill } from '../ui/Pill'

/**
 * The table a player is sitting at has been closed: the dealer opened it and has
 * now ended it, so there is no seat to go back to and nothing left to wait for.
 * A player has no move here but home.
 */
export function RoomClosed({ onHome }: { onHome: () => void }) {
  return (
    <div className="screen">
      <Felt />
      <LiveEdge on={false} />
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: '50%',
          transform: 'translateY(-50%)',
          textAlign: 'center',
          fontSize: 17,
          letterSpacing: '0.04em',
        }}
      >
        卓がお開きになりました
      </div>
      <Pill onPress={onHome} style={{ bottom: 'calc(var(--safe-bottom) + 16px)' }}>
        ホームへ
      </Pill>
    </div>
  )
}
