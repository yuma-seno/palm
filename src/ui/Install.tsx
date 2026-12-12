import { useState, useSyncExternalStore } from 'react'
import {
  dismissInstall,
  installSnapshot,
  promptInstall,
  subscribeInstall,
} from '../install'
import { CardMark } from './Card'
import { Pill } from './Pill'

/** The bar's height, as palm-home draws it. The home column keeps this clear. */
export const INSTALL_BAR_H = 68

/**
 * The install offer at the foot of both home screens (palm-home): a bar with the
 * app's own mark, the words, the one button, and a way to close it. It is
 * rendered here and nowhere else, so a table cannot show it: the offer belongs
 * to the moment someone is choosing between the app and the browser tab.
 *
 * It is pinned to the foot rather than placed at the design's y, which only
 * holds on an 844 screen: the bar has a height, so a proportional top has it
 * riding up into the last card as the screen gets shorter. The 2 is the gap the
 * mock-up leaves between the bar and the home indicator; on 844 with a 34 inset
 * this puts the bar's top edge on the design's own 740.
 *
 * The browser's prompt is used when Chrome has given us one. iOS has no such
 * event, so the button opens the steps instead, ending in the share sheet — the
 * only place iOS installs from, and one it opens solely from a tap.
 */
export function InstallBar() {
  const state = useSyncExternalStore(subscribeInstall, installSnapshot)
  const [steps, setSteps] = useState(false)

  if (state === 'none') return null

  return (
    <>
      <div
        style={{
          position: 'absolute',
          left: 24,
          right: 24,
          bottom: 'calc(var(--safe-bottom) + 2px)',
          height: INSTALL_BAR_H,
          borderRadius: 22,
          background: 'var(--bg-800)',
          boxShadow: 'inset 0 0 0 1px rgba(246,244,238,0.10)',
        }}
      >
        <div style={{ position: 'absolute', left: 14, top: 20 }}>
          <CardMark size={26} />
        </div>
        <div
          style={{
            position: 'absolute',
            left: 54,
            top: 29,
            fontSize: 14,
            fontWeight: 500,
            lineHeight: 1,
          }}
        >
          ホーム画面に追加
        </div>
        {/* Both of these sit against the bar's right edge rather than at the
            design's x: the bar itself is inset 24 either side, so a narrow
            screen has less room inside it, and a fixed left would push the ×
            out through the rounded corner. */}
        <button
          type="button"
          onClick={() => (state === 'prompt' ? void promptInstall() : setSteps(true))}
          style={{
            position: 'absolute',
            right: 56,
            top: 15,
            width: 62,
            height: 38,
            borderRadius: 19,
            background: 'var(--fg)',
            color: 'var(--ink-on-paper)',
            fontSize: 14,
            fontWeight: 600,
            letterSpacing: '0.02em',
          }}
        >
          追加
        </button>
        <button
          type="button"
          onClick={() => dismissInstall()}
          aria-label="閉じる"
          style={{
            position: 'absolute',
            right: 2,
            top: 9,
            width: 44,
            height: 44,
            padding: 10,
          }}
        >
          <svg width={24} height={24} viewBox="0 0 24 24" aria-hidden="true">
            <g stroke="var(--fg-50)" strokeWidth={1.5} strokeLinecap="round">
              <path d="M10 10 L20 20" />
              <path d="M20 10 L10 20" />
            </g>
          </svg>
        </button>
      </div>
      {steps && (
        <ShareSheet
          onClose={() => {
            dismissInstall()
            setSteps(false)
          }}
        />
      )}
    </>
  )
}

function ShareSheet({ onClose }: { onClose: () => void }) {
  // Where the share sheet does not exist the steps still read, without a
  // button that would do nothing.
  const canShare = typeof (navigator as { share?: unknown }).share === 'function'

  const share = () => {
    navigator
      .share({ title: 'Palm Poker', url: window.location.origin })
      .catch(() => undefined)
    // What happens in the sheet is the platform's; the offer has been read.
    onClose()
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ホーム画面に追加"
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 1,
        background: 'var(--bg-950)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '0 28px',
        textAlign: 'center',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          width: '100%',
        }}
      >
        <div style={{ fontSize: 17, letterSpacing: '0.04em' }}>ホーム画面に追加</div>

        <div style={{ marginTop: 22 }}>
          <ShareDiagram />
        </div>

        <div style={{ marginTop: 24, fontSize: 13, lineHeight: 1.9, color: 'var(--fg-64)' }}>
          共有をタップして、下へスクロール。
          <br />
          「ホーム画面に追加」を選びます。
        </div>

        {canShare && (
          <Pill
            onPress={share}
            style={{ position: 'static', width: '100%', maxWidth: 280, height: 54, marginTop: 28 }}
          >
            共有を開く
          </Pill>
        )}

        <button
          type="button"
          onClick={onClose}
          style={{
            marginTop: 20,
            fontSize: 13,
            letterSpacing: '0.04em',
            color: 'var(--fg-50)',
          }}
        >
          あとで
        </button>
      </div>
    </div>
  )
}

/**
 * The two taps iOS asks for: the share icon in Safari, then the row the sheet
 * hides below the fold. Drawn rather than captured so it follows the palette.
 */
function ShareDiagram() {
  return (
    <svg width="100%" viewBox="0 0 300 272" style={{ display: 'block', maxWidth: 300 }} aria-hidden="true">
      <circle cx={150} cy={40} r={32} fill="rgba(246,244,238,0.07)" />
      <g stroke="var(--fg)" strokeWidth={2.2} fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d="M150 54 V20" />
        <path d="M141 29 L150 20 L159 29" />
        <path d="M134 42 v14 a5 5 0 0 0 5 5 h22 a5 5 0 0 0 5-5 V42" />
      </g>
      <text x={150} y={92} textAnchor="middle" fontSize={11} letterSpacing="0.08em" fill="var(--fg-64)">
        共有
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
        ホーム画面に追加
      </text>
    </svg>
  )
}
