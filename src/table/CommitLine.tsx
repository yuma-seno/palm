import { motion } from 'motion/react'
import { y, Y_COMMIT } from '../ui/design'

/**
 * The line a drag has to cross before it counts (spec §3, principle 3): a
 * dashed hairline while your turn is live, lit brass the moment the chips are
 * past it. Nothing else in the app is allowed to glow at the same time.
 */
export function CommitLine({ lit }: { lit: boolean }) {
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: y(Y_COMMIT), pointerEvents: 'none' }}>
      {lit && (
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: -34,
            height: 68,
            background: 'radial-gradient(200px 34px at 50% 50%, rgba(224,174,85,0.22), rgba(224,174,85,0))',
          }}
        />
      )}
      <motion.div
        animate={{ opacity: 1 }}
        transition={{ duration: 0.16, ease: [0.2, 0, 0, 1] }}
        style={{
          position: 'absolute',
          left: 24,
          right: 24,
          height: lit ? 1.5 : 1,
          background: lit ? 'var(--brass)' : 'transparent',
          borderTop: lit ? 'none' : '1px dashed rgba(224,174,85,0.28)',
        }}
      />
    </div>
  )
}
