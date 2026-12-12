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
    // Every test file runs inside one shared workerd (the pool the Cloudflare
    // plugin provides), so parallelism here means several files' tests contend
    // for the same runtime at once — and on a small CI runner that pushed a
    // room test past 30s while the same file passed 41/41 alone, a different
    // test each run. Running the files one at a time takes the contention away;
    // the suite is dominated by these runtime tests anyway, so the wall clock
    // barely moves.
    fileParallelism: false,
    // Round trips through the room still need headroom on a loaded runner.
    testTimeout: 30_000,
  },
})
