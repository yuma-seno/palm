import { useState } from 'react'
import { Pill } from '../ui/Pill'
import { x, y, u, t } from '../ui/design'
import type { RoomMode } from '../game'

/**
 * The two ways a table is run, in the order designs/142 §4 puts them: the phone
 * -only room first, because it is the one that needs nothing but the phones in
 * everyone's hands, and the room with a dealer's screen under it.
 *
 * The two lines under the choices are the whole of the difference, and the
 * dealerless one says nothing about a screen that room does not have: a player
 * who picks it is never told to open one.
 */
const MODES: { mode: RoomMode; title: string; sub: string; says: [string, string] }[] = [
  {
    mode: 'dealerless',
    title: 'ディーラーなしで遊ぶ',
    sub: 'ボードは全員のスマホに出ます',
    says: ['ディーラー画面はありません。', '配る・めくるは自動で進みます。'],
  },
  {
    mode: 'dealer',
    title: 'ディーラー端末を使う',
    sub: 'この端末がボードになります',
    says: ['この端末がディーラー画面になります。', '作ったあと、この端末で開きます。'],
  },
]

/**
 * The choice, in design px: the two cards, the air between them and the lines
 * under them, their radius. The three are one column of the frame's own height
 * rather than three places on it, because a card is sized from the frame's width
 * and a place on the screen is a share of its height: on a frame squarer than the
 * design's the cards grew into each other and into the words under them.
 */
const OPTION = {
  left: 24,
  width: 342,
  height: 104,
  gap: 12,
  note: 26,
  radius: 22,
}

/**
 * The mark on the chosen card, from the card's own edges: its centre is 52 down
 * (the card's middle) and 34 in from the right.
 */
const MARK = { top: 43, right: 25, size: 18 }

/**
 * 02 — making a room (designs/142 §4). The room is what its players play in, and
 * one thing about it cannot be changed after it is made: whether it is run from
 * a dealer's screen or by the phones themselves. So it is asked before the room
 * exists rather than after — by the time there is a code to land on, the answer
 * has to be in the room.
 *
 * The heading, the two cards and the one button are the whole screen: nothing
 * here is a setting a player comes back to, and the table's blinds and seats are
 * the design's own rather than a form.
 *
 * designs/142 §4 heads the screen with the word ルーム. This app has called a room
 * a 卓 since the wording refresh (issue #122), and `copy.test.ts` holds that line,
 * so the heading and the label say 卓 and the button keeps the verb that makes
 * one.
 */
export function Create({
  onCreate,
  onHome,
  busy = false,
  error = null,
  initial = 'dealerless',
}: {
  onCreate: (mode: RoomMode) => void
  /** The way out to the top, carried by the title as it is on the 成績 screen. */
  onHome: () => void
  /** The room is being made: the choice is answered and the button says so. */
  busy?: boolean
  error?: string | null
  /** Dev gallery only: open on the dealer's card instead of the recommended one. */
  initial?: RoomMode
}) {
  const [mode, setMode] = useState<RoomMode>(initial)
  const chosen = MODES.find((option) => option.mode === mode) ?? MODES[0]

  return (
    <div className="screen">
      {/* The title is the way back, the way the 成績 screen's is: designs/142 §4
          draws no button for it, and a person is not left with the one button
          that failed — an installed app has no browser back at all. */}
      <button
        type="button"
        onClick={onHome}
        aria-label="トップへ戻る"
        style={{
          position: 'absolute',
          left: x(24),
          top: y(57),
          // A thumb's height, hung from the top: a button centres its content in
          // its box, and the heading's cap has to stay on the design's 57.
          minHeight: u(44),
          display: 'flex',
          alignItems: 'flex-start',
          textAlign: 'left',
          fontSize: t(26),
          fontWeight: 600,
          letterSpacing: '-0.01em',
        }}
      >
        <span className="cap" style={{ display: 'block' }}>
          卓を開く
        </span>
      </button>
      <span
        className="cap"
        style={{
          position: 'absolute',
          left: x(24),
          top: y(110),
          fontSize: t(11),
          fontWeight: 500,
          letterSpacing: '0.12em',
          color: 'var(--muted)',
        }}
      >
        卓のかたち
      </span>

      <div
        style={{
          position: 'absolute',
          left: x(OPTION.left),
          top: y(134),
          width: u(OPTION.width),
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'stretch',
          gap: u(OPTION.gap),
        }}
      >
        {MODES.map((option) => {
          const on = option.mode === mode
          return (
            <button
              key={option.mode}
              type="button"
              onClick={() => setMode(option.mode)}
              aria-pressed={on}
              style={{
                position: 'relative',
                width: '100%',
                height: u(OPTION.height),
                // The two lines hang from the top of the card rather than sitting
                // in its middle: designs/142 draws the title's ink 22 down and the
                // subtitle's 52, which is eleven clear of a centred block.
                padding: `${u(16)} ${u(58)} 0 ${u(24)}`,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-start',
                justifyContent: 'flex-start',
                gap: u(4),
                textAlign: 'left',
                borderRadius: u(OPTION.radius),
                background: 'var(--bg-800)',
                // The chosen card is the paper's edge and nothing else, so picking
                // one is the same weight of change as an answer, not a fill.
                border: `1.5px solid ${on ? 'var(--fg)' : 'transparent'}`,
              }}
            >
              <span
                style={{
                  fontSize: t(19),
                  fontWeight: 600,
                  letterSpacing: '-0.01em',
                  color: on ? 'var(--fg)' : 'var(--muted)',
                }}
              >
                {option.title}
              </span>
              <span style={{ fontSize: t(12), color: 'var(--muted)' }}>{option.sub}</span>
              <span
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  right: u(MARK.right),
                  top: u(MARK.top),
                  width: u(MARK.size),
                  height: u(MARK.size),
                  borderRadius: u(MARK.size / 2),
                  border: `1.5px solid ${on ? 'var(--fg)' : 'var(--fg-50)'}`,
                  display: 'grid',
                  placeItems: 'center',
                }}
              >
                {on && (
                  <span
                    style={{
                      width: u(MARK.size / 2),
                      height: u(MARK.size / 2),
                      borderRadius: u(MARK.size / 4),
                      background: 'var(--fg)',
                    }}
                  />
                )}
              </span>
            </button>
          )
        })}

        {/* What follows from the choice, in two lines: the design keeps the screen
          below the cards empty for exactly this, so the words change in place
          rather than the screen growing a paragraph when one is picked. */}
        <div
          style={{
            marginTop: u(OPTION.note),
            fontSize: t(13),
            lineHeight: t(22),
            color: 'var(--muted)',
          }}
        >
          {chosen.says.map((line) => (
            <div key={line}>{line}</div>
          ))}
        </div>
      </div>

      {error !== null && (
        <div
          style={{
            position: 'absolute',
            left: x(24),
            top: y(650),
            fontSize: t(13),
            color: 'var(--acc)',
          }}
        >
          {error}
        </div>
      )}

      <Pill
        primary
        disabled={busy}
        onPress={() => onCreate(mode)}
        style={{ top: y(700), height: u(60), borderRadius: u(30), fontWeight: 600 }}
      >
        {busy ? '卓を作っています…' : '卓を作る'}
      </Pill>
    </div>
  )
}
