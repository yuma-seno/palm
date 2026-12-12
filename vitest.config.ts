import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin'
import { defineConfig } from 'vitest/config'

// One suite, three kinds of test. `test/` drives the Worker itself (room sockets,
// passkeys, D1) and `game/` covers the poker rules on their own; both run in the
// Workers runtime the shipped code runs in, so a rule that reached for something
// the runtime has not got would fail here rather than in production. `src/`
// covers the browser-side rules that need no DOM — the install offer's state
// machine. The `.mjs` test covers `scripts/provision.mjs`, which is plain ESM
// that Node runs as it is.
export default defineConfig({
  plugins: [
    cloudflareTest(async () => ({
      wrangler: { configPath: './wrangler.jsonc' },
      miniflare: {
        bindings: {
          // Not a credential: the tests only need one long enough for the guard.
          AUTH_SECRET: 'x'.repeat(32),
          TEST_MIGRATIONS: await readD1Migrations('./migrations'),
        },
      },
    })),
  ],
  test: {
    include: ['game/**/*.test.ts', 'src/**/*.test.ts', 'test/**/*.test.ts', 'test/**/*.test.mjs'],
    setupFiles: ['./test/setup.ts'],
    // Vitest builds a fresh pool runner per test file, and each Cloudflare pool
    // runner starts (and disposes) its own Miniflare — so running files in
    // parallel means several concurrent workerd processes, up to cpus − 1 of
    // them, sharing nothing but the runner's CPU and memory. On a small CI
    // runner that contention pushed a room test's WebSocket round trip past
    // 30s while the same file passed 41/41 alone, a different test each run.
    // Serialising the files removes the contention and costs roughly 48s →
    // 115s of wall clock on the full suite, measured locally.
    fileParallelism: false,
    // Room round trips still need headroom on a loaded runner.
    testTimeout: 30_000,
  },
})
