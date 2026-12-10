import { y } from '../ui/design'
import { Felt } from '../ui/Felt'
import { Pill } from '../ui/Pill'
import { Brand } from './Brand'

/**
 * 11 — what a hand leaves behind. A player who has just played and still has no
 * account is the one person an account costs nothing to explain to: the passkey
 * their next table needs is the same tap that signed them in, so the offer is
 * one button and the way past it is one word.
 */
export function AfterGame({
  busy,
  error,
  onContinue,
  onLater,
}: {
  busy: boolean
  error: string | null
  onContinue: () => void
  onLater: () => void
}) {
  return (
    <div className="screen">
      <Felt />
      <Brand />

      <div
        style={{
          position: 'absolute',
          left: 24,
          right: 24,
          top: y(520),
          textAlign: 'center',
          fontSize: 17,
          letterSpacing: '0.04em',
        }}
      >
        対局おつかれさまでした
      </div>
      <div
        style={{
          position: 'absolute',
          left: 40,
          right: 40,
          top: y(562),
          textAlign: 'center',
          fontSize: 13,
          lineHeight: 1.7,
          color: 'var(--ivory-64)',
        }}
      >
        アカウントを作ると、次からはパスキーひとつで入れます
      </div>

      <Pill onPress={onContinue} style={{ top: y(636) }}>
        {busy ? '待っています…' : 'アカウントを作る'}
      </Pill>
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(712),
          textAlign: 'center',
          fontSize: 11,
          letterSpacing: '0.02em',
          color: 'var(--ivory-50)',
        }}
      >
        {error ?? '指紋か顔で、すぐ作れます'}
      </div>

      <button
        type="button"
        onClick={onLater}
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(780),
          textAlign: 'center',
          fontSize: 13,
          letterSpacing: '0.04em',
          color: 'var(--ivory-50)',
        }}
      >
        あとで
      </button>
    </div>
  )
}
