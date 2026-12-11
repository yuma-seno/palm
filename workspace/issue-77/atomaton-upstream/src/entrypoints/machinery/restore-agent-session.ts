#!/usr/bin/env bun
/**
 * restore-agent-session.ts — Restore a per-agent session.json from the
 * `atomaton-data` branch (if one exists yet for this type/number/agent),
 * without disturbing the current checkout.
 *
 * Usage: restore-agent-session.ts --type issue|pr --number N --agent NAME --out session.json
 * No-ops quietly (does not create --out) if no prior session is found.
 *
 * ## A store that could not be read is not an empty store
 *
 * `restoreSession` answers three ways, and this script has to keep them apart. A run
 * whose read failed used to take the "no session yet" path: it started from nothing,
 * rebuilt a session out of the thread, and then saved that over the real one -- the
 * stored conversation gone, and nothing anywhere saying it had been replaced. So a
 * failed read stops the step instead, before `--out` is written: a run that cannot
 * see its history is worth restarting, and a session that is overwritten is not
 * recoverable.
 *
 * The write of `--out` is read back before it is called done. A file that was only
 * half-written is the same lost session by a different route, and it is the one the
 * rest of the run would carry silently.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { archiveSession, restoreSession, sessionTargetPath, type StoredSession } from "./lib/atomaton-data.ts";
import { defineScript } from "./lib/script-ref.ts";

export interface RestoreAgentSessionArgs {
  type: string;
  number: string | number;
  agent: string;
  out: string;
  "session-mode"?: string;
}

export const ref = defineScript<RestoreAgentSessionArgs>(import.meta.url);

export type RestoredAgentSession = { target: string } & StoredSession;

export function findAgentSession(
  type: string,
  number: string | number,
  agent: string,
  load: (target: string) => StoredSession = restoreSession,
): RestoredAgentSession {
  const target = sessionTargetPath(type, number, agent);
  return { target, ...load(target) };
}

/**
 * Write the session to `out`, and read it back.
 *
 * The read is the point: a `writeFileSync` that returned is not the same claim as a
 * file that holds the bytes, and every later step of the run starts from that file.
 */
function writeRestoredSession(out: string, content: string): void {
  writeFileSync(out, content);
  const readBack = readFileSync(out, "utf8");
  if (readBack !== content) {
    throw new Error(`the restored session did not read back from ${out}; not starting a run from a half-written history`);
  }
}

function main(): void {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: {
      type: { type: "string" },
      number: { type: "string" },
      agent: { type: "string" },
      out: { type: "string" },
      "session-mode": { type: "string" },
    },
  });
  if (!values.type || !values.number || !values.agent || !values.out) {
    console.error("usage: restore-agent-session.ts --type issue|pr --number N --agent NAME --out session.json");
    process.exit(2);
  }

  const restored = findAgentSession(
    values.type,
    values.number,
    values.agent,
  );
  const { target } = restored;
  if (restored.kind === "failed") {
    throw new Error(
      `could not read the stored session at atomaton-data:${target}: ${restored.why}. ` +
        "Not starting from an empty session: that would rebuild this run without its history and save the thinner one back over it.",
    );
  }

  if (values["session-mode"] === "recover") {
    if (restored.kind === "absent") {
      console.error(`No existing session at ${target}; recovery will start fresh without an archive.`);
      return;
    }
    const archivedPath = archiveSession(values.type, values.number, values.agent, restored.content);
    if (!archivedPath) throw new Error(`Failed to archive existing session before recovery: ${target}`);
    console.error(`Archived session to atomaton-data:${archivedPath}; starting fresh.`);
    return;
  }

  if (restored.kind === "found") {
    // Written through unchanged. The restore-side shrink this used to run
    // (`shrinkIfNeeded`, replacing old tool results past an estimated 100k tokens)
    // is gone: atoma caps each result where it arrives (8,000 characters, from
    // v0.4.3 / atoma#12), so a stored session's parts are already small, and a
    // session over its model's WINDOW is the compaction's case -- atoma's own,
    // measured from the provider's count, not this script's estimate.
    writeRestoredSession(values.out, restored.content);
    console.error(`Restored session: ${target}`);
  } else {
    console.error(`No existing session at ${target}, starting fresh.`);
  }
}

if (import.meta.main) main();
