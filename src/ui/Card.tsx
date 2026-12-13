import { useId } from 'react'
import { rankLabel } from '../../game/cards'
import type { Suit } from '../game'

/** The design's suit outlines (lib.py), drawn in a 100x100 box. */
const PATHS: Record<Exclude<Suit, 'c'>, string> = {
  s: 'M50 8 C46 34 17 47 17 64 c0 11 8 19 18 19 3 0 6-1 8-3 l-5 16 h24 l-5-16 c2 2 5 3 8 3 10 0 18-8 18-19 0-17-29-30-33-56Z',
  h: 'M50 92 C20 69 8 53 8 35 8 20 19 9 32 9 c9 0 15 4 18 11 3-7 9-11 18-11 13 0 24 11 24 26 0 18-12 34-42 57Z',
  d: 'M50 6 L87 50 L50 94 L13 50Z',
}

const RED = 'var(--red)'
const INK = '#101013'

/** A card's height for its width: 1.44, the shape every card is drawn at. */
export const cardHeight = (width: number) => width * 1.44

export function SuitPath({ suit, size }: { suit: Suit; size: number }) {
  // The pip sprite is drawn at 100 and scaled into place by the caller, so a
  // card at 32px and one at 118px read the same.
  return (
    <g transform={`scale(${size / 100})`} fill={suit === 'h' || suit === 'd' ? RED : INK}>
      {suit === 'c' ? (
        <g>
          <circle cx="50" cy="31" r="17" />
          <circle cx="27" cy="60" r="17" />
          <circle cx="73" cy="60" r="17" />
          <path d="M42 62 l-6 32 h28 l-6-32 z" />
        </g>
      ) : (
        <path d={PATHS[suit]} />
      )}
    </g>
  )
}

/** The mark: a card with its corner turned up (spec §3.7). */
export function CardMark({
  size,
  card = '#f4f4f2',
  fold = 'var(--acc)',
  pip = INK,
  showPip = true,
}: {
  size: number
  card?: string
  fold?: string
  pip?: string
  showPip?: boolean
}) {
  return (
    <svg width={size} height={size} viewBox="-4 5 100 100" aria-hidden="true">
      <path
        d="M12 22 a12 12 0 0 1 12 -12 h32 l24 24 v54 a12 12 0 0 1 -12 12 h-44 a12 12 0 0 1 -12 -12 Z"
        fill={card}
      />
      <path d="M56 10 l24 24 h-14 a10 10 0 0 1 -10 -10 Z" fill={fold} />
      {showPip && (
        // The card's box is 12..80 × 10..100, centre (46 55); the spade's own
        // box is 17..83 × 8..96, centre (50 52). This transform puts the one
        // centre on the other, as designs/111's icon places it. Placed by eye,
        // the pip sat 9 units low and 2 right.
        <g transform="translate(29 37.32) scale(0.34)">
          <path d={PATHS.s} fill={pip} />
        </g>
      )}
    </svg>
  )
}

/**
 * The face: warm white, and the card named where the thumb leaves it — rank and
 * pip in the bottom-right corner, in the suit's own colour (designs/111). The
 * top-left index of a card dealt by a person is not there: this one is read
 * under a thumb, and one index is enough at any size.
 */
export function CardFace({ rank, suit, width }: { rank: number; suit: Suit; width: number }) {
  const label = rankLabel(rank)
  const h = cardHeight(width)
  const r = width * 0.11
  const size = label.length === 1 ? width * 0.36 : width * 0.28
  const pip = width * 0.21
  const red = suit === 'h' || suit === 'd'
  return (
    <svg width={width} height={h} viewBox={`0 0 ${width} ${h}`} aria-hidden="true">
      <rect width={width} height={h} rx={r} fill="var(--fg)" />
      <text
        x={width * 0.82}
        y={h * 0.78}
        textAnchor="end"
        fontSize={size}
        fontWeight={500}
        letterSpacing="-0.02em"
        fill={red ? RED : INK}
      >
        {label}
      </text>
      <g transform={`translate(${width * 0.78 - pip / 2} ${h * 0.82})`}>
        <SuitPath suit={suit} size={pip} />
      </g>
    </svg>
  )
}

/**
 * The back: near-black, a double white rule, the mark at 40% at 42% strength.
 * Busier than this and the back starts competing with the face it hides.
 */
export function CardBack({ width, dim = 1 }: { width: number; dim?: number }) {
  const id = useId().replace(/:/g, '')
  const h = cardHeight(width)
  const r = width * 0.1
  const i = width * 0.085
  const j = i + width * 0.055
  return (
    <svg width={width} height={h} viewBox={`0 0 ${width} ${h}`} opacity={dim} aria-hidden="true">
      <defs>
        <pattern id={`weave-${id}`} width="6" height="6" patternUnits="userSpaceOnUse">
          <path d="M0 6 L6 0" stroke="#FFFFFF" strokeOpacity="0.022" strokeWidth="1" />
          <path d="M0 0 L6 6" stroke="#000000" strokeOpacity="0.1" strokeWidth="1" />
        </pattern>
        <linearGradient id={`sheen-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.1" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width={width} height={h} rx={r} fill="var(--bg-700)" />
      <rect width={width} height={h} rx={r} fill={`url(#weave-${id})`} />
      <rect
        x={i}
        y={i}
        width={width - 2 * i}
        height={h - 2 * i}
        rx={r * 0.6}
        fill="none"
        stroke="var(--fg)"
        strokeOpacity={0.3}
      />
      <rect
        x={j}
        y={j}
        width={width - 2 * j}
        height={h - 2 * j}
        rx={r * 0.45}
        fill="none"
        stroke="var(--fg)"
        strokeOpacity={0.12}
      />
      <g transform={`translate(${width / 2} ${h / 2}) scale(${(width * 0.4) / 100}) translate(-50 -50)`}>
        <g opacity={0.42}>
          <path
            d="M12 22 a12 12 0 0 1 12 -12 h32 l24 24 v54 a12 12 0 0 1 -12 12 h-44 a12 12 0 0 1 -12 -12 Z"
            fill="var(--fg)"
          />
          <path d="M56 10 l24 24 h-14 a10 10 0 0 1 -10 -10 Z" fill="var(--fg)" />
        </g>
      </g>
      <rect width={width} height={h} rx={r} fill={`url(#sheen-${id})`} />
    </svg>
  )
}
