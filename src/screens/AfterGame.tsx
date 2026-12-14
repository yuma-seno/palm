import { useTranslation } from 'react-i18next'
import { y, u, t } from '../ui/design'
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
  const { t: tr } = useTranslation()
  return (
    <div className="screen">
      <Brand />

      <div
        style={{
          position: 'absolute',
          left: u(24),
          right: u(24),
          top: y(520),
          textAlign: 'center',
          fontSize: t(17),
          letterSpacing: '0.04em',
        }}
      >
        {tr('afterGame.title')}
      </div>
      <div
        style={{
          position: 'absolute',
          left: u(40),
          right: u(40),
          top: y(562),
          textAlign: 'center',
          fontSize: t(13),
          lineHeight: 1.7,
          color: 'var(--fg-64)',
        }}
      >
        {tr('afterGame.body')}
      </div>

      <Pill onPress={onContinue} style={{ top: y(636) }}>
        {busy ? tr('common.waiting') : tr('afterGame.create')}
      </Pill>
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(712),
          textAlign: 'center',
          fontSize: t(11),
          letterSpacing: '0.02em',
          color: 'var(--fg-50)',
        }}
      >
        {error}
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
          fontSize: t(13),
          letterSpacing: '0.04em',
          color: 'var(--fg-50)',
        }}
      >
        {tr('common.later')}
      </button>
    </div>
  )
}
