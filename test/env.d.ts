import type { D1Migration } from 'cloudflare:test'
import type { Env as WorkerEnv } from '../worker/env'

declare global {
  namespace Cloudflare {
    interface Env extends WorkerEnv {
      /** Read from `migrations/` by the vitest config and applied before each test. */
      TEST_MIGRATIONS: D1Migration[]
    }
  }
}

export {}
