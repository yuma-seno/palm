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
    // The room tests drive real WebSocket round trips in the Workers runtime, and
    // a parallel CI runner can push one past the 5s default (`a cleaned-out seat…`
    // timed out on a loaded runner while passing at ~170ms in isolation — the same
    // flake landed on a different room test on the next run). 30s keeps the flake
    // off CI without loosening any assertion.
    testTimeout: 30_000,
  },
})
