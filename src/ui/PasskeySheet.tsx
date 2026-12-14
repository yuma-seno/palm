import { useTranslation } from 'react-i18next'
import { u, t } from './design'
import { useId } from 'react'
import { motion } from 'motion/react'
import { useSheetDismiss } from './useSheetDismiss'
import i18next from 'i18next'
import { narrowLanguage, type Language } from '../i18n/languages'

/**
 * Where a passkey is explained: Google's own account of it, in the reader's
 * language.
 *
 * The words are theirs. A description of a passkey written here would be a
 * second copy of something the platform already explains, in a place nobody
 * looks when it changes. Google serves the page under a fixed set of locale
 * codes, so the reader's own is mapped onto the nearest one served — `ja` has
 * its own, every other language this app speaks falls to English.
 */
const HELP_URLS = {
  ja: 'https://safety.google/intl/ja_ALL/safety/authentication/passkey/',
} as const satisfies Partial<Record<Language, string>>
const HELP_URL_DEFAULT = 'https://safety.google/intl/en_ALL/safety/authentication/passkey/'

/** The help page for the language the app is speaking right now. */
export function passkeyHelpUrl(language: string): string {
  const narrowed = narrowLanguage(language)
  return (narrowed && narrowed in HELP_URLS ? HELP_URLS[narrowed] : HELP_URL_DEFAULT)
}

/**
 * The row's press: a tab of the browser's own, not a route this app pushes.
 *
 * The page is another origin, so the way back is the browser's — an app
 * navigation would put a page the app does not own on its back button. The
 * named tab with `noopener,noreferrer` keeps that page from holding the opener.
 */
export function openPasskeyHelp(language: string): void {
  window.open(passkeyHelpUrl(language), '_blank', 'noopener,noreferrer')
}

/**
 * What opening a table asks for, on the one screen that cannot yet do it
 * (designs/111, palm-home-passkey).
 *
 * A sheet from the bottom, on the same ground and with the same rise as the
 * raise and the definition sheets: a press on opening a table used to be answered
 * by a line of small print under the cards, which named the requirement without
 * saying what it would do. The two lines here say what a passkey buys — this
 * device opens tables, and a friend only reads the QR — before the tap that
 * makes one.
 *
 * "What a passkey is" is the design's row between the words and the button, and it
 * is the way out of the sheet rather than a way on: it opens Google's page in a
 * browser, and the sheet is still here when that tab is closed. The line under
 * it says so, since a chevron alone cannot say a press leaves the app.
 *
 * "Continue with a passkey" is the sign-in the header offers, so it takes the same
 * way on (the whole sheet closes first: the passkey prompt is the platform's own,
 * and the sheet has said what it was for). "Later" is the same close as the bars
 * and sheets elsewhere.
 */
export function PasskeySheet({
  onContinue,
  onClose,
}: {
  onContinue: () => void
  onClose: () => void
}) {
  const { t: tr } = useTranslation()
  const { still, sheet, handle } = useSheetDismiss(onClose)
  const help = useId()

  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 2 }}>
      <button
        type="button"
        onClick={onClose}
        aria-label={tr('common.close')}
        style={{ position: 'absolute', inset: 0, background: 'var(--bg-950)', opacity: 0.62 }}
      />
      <motion.div
        {...sheet}
        role="dialog"
        aria-modal="true"
        aria-label={tr('passkey.title')}
        initial={{ y: still ? '0%' : '100%' }}
        animate={{ y: '0%' }}
        transition={{ duration: still ? 0 : 0.24, ease: [0.2, 0, 0, 1] }}
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          padding: `${u(16)} ${u(28)} calc(var(--safe-bottom) + ${u(8)})`,
          background: 'var(--bg-800)',
          borderRadius: `${u(28)} ${u(28)} 0 0`,
          boxShadow: '0 -1px 0 rgba(246, 244, 238, 0.06)',
        }}
      >
        {/* The handle, and over it the strip the thumb catches it by: the bar is
            4px, and a 4px target is not one. The bar answers nothing itself, so
            the whole strip is the same target. */}
        <div {...handle} />
        <div
          style={{
            width: u(40),
            height: u(4),
            margin: '0 auto',
            borderRadius: u(2),
            background: 'var(--fg)',
            opacity: 0.16,
            pointerEvents: 'none',
          }}
        />
        <div style={{ marginTop: u(38), fontSize: t(22), fontWeight: 600, lineHeight: 1.32 }}>
          {tr('passkey.title')}
        </div>
        <div
          style={{
            marginTop: u(16),
            fontSize: t(14),
            lineHeight: t(28),
            color: 'rgba(246, 244, 238, 0.8)',
          }}
        >
          {tr('passkey.body')}
          <br />
          {tr('passkey.bodyNext')}
        </div>
        <button
          type="button"
          onClick={() => openPasskeyHelp(i18next.language)}
          aria-describedby={help}
          style={{
            marginTop: u(24),
            width: '100%',
            height: u(56),
            padding: `0 ${u(16)} 0 ${u(18)}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderRadius: u(28),
            background: 'var(--bg-700)',
            fontSize: t(14),
            fontWeight: 500,
            color: 'var(--muted)',
          }}
        >
          {tr('passkey.what')}
          {/* The design's own mark. It says nothing a reader needs read out: the
              row is a button, and the caption under it says where it goes. */}
          <span aria-hidden="true" style={{ fontSize: t(18), lineHeight: 1 }}>
            ›
          </span>
        </button>
        <div id={help} style={{ marginTop: u(8), fontSize: t(12), lineHeight: 1.5, color: 'var(--muted)' }}>
          {tr('passkey.help')}
        </div>
        <button
          type="button"
          onClick={onContinue}
          style={{
            marginTop: u(24),
            width: '100%',
            height: u(56),
            borderRadius: u(28),
            background: 'var(--fg)',
            color: 'var(--ink-on-paper)',
            fontSize: t(17),
            fontWeight: 600,
          }}
        >
          {tr('passkey.continue')}
        </button>
        <button
          type="button"
          onClick={onClose}
          style={{ marginTop: u(8), width: '100%', height: u(44), fontSize: t(14), color: 'var(--muted)' }}
        >
          {tr('common.later')}
        </button>
      </motion.div>
    </div>
  )
}
