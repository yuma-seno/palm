#!/usr/bin/env bun
/**
 * save-workspace.ts — persist the working files the agent left behind.
 *
 * Runs after the agent, and takes the root issue from the restore step's output
 * rather than resolving the chain again. Resolving twice invites the two answers
 * disagreeing -- a parent tag edited mid-run would have this write to a different
 * workspace than the one the agent read from, and nothing would say so.
 *
 * Usage:
 *   save-workspace.ts --root-issue N --source /tmp/atomaton-workspace [--agent NAME]
 *
 * Best effort. A failure costs the next run its notes, and must not cost this run
 * its result -- the work is already committed and the report already posted by the
 * time this runs. It says so and exits 0.
 */
import { existsSync, readdirSync } from "node:fs";
import { parseArgs } from "node:util";
import { saveWorkspace, workspaceTargetPrefix } from "./lib/atomaton-data.ts";
import { defineScript } from "./lib/script-ref.ts";

export interface SaveWorkspaceArgs {
  "root-issue": string | number;
  source: string;
  agent?: string;
}

export const ref = defineScript<SaveWorkspaceArgs>(import.meta.url);

function main(): void {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: {
      "root-issue": { type: "string" },
      source: { type: "string" },
      agent: { type: "string" },
    },
  });

  const root = values["root-issue"];
  const source = values.source;
  if (!root || !source) {
    console.error("usage: save-workspace.ts --root-issue N --source PATH [--agent NAME]");
    process.exit(2);
  }

  if (!existsSync(source)) {
    console.error(`[atomaton-workspace] ${source} does not exist; nothing to save`);
    return;
  }

  // An empty workspace is still worth pushing: it is how a deletion takes effect.
  // The agent removing its notes and this skipping the save would leave them there
  // for the next run, which is the shape where deletions silently do not happen.
  const prefix = workspaceTargetPrefix(root);
  // Caught rather than left to the runtime: an exception here ends the STEP non-zero,
  // and the step's failure is the job's -- which is how a run that had already posted
  // its report and saved its session exited 1 over a file it could not copy. The
  // promise at the top of this file is that a failed save costs the next run its notes
  // and nothing else, so every way of failing lands in the report below.
  let count = 0;
  let saved = false;
  try {
    count = readdirSync(source).length;
    saved = saveWorkspace(
      prefix,
      source,
      `atomaton: workspace for issue #${root}${values.agent ? ` (${values.agent})` : ""} — ${count} entries`,
    );
  } catch (error) {
    console.error(`[atomaton-workspace] could not save ${prefix}: ${(error as Error).message}`);
  }

  console.error(
    saved
      ? `[atomaton-workspace] saved ${count} entries to ${prefix}`
      : `[atomaton-workspace] WARN could not save ${prefix}; the next run on this issue starts without these files`,
  );
}

if (import.meta.main) main();
