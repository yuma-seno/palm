import type { CSSProperties, ReactNode } from 'react'
import { y } from './design'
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
  const base: CSSProperties = {
    position: 'absolute',
    left: 24,
    right: 24,
    top: y(top),
    height,
    display: 'block',
    textAlign: 'left',
  }
  if (hero) {
    return (
      <button
        type="button"
        onClick={onPress}
        style={{ ...base, borderRadius: 30, background: 'var(--fg)' }}
      >
        <div
          style={{
            position: 'absolute',
            left: 24,
            top: 66,
            fontSize: 38,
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
            left: 24,
            top: 120,
            fontSize: 15,
            lineHeight: 1,
            color: 'var(--sub-on-paper)',
          }}
        >
          {sub}
        </div>
        {/* Right-anchored 88 of the card's 342. Below a 340-wide screen the
            glyph meets the title; the type stays 38 rather than shrinking with
            the screen (design.ts: fonts are px), because 360 is the narrowest
            phone the app draws for. */}
        <div style={{ position: 'absolute', right: 26, top: 62 }}>
          <QrGlyph size={88} />
        </div>
      </button>
    )
  }
  return (
    <button
      type="button"
      onClick={onPress}
      style={{ ...base, borderRadius: 26, background: 'var(--bg-800)' }}
    >
      <div
        style={{
          position: 'absolute',
          left: 24,
          top: 34,
          fontSize: 26,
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
          left: 24,
          top: 77,
          fontSize: 14,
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
            right: 28,
            top: 34,
            height: 34,
            padding: '0 16px',
            display: 'flex',
            alignItems: 'center',
            borderRadius: 17,
            background: 'var(--bg-700)',
            fontSize: 12,
            color: 'var(--muted)',
          }}
        >
          {trailing}
        </div>
      )}
    </button>
  )
}
