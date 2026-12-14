import { useUnit } from '../ui/Stage'
import { useTranslation } from 'react-i18next'
import { u, t } from '../ui/design'
import { useState } from 'react'
import { CardMark } from '../ui/Card'
import { CardSlot, HomeColumn } from '../ui/HomeColumn'
import { InstallBar } from '../ui/Install'
import { PasskeySheet } from '../ui/PasskeySheet'
import { TableCard } from '../ui/TableCard'

/** The heights palm-home draws the two cards at. The column places them. */
const HERO = 184
const CARD = 118

/** The 44 a button keeps as its tap target, and the header row's own height. */
const TAP = 44

/**
 * Where the header row sits: the mark's centre — design 01 draws it at 40, 27
 * tall — less half the row. The lockup and the way in are the row's two
 * children and are centred in it, so the mark, the word and the button share one
 * centre by construction. A `top` of its own is what put the button 20 below the
 * wordmark once; nothing in the numbers kept the two together.
 */
const HEADER_TOP = 40 + 27 / 2 - TAP / 2

/**
 * 01 — the top without an account (palm-home). The header is the whole of the
 * chrome: the mark, the word, and the one way in. Under it the two ways to a
 * table, the one that needs nothing leading.
 *
 * There is no line under the word any more. A sentence about what the app is
 * says nothing a first-time visitor can act on; the two cards name the two
 * actions, and the bar at the foot names the third.
 *
 * Opening a table is the one card this screen cannot deliver: it is an
 * account's. It answers with the sheet that says what a passkey would do rather
 * than with a line of print under the cards, and the sheet's own way on is the
 * sign-in the header offers.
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
  const { t: tr } = useTranslation()
  const unit = useUnit()
  const [needsAccount, setNeedsAccount] = useState(false)
  return (
    <div className="screen">
      {/* The top of the stack. The column is a full-screen scroll area, and the
          header stands over it rather than inside it, so the cards scroll under
          it instead of carrying it away. */}
      <div style={{ position: 'absolute', left: 0, right: 0, top: 0, zIndex: 1 }}>
        {/* The lockup and the way in are one row: the mark at its left, the
            button at its right. */}
        <div
          style={{
            position: 'absolute',
            left: u(24),
            right: u(24),
            top: u(HEADER_TOP),
            height: u(TAP),
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          {/* The mark and the word are one group, and the word is centred on the
              mark. Placed at a top of its own, the wordmark had to be measured
              against the mark's box and drifted; a flex row gives both the same
              centre. */}
          <div style={{ display: 'flex', alignItems: 'center', gap: u(33) }}>
            <CardMark size={27 * unit} />
            <div style={{ fontSize: t(13), fontWeight: 700, lineHeight: 1, letterSpacing: '0.22em' }}>
              PALM POKER
            </div>
          </div>
          <button
            type="button"
            onClick={onContinue}
            disabled={busy}
            style={{
              minHeight: u(TAP),
              padding: `0 0 0 ${u(12)}`,
              display: 'flex',
              alignItems: 'center',
              fontSize: t(15),
              color: 'var(--muted)',
            }}
          >
            {busy ? tr('common.connecting') : tr('home.signIn')}
          </button>
        </div>
      </div>

      <HomeColumn heights={[HERO, CARD]}>
        <CardSlot height={HERO}>
          <TableCard
            hero
            title={tr('home.join')}
            top={0}
            height={HERO}
            onPress={onJoin}
          />
        </CardSlot>
        <CardSlot height={CARD}>
          <TableCard
            title={tr('home.open')}
            trailing={tr('home.passkey')}
            top={0}
            height={CARD}
            onPress={() => setNeedsAccount(true)}
          />
        </CardSlot>

        {error !== null && (
          <div
            style={{
              margin: `0 ${u(24)}`,
              flexShrink: 0,
              textAlign: 'center',
              fontSize: t(12),
              lineHeight: 1.6,
              color: 'var(--acc)',
            }}
          >
            {error}
          </div>
        )}
      </HomeColumn>

      <InstallBar />

      {needsAccount && (
        <PasskeySheet
          onContinue={() => {
            setNeedsAccount(false)
            onContinue()
          }}
          onClose={() => setNeedsAccount(false)}
        />
      )}
    </div>
  )
}
