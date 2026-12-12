import { useUnit } from '../ui/Stage'
import { x, y, u, t } from '../ui/design'
import { CardMark } from '../ui/Card'

/**
 * The lockup the invitation after a hand opens with: the mark in its glow and
 * the wordmark under it, at the numbers design 01 draws them with.
 */
export function Brand() {
  const unit = useUnit()
  return (
    <>
      <div
        style={{
          position: 'absolute',
          left: x(195),
          top: y(300),
          width: u(156),
          height: u(156),
          marginLeft: u(-78),
          marginTop: u(-78),
          borderRadius: '50%',
          background: 'rgba(241,241,239,0.05)',
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: x(195),
          top: y(300),
          marginLeft: u(-62),
          marginTop: u(-62),
        }}
      >
        <CardMark size={124 * unit} />
      </div>

      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(432),
          textAlign: 'center',
          fontSize: t(13),
          fontWeight: 600,
          letterSpacing: '0.34em',
          textIndent: '0.34em',
        }}
      >
        PALM POKER
      </div>
    </>
  )
}
