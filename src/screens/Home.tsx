import { x, y } from '../ui/design'
import { CardMark } from '../ui/Card'
import { Felt } from '../ui/Felt'
import { Pill } from '../ui/Pill'

/**
 * 01 — the home. One operation: a passkey. Registered and signing in are the
 * same gesture, so the screen is one button (spec §4).
 *
 * Signed in, the same screen offers the two ways into a room. The design does
 * not draw that state; the button and the text link are its own vocabulary.
 */
export function Home({
  displayName,
  busy,
  error,
  onContinue,
  onCreate,
  onScan,
}: {
  displayName: string | null
  busy: boolean
  error: string | null
  onContinue: () => void
  onCreate: () => void
  onScan: () => void
}) {
  const signedIn = displayName !== null
  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent)
  return (
    <div className="screen">
      <Felt />

      <div
        style={{
          position: 'absolute',
          left: x(195),
          top: y(300),
          width: 156,
          height: 156,
          marginLeft: -78,
          marginTop: -78,
          borderRadius: '50%',
          background: 'rgba(224,174,85,0.05)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: x(195),
          top: y(300),
          marginLeft: -62,
          marginTop: -62,
        }}
      >
        <CardMark size={124} />
      </div>

      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(432),
          textAlign: 'center',
          fontSize: 13,
          fontWeight: 600,
          letterSpacing: '0.34em',
          textIndent: '0.34em',
        }}
      >
        PALM POKER
      </div>
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(464),
          textAlign: 'center',
          fontSize: 15,
          letterSpacing: '0.02em',
          color: 'var(--ivory-64)',
        }}
      >
        スマホを伏せて、卓を囲む
      </div>

      {signedIn ? (
        <>
          <Pill onPress={onCreate} style={{ top: y(606) }}>
            ルームを作る
          </Pill>
          <button
            type="button"
            onClick={onScan}
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: y(694),
              textAlign: 'center',
              fontSize: 12,
              letterSpacing: '0.03em',
              color: 'var(--ivory-50)',
            }}
          >
            QR を読み取る
          </button>
        </>
      ) : (
        <>
          <Pill onPress={onContinue} style={{ top: y(606) }}>
            {busy ? '待っています…' : 'パスキーで続ける'}
          </Pill>
          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: y(694),
              textAlign: 'center',
              fontSize: 12,
              letterSpacing: '0.03em',
              color: 'var(--ivory-50)',
            }}
          >
            {error ?? '指紋か顔で、すぐ入れます'}
          </div>
        </>
      )}

      <div
        style={{
          position: 'absolute',
          left: 24,
          right: 24,
          top: y(754),
          height: 1,
          background: 'rgba(242,237,223,0.08)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(786),
          textAlign: 'center',
          fontSize: 11,
          letterSpacing: '0.02em',
          color: 'var(--ivory-50)',
        }}
      >
        {isIos
          ? '共有メニューの「ホーム画面に追加」から'
          : 'ホーム画面に追加すると、アプリとして開けます'}
      </div>
    </div>
  )
}
