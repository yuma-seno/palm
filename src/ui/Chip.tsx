/**
 * A stack of chips seen from three-quarters above (lib.py): the side of the
 * stack, then each chip's face, then the top one with its rim spots. Height in
 * the screen is how a stack says how much is in it.
 */

/** The four denominations, each a colour and a rim spot colour. */
export const DENOM = {
  25: { base: '#2f6b4f', spot: '#cfe3d2' },
  100: { base: '#3b433f', spot: '#d3d8ce' },
  500: { base: '#b98c41', spot: '#fbf1d8' },
  1000: { base: '#8c3a34', spot: '#f0d9cf' },
} as const

export type Denom = keyof typeof DENOM

export function ChipStack({
  denom,
  count,
  width,
}: {
  denom: Denom
  count: number
  width: number
}) {
  const { base, spot } = DENOM[denom]
  const r = width / 2
  const ry = width * 0.3
  const gap = width * 0.2
  const top = -(count - 1) * gap
  const h = -top + ry * 2
  const spots = Array.from({ length: 6 }, (_, i) => {
    const a = ((30 + i * 60) * Math.PI) / 180
    return { cx: r * 0.62 * Math.cos(a), cy: r * 0.62 * Math.sin(a) }
  })

  return (
    <svg
      width={width}
      height={h}
      viewBox={`${-r} ${top - ry} ${width} ${h}`}
      overflow="visible"
      aria-hidden="true"
    >
      <ellipse cx={0} cy={ry * 0.7} rx={r * 1.06} ry={ry * 0.8} fill="#000000" fillOpacity={0.42} />
      <rect x={-r} y={top} width={width} height={-top} fill={base} />
      <rect x={-r} y={top} width={width * 0.3} height={-top} fill="#000000" fillOpacity={0.22} />
      <rect x={r * 0.42} y={top} width={width * 0.58} height={-top} fill="#FFFFFF" fillOpacity={0.1} />
      <ellipse cx={0} cy={0} rx={r} ry={ry} fill={base} />
      <ellipse cx={0} cy={0} rx={r} ry={ry} fill="#000000" fillOpacity={0.28} />
      {Array.from({ length: count - 1 }, (_, k) => {
        const cy = -(k + 1) * gap
        return (
          <g key={k}>
            <ellipse cx={0} cy={cy} rx={r} ry={ry} fill={base} />
            <path
              d={`M${-r} ${cy} a${r} ${ry} 0 0 0 ${width} 0`}
              fill="none"
              stroke="#000000"
              strokeOpacity={0.3}
            />
            <path
              d={`M${-r} ${cy} a${r} ${ry} 0 0 1 ${width} 0`}
              fill="none"
              stroke="#FFFFFF"
              strokeOpacity={0.07}
            />
          </g>
        )
      })}
      <ellipse cx={0} cy={top} rx={r} ry={ry} fill={base} />
      {spots.map((s, i) => (
        <ellipse
          key={i}
          cx={s.cx}
          cy={top + s.cy}
          rx={width * 0.085}
          ry={width * 0.055}
          fill={spot}
          fillOpacity={0.9}
        />
      ))}
      <ellipse cx={0} cy={top} rx={r * 0.46} ry={ry * 0.46} fill="none" stroke="#000000" strokeOpacity={0.22} />
      <ellipse cx={0} cy={top} rx={r} ry={ry} fill="none" stroke="#FFFFFF" strokeOpacity={0.12} />
    </svg>
  )
}

/** How tall a stack of `count` chips at `width` draws, so layouts can reserve it. */
export const stackHeight = (width: number, count: number) => (count - 1) * width * 0.2 + width * 0.6
