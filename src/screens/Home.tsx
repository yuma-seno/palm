import { useState } from 'react'
import { y } from '../ui/design'
import { CardMark } from '../ui/Card'
import { InstallBar } from '../ui/Install'
import { TableCard } from '../ui/TableCard'

/**
 * 01 — the top without an account (palm-home). The header is the whole of the
 * chrome: the mark, the word, and the one way in. Under it the two ways to a
 * table, the one that needs nothing leading.
 *
 * There is no line under the word any more. A sentence about what the app is
 * says nothing a first-time visitor can act on; the two cards name the two
 * actions, and the bar at the foot names the third.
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
      <div style={{ position: 'absolute', left: 24, top: 40 }}>
        <CardMark size={27} />
      </div>
      <div
        style={{
          position: 'absolute',
          left: 84,
          top: 66,
          fontSize: 13,
          fontWeight: 700,
          lineHeight: 1,
          letterSpacing: '0.22em',
        }}
      >
        PALM POKER
      </div>
      <button
        type="button"
        onClick={onContinue}
        disabled={busy}
        style={{
          position: 'absolute',
          right: 24,
          top: 52,
          minHeight: 44,
          padding: '0 0 0 12px',
          display: 'flex',
          alignItems: 'center',
          fontSize: 15,
          color: 'var(--muted)',
        }}
      >
        {busy ? '接続しています…' : 'ログイン'}
      </button>

      <TableCard
        hero
        title="卓に入る"
        sub="QR か 4 文字のコード"
        top={226}
        height={184}
        onPress={onJoin}
      />
      <TableCard
        title="卓を開く"
        sub="友達に QR を見せる"
        trailing="パスキー"
        top={430}
        height={118}
        onPress={() => setNeedsAccount(true)}
      />

      {(needsAccount || error !== null) && (
        <div
          style={{
            position: 'absolute',
            left: 24,
            right: 24,
            top: y(568),
            textAlign: 'center',
            fontSize: 12,
            lineHeight: 1.6,
            color: error === null ? 'var(--muted)' : 'var(--acc)',
          }}
        >
          {error ?? '卓を開くには、パスキーで続けてください'}
        </div>
      )}

      <InstallBar />
    </div>
  )
}
