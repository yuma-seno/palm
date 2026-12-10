import { useState } from 'react'
import { y } from '../ui/design'
import { Felt } from '../ui/Felt'
import { InstallPrompt } from '../ui/Install'
import { Pill } from '../ui/Pill'
import { Brand } from './Brand'

/**
 * 01 — the top without an account. The screen exists to get someone to a table,
 * so joining is what it offers first; creating a room needs an account, and the
 * press says which button to use instead of doing nothing.
 *
 * The join leads to `03`, which carries both ways in — the camera and the code
 * typed by hand — so this screen names them and does not repeat the input.
 */
export function Home({
  busy,
  error,
  onContinue,
  onJoin,
}: {
  busy: boolean
  error: string | null
  onContinue: () => void
  onJoin: () => void
}) {
  const [needsAccount, setNeedsAccount] = useState(false)
  return (
    <div className="screen">
      <Felt />
      <Brand />

      <Pill onPress={onJoin} style={{ top: y(520) }}>
        ルームに参加する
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
        QR を読み取るか、部屋番号で入ります
      </div>

      <div style={{ position: 'absolute', left: 0, right: 0, top: y(636), textAlign: 'center' }}>
        <button
          type="button"
          onClick={() => setNeedsAccount(true)}
          style={{ fontSize: 13, letterSpacing: '0.03em', color: 'var(--ivory-64)' }}
        >
          ルームを作る
        </button>
        {needsAccount && (
          <div
            style={{
              paddingTop: 12,
              fontSize: 11,
              letterSpacing: '0.02em',
              color: 'var(--brass)',
            }}
          >
            ルームを作るには、パスキーで続けてください
          </div>
        )}
      </div>

      <div
        style={{
          position: 'absolute',
          left: 24,
          right: 24,
          top: y(690),
          height: 1,
          background: 'rgba(242,237,223,0.08)',
        }}
      />
      <Pill quiet onPress={onContinue} style={{ top: y(704) }}>
        {busy ? '待っています…' : 'パスキーで続ける'}
      </Pill>
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(774),
          textAlign: 'center',
          fontSize: 11,
          letterSpacing: '0.02em',
          color: 'var(--ivory-50)',
        }}
      >
        {error ?? '指紋か顔で、すぐ入れます'}
      </div>
      <InstallPrompt />
    </div>
  )
}
