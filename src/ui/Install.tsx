import { useUnit } from './Stage'
import { useTranslation } from 'react-i18next'
import { u, t } from './design'
import { useState, useSyncExternalStore } from 'react'
import { installSnapshot, promptInstall, subscribeInstall } from '../install'
import { CardMark } from './Card'

/** The bar's height, as palm-home draws it. The home column keeps this clear. */
export const INSTALL_BAR_H = 68

/**
 * The install offer at the foot of both home screens (palm-home): a bar with the
 * app's own mark, the words, and the one button. It is rendered here and nowhere
 * else, so a table cannot show it: the offer belongs to the moment someone is
 * choosing between the app and the browser tab.
 *
 * It is pinned to the foot rather than placed at the design's y, which only
 * holds on an 844 screen: the bar has a height, so a proportional top has it
 * riding up into the last card as the screen gets shorter. The 2 is the gap the
 * mock-up leaves between the bar and the home indicator; on 844 with a 34 inset
 * this puts the bar's top edge on the design's own 740.
 *
 * The browser's prompt is used when Chrome has given us one. iOS has no such
 * event, so the button opens the steps instead, which end at Safari's own share
 * sheet — the only place iOS installs from.
 */
export function InstallBar() {
  const { t: tr } = useTranslation()
  const unit = useUnit()
  // The same snapshot where there is no browser: the bar is drawn in a test's
  // markup as it is in the app, rather than skipped for having no store.
  const state = useSyncExternalStore(subscribeInstall, installSnapshot, installSnapshot)
  const [steps, setSteps] = useState(false)

  if (state === 'none') return null

  return (
    <>
      <div
        style={{
          position: 'absolute',
          left: u(24),
          right: u(24),
          bottom: `calc(var(--safe-bottom) + ${u(2)})`,
          height: u(INSTALL_BAR_H),
          borderRadius: u(22),
          background: 'var(--bg-800)',
          boxShadow: 'inset 0 0 0 1px rgba(246,244,238,0.10)',
        }}
      >
        <div style={{ position: 'absolute', left: u(14), top: u(20) }}>
          <CardMark size={26 * unit} />
        </div>
        <div
          style={{
            position: 'absolute',
            left: u(54),
            top: u(29),
            fontSize: t(14),
            fontWeight: 500,
            lineHeight: 1,
          }}
        >
          {tr('install.label')}
        </div>
        {/* Against the bar's right edge rather than at the design's x: the bar
            itself is inset 24 either side, so a narrow screen has less room
            inside it, and a fixed left would push the button out through the
            rounded corner. The 14 mirrors the mark's inset on the left. */}
        <button
          type="button"
          onClick={() => (state === 'prompt' ? void promptInstall() : setSteps(true))}
          style={{
            position: 'absolute',
            right: u(14),
            top: u(15),
            width: u(62),
            height: u(38),
            borderRadius: u(19),
            background: 'var(--fg)',
            color: 'var(--ink-on-paper)',
            fontSize: t(14),
            fontWeight: 600,
            letterSpacing: '0.02em',
          }}
        >
          {tr('install.add')}
        </button>
      </div>
      {steps && <ShareSheet onClose={() => setSteps(false)} />}
    </>
  )
}

/**
 * The steps iOS installs by. They are read rather than acted on from here: the
 * row that installs lives in the sheet Safari's own share button raises, and a
 * sheet raised from the page (`navigator.share`) does not carry it, so there is
 * nothing here to press.
 */
export function ShareSheet({ onClose }: { onClose: () => void }) {
  const { t: tr } = useTranslation()
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={tr('install.label')}
      // The steps ask for nothing to be agreed to, so there is no way to refuse
      // them: tapping off the column is the way back to the bar.
      onClick={onClose}
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 1,
        background: 'var(--bg-950)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: `0 ${u(28)}`,
        textAlign: 'center',
      }}
    >
      <div
        onClick={(event) => event.stopPropagation()}
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          width: '100%',
        }}
      >
        <div style={{ fontSize: t(17), letterSpacing: '0.04em' }}>{tr('install.label')}</div>

        <div style={{ marginTop: u(22) }}>
          <ShareDiagram />
        </div>

        <div style={{ marginTop: u(24), fontSize: t(13), lineHeight: 1.9, color: 'var(--fg-64)' }}>
          {tr('install.stepShare')}
          <br />
          {tr('install.stepAdd')}
        </div>

        <div style={{ marginTop: u(18), fontSize: t(12), lineHeight: 1.8, color: 'var(--fg-50)' }}>
          {tr('install.openAsApp')}
        </div>
      </div>
    </div>
  )
}

/**
 * The two taps iOS asks for: the share icon in Safari's toolbar, then the row
 * the sheet hides below the fold. Drawn rather than captured so it follows the
 * palette.
 */
function ShareDiagram() {
  const { t: tr } = useTranslation()
  return (
    <svg width="100%" viewBox="0 0 300 272" style={{ display: 'block', maxWidth: u(300) }} aria-hidden="true">
      <circle cx={150} cy={40} r={32} fill="rgba(246,244,238,0.07)" />
      <g stroke="var(--fg)" strokeWidth={2.2} fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d="M150 54 V20" />
        <path d="M141 29 L150 20 L159 29" />
        <path d="M134 42 v14 a5 5 0 0 0 5 5 h22 a5 5 0 0 0 5-5 V42" />
      </g>
      <text x={150} y={92} textAnchor="middle" fontSize={11} letterSpacing="0.08em" fill="var(--fg-64)">
        {tr('install.share')}
      </text>

      {/* The sheet is below the fold; this is the scroll that reaches it. */}
      <g stroke="rgba(246,244,238,0.5)" strokeWidth={1.5} fill="none" strokeLinecap="round">
        <path d="M150 104 V124" strokeDasharray="1 6" />
        <path d="M144 113 l6 7 l6-7" />
        <path d="M144 121 l6 7 l6-7" />
      </g>

      <rect
        x={34}
        y={144}
        width={232}
        height={118}
        rx={14}
        fill="var(--bg-800)"
        stroke="rgba(246,244,238,0.14)"
      />
      <rect x={140} y={152} width={20} height={4} rx={2} fill="rgba(246,244,238,0.2)" />
      <rect x={50} y={166} width={200} height={8} rx={4} fill="rgba(246,244,238,0.08)" />
      <rect x={50} y={182} width={150} height={8} rx={4} fill="rgba(246,244,238,0.06)" />

      <rect
        x={44}
        y={198}
        width={212}
        height={46}
        rx={10}
        fill="rgba(246,244,238,0.12)"
        stroke="rgba(246,244,238,0.55)"
      />
      <g stroke="var(--fg)" strokeWidth={1.8} fill="none" strokeLinecap="round">
        <rect x={58} y={210} width={20} height={20} rx={5} />
        <path d="M68 214 v12 M62 220 h12" />
      </g>
      <text x={90} y={225} fontSize={13.5} fill="var(--fg)" textAnchor="start">
        {tr('install.label')}
      </text>
    </svg>
  )
}
