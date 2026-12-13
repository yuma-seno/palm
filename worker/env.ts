import type { Room } from './room'

export interface Env {
  ROOM: DurableObjectNamespace<Room>
  DB: D1Database
  /** Signs session and challenge tokens. A Worker secret; `.dev.vars` locally. */
  AUTH_SECRET: string
  /** The per-IP budget every `/api/` request spends from. `wrangler.jsonc`. */
  RATE_LIMITER: RateLimit
}
