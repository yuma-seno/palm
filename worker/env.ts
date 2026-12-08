import type { Room } from './room'

export interface Env {
  ROOM: DurableObjectNamespace<Room>
  DB: D1Database
  /** Signs session and challenge tokens. A Worker secret; `.dev.vars` locally. */
  AUTH_SECRET: string
}
