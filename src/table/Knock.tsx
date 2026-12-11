import { useRef, useState } from 'react'
import { motion } from 'motion/react'
import { y } from '../ui/design'

interface Ripple {
  id: number
  x: number
  y: number
  strong: boolean
}

const WINDOW = 320
const LIFE = 480

/**
 * Knock twice on the table to check (spec §4, 06 and §5). Two taps inside 320ms
 * commit; a single tap is worth nothing, so a thumb landing on the felt by
 * accident never checks. The ripple is the confirmation, and the word says what
 * went out.
 */
export function Knock({ enabled, onCheck }: { enabled: boolean; onCheck: () => void }) {
  const [ripples, setRipples] = useState<Ripple[]>([])
  const [label, setLabel] = useState<Ripple | null>(null)
  const last = useRef(0)

  const tap = (event: React.PointerEvent) => {
    if (!enabled) return
    const now = performance.now()
    const strong = now - last.current < WINDOW
    last.current = strong ? 0 : now
    const ripple = { id: now, x: event.clientX, y: event.clientY, strong }
    setRipples((all) => [...all, ripple])
    window.setTimeout(() => {
      setRipples((all) => all.filter((r) => r.id !== ripple.id))
      setLabel((current) => (current?.id === ripple.id ? null : current))
    }, LIFE + 140)
    if (strong) {
      setLabel(ripple)
      onCheck()
    }
  }

  return (
    <>
      <div
        className="gesture"
        onPointerDown={tap}
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: y(250),
          height: y(310),
          // An inert band over the felt is not a target: while the knock cannot
          // fire it must not swallow taps meant for what is drawn beneath it —
          // the dealer's button on this screen sits in this band.
          pointerEvents: enabled ? undefined : 'none',
        }}
      />
      <div className="layer">
        {ripples.map((ripple) => (
          <div key={ripple.id} style={{ position: 'absolute', left: ripple.x, top: ripple.y }}>
            <motion.div
              initial={{ scale: 0.4, opacity: 0.5 }}
              animate={{ scale: ripple.strong ? 2.6 : 2, opacity: 0 }}
              transition={{ duration: LIFE / 1000, ease: [0.2, 0, 0, 1] }}
              style={{
                position: 'absolute',
                left: -26,
                top: -26,
                width: 52,
                height: 52,
                borderRadius: '50%',
                border: '2px solid rgba(241,241,239,0.45)',
              }}
            />
            {ripple.strong && (
              <motion.div
                initial={{ scale: 0.6, opacity: 0.4 }}
                animate={{ scale: 3.4, opacity: 0 }}
                transition={{ duration: 0.6, ease: [0.2, 0, 0, 1] }}
                style={{
                  position: 'absolute',
                  left: -26,
                  top: -26,
                  width: 52,
                  height: 52,
                  borderRadius: '50%',
                  border: '2px solid rgba(241,241,239,0.16)',
                }}
              />
            )}
          </div>
        ))}
        {label && (
          <motion.div
            key={label.id}
            initial={{ opacity: 1 }}
            animate={{ opacity: 0 }}
            transition={{ duration: 0.62, ease: 'easeOut' }}
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: label.y - 17,
              textAlign: 'center',
              fontSize: 34,
              color: 'var(--acc)',
            }}
          >
            チェック
          </motion.div>
        )}
      </div>
    </>
  )
}
