import { y } from '../ui/design'
import { Felt } from '../ui/Felt'
import { Pill } from '../ui/Pill'
import { Brand } from './Brand'

/**
 * The top with an account. What a returning player does, in the order the table
 * wants it: open a room of their own, sit down at somebody else's, or look at
 * how they have been playing.
 *
 * The stats screen is `50`'s; this is where its door is, and until that screen
 * exists the door is a label rather than a press that goes nowhere.
 */
export function Me({ onCreate, onJoin }: { onCreate: () => void; onJoin: () => void }) {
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
        <div style={{ fontSize: 13, letterSpacing: '0.03em', color: 'var(--ivory-64)' }}>成績</div>
        <div
          style={{
            paddingTop: 8,
            fontSize: 11,
            letterSpacing: '0.02em',
            color: 'var(--ivory-50)',
          }}
        >
          集計の画面は準備中です
        </div>
      </div>
    </div>
  )
}
