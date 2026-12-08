import { motion } from 'motion/react'

/**
 * The one looping thing on a screen (spec §5, principle 5): a hairline at the
 * table edge. Dim while someone else is thinking, breathing brass on your turn.
 */
export function LiveEdge({ on }: { on: boolean }) {
  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        top: 'var(--safe-top)',
        height: 2,
        pointerEvents: 'none',
      }}
    >
      <motion.div
        animate={{ opacity: on ? [0.75, 1, 0.75] : 1 }}
        transition={on ? { duration: 4, repeat: Infinity, ease: 'easeInOut' } : { duration: 0.2 }}
        style={{
          height: 2,
          background: on
            ? 'linear-gradient(90deg, transparent 0%, var(--brass) 18%, var(--brass) 82%, transparent 100%)'
            : 'linear-gradient(90deg, transparent 0%, var(--brass-30) 22%, var(--brass-30) 78%, transparent 100%)',
        }}
      />
      {on && (
        <div
          style={{
            height: 44,
            background: 'linear-gradient(180deg, rgba(224,174,85,0.16), rgba(224,174,85,0))',
          }}
        />
      )}
    </div>
  )
}
