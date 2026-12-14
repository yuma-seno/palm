import type { CSSProperties, ReactNode } from 'react'
import { useUnit } from './Stage'
import { y, u, t } from './design'
import { QrGlyph } from './Qr'

/**
 * The two ways into a table, as the home screens draw them (palm-home): the one
 * that leads is a sheet of paper with a code drawn on it, and the one under it
 * is the ground with a word. Which of the two leads is the only thing that
 * changes between a visitor and a signed-in player, so the shape lives here and
 * the order lives on the screen.
 */
export function TableCard({
  hero = false,
  title,
  top,
  height,
  trailing,
  onPress,
}: {
  hero?: boolean
  title: string
  /** Design y of the card's top edge. */
  top: number
  height: number
  /** A label at the card's right edge: what the press will ask for. */
  trailing?: ReactNode
  onPress: () => void
}) {
  const unit = useUnit()
  const base: CSSProperties = {
    position: 'absolute',
    left: u(24),
    right: u(24),
    top: y(top),
    height: u(height),
    display: 'block',
    textAlign: 'left',
  }
  if (hero) {
    return (
      <button
        type="button"
        onClick={onPress}
        style={{ ...base, borderRadius: u(30), background: 'var(--fg)' }}
      >
        {/* The word is the card's middle, as the card under it is. The design
            writes its top at 66, which is a place on the card rather than the
            word's own: a line box carries the caps above its leading, so a word
            placed by its box's top sits high in a card this tall. The box is the
            card's height and the line is centred in it, so the word is the card's
            middle whatever the frame draws the card at. */}
        <div
          style={{
            position: 'absolute',
            left: u(24),
            top: 0,
            bottom: 0,
            display: 'flex',
            alignItems: 'center',
            fontSize: t(38),
            fontWeight: 600,
            lineHeight: 1,
            letterSpacing: '-0.01em',
            color: 'var(--ink-on-paper)',
          }}
        >
          {title}
        </div>
        {/* Right-anchored 88 of the card's 342, and the title at 38: below the
            design's width both take the frame's share of it (design.ts), so the
            two keep the gap the design draws. At the design's width the gap is
            228 - 152; the 340-wide screen the glyph used to meet the title on
            was a drawing that did not shrink meeting a word that did.

            The glyph is the card's middle too, by the same box as the word: the
            design writes its top at 62, which is a place grown from the shorter
            card the picture was first drawn on and sits 14 below the middle of
            this one (issue #251). */}
        <div
          style={{
            position: 'absolute',
            right: u(26),
            top: 0,
            bottom: 0,
            display: 'flex',
            alignItems: 'center',
          }}
        >
          <QrGlyph size={88 * unit} />
        </div>
      </button>
    )
  }
  return (
    <button
      type="button"
      onClick={onPress}
      style={{ ...base, borderRadius: u(26), background: 'var(--bg-800)' }}
    >
      {/* The word is the card's middle now that the line under it is gone: the
          QR glyph and the passkey badge already say what it would have. */}
      <div
        style={{
          position: 'absolute',
          left: u(24),
          top: u(46),
          fontSize: t(26),
          fontWeight: 600,
          lineHeight: 1,
          letterSpacing: '-0.01em',
        }}
      >
        {title}
      </div>
      {trailing !== undefined && (
        // The label is the card's middle, like the word beside it: the design
        // writes its top at 34, which put its centre eight above the middle of
        // the card it hangs on (issue #251).
        <div
          style={{
            position: 'absolute',
            right: u(28),
            top: 0,
            bottom: 0,
            display: 'flex',
            alignItems: 'center',
          }}
        >
          <div
            style={{
              height: u(34),
              padding: `0 ${u(16)}`,
              display: 'flex',
              alignItems: 'center',
              borderRadius: u(17),
              background: 'var(--bg-700)',
              fontSize: t(12),
              color: 'var(--muted)',
            }}
          >
            {trailing}
          </div>
        </div>
      )}
    </button>
  )
}
