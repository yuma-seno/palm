import { useEffect, useState } from 'react'
import QRCode from 'qrcode'

/**
 * A QR drawn module by module, dark ink on warm white so it reads in a dark room
 * (spec §4, screen 02). `qrcode` gives the matrix; the drawing is a few rects.
 */
export function Qr({ text, size }: { text: string; size: number }) {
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
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-label="ルームの QR コード">
      <rect width={size} height={size} fill="#f4f4f2" />
      {runs.map((run, i) => (
        <rect
          key={i}
          x={run.x}
          y={run.y}
          width={run.width}
          height={scale}
          fill="#101013"
        />
      ))}
    </svg>
  )
}
