import { x, y } from '../ui/design'
import { CardMark } from '../ui/Card'

/**
 * The mark and the wordmark, at the numbers design 01 draws them with. The tops
 * either side of the passkey and the invitation after a hand all open with it,
 * so what they differ in is only what sits under it.
 */
export function Brand() {
  return (
    <>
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
    </>
  )
}
