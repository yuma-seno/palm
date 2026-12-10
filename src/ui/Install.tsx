import { useState, useSyncExternalStore, type CSSProperties } from 'react'
import {
  dismissInstall,
  installSnapshot,
  promptInstall,
  subscribeInstall,
} from '../install'
import { y } from './design'
import { Felt } from './Felt'
import { Pill } from './Pill'

/**
 * The install offer at the foot of Home (issue #2). It is rendered here and
 * nowhere else, so a table cannot show it: the offer belongs to the moment
 * someone is back from a game and has a reason to keep the app around.
 *
 * The browser's prompt is used when Chrome has given us one. iOS has no such
 * event, so the row opens the steps instead, ending in the share sheet — the
 * only place iOS installs from, and one it opens solely from a tap.
 */
export function InstallPrompt() {
  const state = useSyncExternalStore(subscribeInstall, installSnapshot)
  const [sheet, setSheet] = useState(false)

  // Nothing at all: installed, not played yet, or closed for the week. Someone
  // who has just added the app should not open it to a message telling them to.
  if (state === 'none') return null

  if (state === 'ios') {
    return (
      <>
        <InstallRow onPress={() => setSheet(true)} />
        {sheet && (
          <ShareSheet
            onClose={() => {
              dismissInstall()
              setSheet(false)
            }}
          />
        )}
      </>
    )
  }

  if (state === 'prompt') {
    return <InstallRow onPress={() => void promptInstall()} />
  }

  return <div style={hint}>ホーム画面に追加すると、アプリとして開けます</div>
}

/** The line Home already carried, promoted to a tap when there is something to do. */
function InstallRow({ onPress }: { onPress: () => void }) {
  return (
    <button
      type="button"
      onClick={onPress}
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        top: y(782),
        textAlign: 'center',
        fontSize: 13,
        letterSpacing: '0.03em',
        color: 'var(--brass)',
      }}
    >
      <span style={{ borderBottom: '1px solid rgba(224,174,85,0.4)', paddingBottom: 5 }}>
        ホーム画面に追加
      </span>
    </button>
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
        background: 'var(--felt-900)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '0 28px',
        textAlign: 'center',
      }}
    >
      <Felt />
      {/* The felt layers are placed out of flow, so they paint above static
          content; the dialog's own children need a placed box to sit on top. */}
      <div
        style={{
          position: 'relative',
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

        <div style={{ marginTop: 24, fontSize: 13, lineHeight: 1.9, color: 'var(--ivory-64)' }}>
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
            color: 'var(--ivory-50)',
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
      <circle cx={150} cy={40} r={32} fill="rgba(224,174,85,0.07)" />
      <g stroke="var(--brass)" strokeWidth={2.2} fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d="M150 54 V20" />
        <path d="M141 29 L150 20 L159 29" />
        <path d="M134 42 v14 a5 5 0 0 0 5 5 h22 a5 5 0 0 0 5-5 V42" />
      </g>
      <text x={150} y={92} textAnchor="middle" fontSize={11} letterSpacing="0.08em" fill="var(--ivory-64)">
        共有
      </text>

      {/* The sheet is below the fold; this is the scroll that reaches it. */}
      <g stroke="rgba(224,174,85,0.5)" strokeWidth={1.5} fill="none" strokeLinecap="round">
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
        fill="var(--felt-700)"
        stroke="rgba(242,237,223,0.14)"
      />
      <rect x={140} y={152} width={20} height={4} rx={2} fill="rgba(242,237,223,0.2)" />
      <rect x={50} y={166} width={200} height={8} rx={4} fill="rgba(242,237,223,0.08)" />
      <rect x={50} y={182} width={150} height={8} rx={4} fill="rgba(242,237,223,0.06)" />

      <rect
        x={44}
        y={198}
        width={212}
        height={46}
        rx={10}
        fill="rgba(224,174,85,0.12)"
        stroke="rgba(224,174,85,0.55)"
      />
      <g stroke="var(--brass)" strokeWidth={1.8} fill="none" strokeLinecap="round">
        <rect x={58} y={210} width={20} height={20} rx={5} />
        <path d="M68 214 v12 M62 220 h12" />
      </g>
      <text x={90} y={225} fontSize={13.5} fill="var(--ivory)" textAnchor="start">
        ホーム画面に追加
      </text>
    </svg>
  )
}

/** The untouched hint: same place, same weight as before the offer existed. */
const hint: CSSProperties = {
  position: 'absolute',
  left: 0,
  right: 0,
  top: y(786),
  textAlign: 'center',
  fontSize: 11,
  letterSpacing: '0.02em',
  color: 'var(--ivory-50)',
}
