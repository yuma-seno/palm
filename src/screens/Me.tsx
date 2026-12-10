import { y } from '../ui/design'
import { Felt } from '../ui/Felt'
import { Pill } from '../ui/Pill'
import { Brand } from './Brand'

/**
 * The top with an account. What a returning player does, in the order the table
 * wants it: open a room of their own, sit down at somebody else's, or look at
 * how they have been playing.
 */
export function Me({
  onCreate,
  onJoin,
  onStats,
}: {
  onCreate: () => void
  onJoin: () => void
  onStats: () => void
}) {
  return (
    <div className="screen">
      <Felt />
      <Brand />

      <Pill onPress={onCreate} style={{ top: y(520) }}>
        ルームを作る
      </Pill>
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(596),
          textAlign: 'center',
          fontSize: 11,
          letterSpacing: '0.02em',
          color: 'var(--ivory-50)',
        }}
      >
        友達を呼んで、卓を開きます
      </div>

      <div style={{ position: 'absolute', left: 0, right: 0, top: y(640), textAlign: 'center' }}>
        <button
          type="button"
          onClick={onJoin}
          style={{ fontSize: 13, letterSpacing: '0.03em', color: 'var(--ivory-64)' }}
        >
          ルームに参加する
        </button>
        <div
          style={{
            paddingTop: 10,
            fontSize: 11,
            letterSpacing: '0.02em',
            color: 'var(--ivory-50)',
          }}
        >
          QR を読み取るか、部屋番号で入ります
        </div>
      </div>

      <div
        style={{
          position: 'absolute',
          left: 24,
          right: 24,
          top: y(730),
          height: 1,
          background: 'rgba(242,237,223,0.08)',
        }}
      />
      <div style={{ position: 'absolute', left: 0, right: 0, top: y(750), textAlign: 'center' }}>
        <button
          type="button"
          onClick={onStats}
          style={{ fontSize: 13, letterSpacing: '0.03em', color: 'var(--ivory-64)' }}
        >
          成績
        </button>
        <div
          style={{
            paddingTop: 8,
            fontSize: 11,
            letterSpacing: '0.02em',
            color: 'var(--ivory-50)',
          }}
        >
          打ったハンドの集計を見る
        </div>
      </div>
    </div>
  )
}
