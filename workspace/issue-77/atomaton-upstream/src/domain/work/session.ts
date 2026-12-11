/**
 * session.ts — shared `Session`/`SessionMessage` shape for the
 * `session.json` files this repo reads and mutates at several points
 * (persisted on the orphan `atomaton-data` branch, restored/saved via
 * `restore-agent-session.ts`/`save-agent-session.ts`, and read/mutated
 * in-place by `reconcile-github-session.ts`, `record-run-metadata.ts`,
 * `manage-dispatch-loop.ts`, and `inject-uncommitted-notice.ts`). The one canonical
 * definition, replacing 5
 * independently-hand-rolled (near-identical, slightly-narrowed-per-use)
 * local interfaces.
 *
 * This is a TS-side reasonable SUBSET of the real shape the `atoma` Rust
 * core itself reads/writes (see that sibling repo's `src/domain/session.rs`
 * if the exact wire format ever needs re-verifying against the actual
 * source of truth) -- the `[key: string]: unknown` index signature on both
 * interfaces exists specifically so a script that only cares about a few
 * fields can still round-trip the rest of a real session.json untouched.
 */
/** An image the model can look at, in MCP's content-block shape. */
export interface ImageBlock {
  type: "image";
  data: string;
  mimeType: string;
}

/**
 * What one message holds: text, or blocks when it carries something text cannot.
 *
 * The block form appears when a picture travels with the text, and it is the shape
 * atoma's LLM adapters map to each provider — the same shape a tool result uses when
 * it returns one. `adapters/github/issue-images.ts` is what fetches an issue's pictures into it.
 *
 * Here rather than beside that fetcher because a session's shape is the work domain's
 * to define: `domain/` may not import `adapters/`, and this type is part of what a turn
 * leaves behind.
 */
export type ContentBlock = { type: "text"; text: string } | ImageBlock;

export interface SessionMessageMetadata {
  /** Set by record-run-metadata.ts, read by reconcile-github-session.ts to exclude an agent's own past result comments from its own future shared context. */
  github_comment_id?: string | number;
  agent?: string;
  source?: "github" | string;
  layer?: "github-context" | string;
  event_type?: string;
  id?: string | number;
  author?: string;
  created_at?: string;
  sha?: string;
  deleted?: boolean;
  [key: string]: unknown;
}

export interface SessionMessage {
  role: string;
  /**
   * Text, or content blocks when the message carries something text cannot hold.
   *
   * A plain string in nearly every message. The block form appears when a
   * picture travels with the text — see `adapters/github/issue-images.ts` — and matches the
   * shape atoma's LLM adapters map to each provider.
   */
  content?: string | ContentBlock[];
  atoma_metadata?: SessionMessageMetadata;
  [key: string]: unknown;
}

export interface SessionGithubContext {
  version?: 1;
  snapshot_hash?: string;
  event_count?: number;
  agent?: string;
  type?: string;
  session_number?: string | number;
  auto_dispatch_count?: number;
}

export interface SessionMetadata {
  github_context?: SessionGithubContext;
  [key: string]: unknown;
}

export interface Session {
  // Optional, not just realistically-always-present: a session read from disk may be
  // a partial object, so this has to type-check without a `messages` field. Every
  // consumer that iterates messages guards with `session.messages ?? []` rather than
  // assuming it is there.
  messages?: SessionMessage[];
  metadata?: SessionMetadata;
  [key: string]: unknown;
}
