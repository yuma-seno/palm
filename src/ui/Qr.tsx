import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import QRCode from 'qrcode'

/**
 * A QR drawn module by module, dark ink on warm white so it reads in a dark room
 * (spec §4, screen 02). `qrcode` gives the matrix; the drawing is a few rects.
 */
export function Qr({ text, size }: { text: string; size: number }) {
  const { t } = useTranslation()
  const [matrix, setMatrix] = useState<{ size: number; data: Uint8Array } | null>(null)

  useEffect(() => {
    const qr = QRCode.create(text, { errorCorrectionLevel: 'M' })
    setMatrix({ size: qr.modules.size, data: qr.modules.data })
  }, [text])

  if (matrix === null) return null
  const scale = size / matrix.size
  const runs: { x: number; y: number; width: number }[] = []
  for (let row = 0; row < matrix.size; row += 1) {
    let start: number | null = null
    for (let col = 0; col <= matrix.size; col += 1) {
      const on = col < matrix.size && matrix.data[row * matrix.size + col] === 1
      if (on && start === null) start = col
      if (!on && start !== null) {
        runs.push({ x: start * scale, y: row * scale, width: (col - start) * scale })
        start = null
      }
    }
  }

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-label={t('invite.qrCode')}>
      <rect width={size} height={size} fill="#f6f4ee" />
      {runs.map((run, i) => (
        <rect
          key={i}
          x={run.x}
          y={run.y}
          width={run.width}
          height={scale}
          fill="#161618"
        />
      ))}
    </svg>
  )
}

/**
 * The QR as a picture rather than as a code: the two cards on Home promise a
 * scanner and a four-character code, and a scannable code belongs on the screen
 * the table is actually opened on. Drawn on the same 21-module grid a real code
 * uses, so the promise looks like the thing it stands for.
 */
export function QrGlyph({ size }: { size: number }) {
  const unit = size / 21
  const finder = (col: number, row: number) => (
    <>
      <rect x={col * unit} y={row * unit} width={unit * 7} height={unit * 7} rx={unit * 0.8} fill="currentColor" />
      <rect x={(col + 1) * unit} y={(row + 1) * unit} width={unit * 5} height={unit * 5} fill="var(--fg)" />
      <rect x={(col + 2) * unit} y={(row + 2) * unit} width={unit * 3} height={unit * 3} fill="currentColor" />
    </>
  )
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      aria-hidden="true"
      style={{ color: 'var(--bg-950)', display: 'block' }}
    >
      {finder(1, 1)}
      {finder(13, 1)}
      {finder(1, 13)}
      {MODULES.map(([col, row]) => (
        <rect key={`${col},${row}`} x={col * unit} y={row * unit} width={unit} height={unit} fill="currentColor" />
      ))}
    </svg>
  )
}

/** The scattered modules of the glyph, in the 21x21 grid the finders sit in. */
const MODULES: [number, number][] = [
  [9, 2], [11, 4], [9, 6], [2, 9], [4, 11], [6, 9], [9, 9], [11, 11],
  [13, 9], [15, 11], [17, 13], [13, 13], [17, 17], [11, 15], [15, 15],
  [9, 17], [19, 3], [12, 18], [18, 9], [7, 13], [13, 6],
]
