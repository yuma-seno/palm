import { defineConfig } from 'vitest/config'

// The rules are tested as they are written, in Node, with no Worker around them:
// `game/` is the module the Room Durable Object calls into, and it is pure.
export default defineConfig({
  test: {
    include: ['game/**/*.test.ts'],
  },
})
