import { motion } from 'motion/react'
import { u } from './design'

/**
 * The one looping thing on a screen (spec §5, principle 5): a hairline at the
 * table edge. Dim while someone else is thinking, breathing on your turn.
 */
export function LiveEdge({ on }: { on: boolean }) {
  return (
    <div
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        // The screen's box already starts below the notch (`.screen` in
        // app.css), so the hairline lies on its own top edge.
        top: 0,
        height: u(2),
        pointerEvents: 'none',
      }}
    >
      <motion.div
        animate={{ opacity: on ? [0.75, 1, 0.75] : 1 }}
        transition={on ? { duration: 4, repeat: Infinity, ease: 'easeInOut' } : { duration: 0.2 }}
        style={{
          height: u(2),
          background: on
            ? 'linear-gradient(90deg, transparent 0%, var(--acc) 18%, var(--acc) 82%, transparent 100%)'
            : 'linear-gradient(90deg, transparent 0%, var(--acc-dim) 22%, var(--acc-dim) 78%, transparent 100%)',
        }}
      />
      {on && (
        <div
          style={{
            height: u(44),
            background: 'linear-gradient(180deg, rgba(241,241,239,0.1), rgba(241,241,239,0))',
          }}
        />
      )}
    </div>
  )
}
