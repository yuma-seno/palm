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
  sub,
  top,
  height,
  trailing,
  onPress,
}: {
  hero?: boolean
  title: string
  sub: string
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
        <div
          style={{
            position: 'absolute',
            left: u(24),
            top: u(66),
            fontSize: t(38),
            fontWeight: 600,
            lineHeight: 1,
            letterSpacing: '-0.01em',
            color: 'var(--ink-on-paper)',
          }}
        >
          {title}
        </div>
        <div
          style={{
            position: 'absolute',
            left: u(24),
            top: u(120),
            fontSize: t(15),
            lineHeight: 1,
            color: 'var(--sub-on-paper)',
          }}
        >
          {sub}
        </div>
        {/* Right-anchored 88 of the card's 342, and the title at 38: below the
            design's width both take the frame's share of it (design.ts), so the
            two keep the gap the design draws. At the design's width the gap is
            228 - 152; the 340-wide screen the glyph used to meet the title on
            was a drawing that did not shrink meeting a word that did. */}
        <div style={{ position: 'absolute', right: u(26), top: u(62) }}>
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
      <div
        style={{
          position: 'absolute',
          left: u(24),
          top: u(34),
          fontSize: t(26),
          fontWeight: 600,
          lineHeight: 1,
          letterSpacing: '-0.01em',
        }}
      >
        {title}
      </div>
      <div
        style={{
          position: 'absolute',
          left: u(24),
          top: u(77),
          fontSize: t(14),
          lineHeight: 1,
          color: 'var(--muted)',
        }}
      >
        {sub}
      </div>
      {trailing !== undefined && (
        <div
          style={{
            position: 'absolute',
            right: u(28),
            top: u(34),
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
      )}
    </button>
  )
}
