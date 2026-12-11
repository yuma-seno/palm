#!/usr/bin/env bun
/**
 * save-agent-session.ts — Save session.json to the atomaton-data branch (via
 * lib/atomaton-data.ts's saveSession(), which handles push-race retries using
 * an isolated git worktree).
 *
 * No size work happens here anymore: atoma caps each tool result where it ARRIVES
 * (`domain/tool_output.rs`, 8,000 characters, from v0.4.3 / atoma#12), and a
 * session whose parts are already small needs no second cap at save. The save-side
 * cap this script used to run (4,000, and before it the restore-side shrink) was
 * the second of two ideas about how big a result is; this is the removal of the
 * one that saw the result too late. A run over its model's window is atoma's
 * COMPACTION to answer, not a save-time trim: the definition declares
 * `context_limit`, and the compacted session is what lands here.
 *
 * ## A save that failed says so on the thread
 *
 * It used to print `::warning::` and exit 0. The store is where the next run's
 * history comes from, so a failed save means the next run continues from an older
 * conversation — and a warning in a run log says that to nobody who reads the node
 * afterwards. What is written
 * instead is a comment on the node the session belongs to, read back before this
 * script calls it done.
 *
 * The step stays green when that notice lands: the turn itself happened, its result
 * comment is on the thread, and a red step here would skip every later step of the
 * run — the workspace save and the uncommitted-changes note among them — for a
 * failure that is already recorded where it is read. It goes red only when the
 * notice cannot be written, because then nothing anywhere says the history was lost.
 *
 * Usage: save-agent-session.ts --session session.json --type issue|pr --number N --agent NAME
 * No-ops quietly if --session doesn't exist.
 */
import { existsSync, readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { commentOnWithId } from "../../adapters/github/comments.ts";
import { ghRead } from "../../adapters/github/gh.ts";
import { SESSION_UNSAVED_TAG } from "../../adapters/github/tags.ts";
import { saveSession, sessionTargetPath } from "./lib/atomaton-data.ts";
import { defineScript } from "./lib/script-ref.ts";

export interface SaveAgentSessionArgs {
  session: string;
  type: string;
  number: string | number;
  agent: string;
}

export const ref = defineScript<SaveAgentSessionArgs>(import.meta.url);

/** Delays between reads of the comment just posted. GitHub does not guarantee read-after-write. */
const READ_DELAYS_MS = [250, 500, 1_000];

/**
 * What the thread is told when the session did not reach the store.
 *
 * It says what the store still holds rather than what the next run will do, because
 * the two differ: an earlier run may have saved a session, and that is what the next
 * run would continue from. Claiming "the next run starts from the thread" there would
 * be the same kind of untrue state this comment exists to avoid.
 */
export function unsavedSessionNotice(summary: { target: string; why: string; runId: string }): string {
  const lines = [
    SESSION_UNSAVED_TAG.write("unsaved"),
    "Atomaton: this run's session was not saved to `atomaton-data`.",
    "",
    `- What was to be saved: \`atomaton-data:${summary.target}\``,
    `- What failed: ${summary.why}`,
  ];
  if (summary.runId) lines.push(`- The run: ${summary.runId}`);
  lines.push(
    "",
    "The store still holds whatever an earlier save left there — nothing, if this is the node's first run — so the " +
      "next run here continues without this run's tool calls and history. This run's own report is on the thread either way.",
  );
  return lines.join("\n");
}

/**
 * The save, with a raise turned into the same answer a failed push gives.
 *
 * `saveSession` writes through `node:fs` as well as through git — the worktree's temp
 * directory, the file inside it, and the read of the session itself — and a full or
 * unwritable disk raises instead of returning. A stack trace there was the one failure
 * this notice could not see: the step died, `postResultCommentStep` had already run, and
 * the thread kept a normal-looking ending over a session nobody had stored. The reason
 * carried here is the error's message alone; a stack trace says where in this file it
 * broke, which is of no use to the person reading the node.
 */
function saveOrWhy(sessionPath: string, target: string, commitMessage: string): string | undefined {
  try {
    return saveSession(target, readFileSync(sessionPath, "utf8"), commitMessage);
  } catch (error) {
    return error instanceof Error && error.message ? error.message : String(error);
  }
}

/**
 * Post the notice on the node and read it back.
 *
 * A post that returned is not yet a comment the next reader can see, and a notice
 * nobody can see is the same silent loss this exists to end. `ghRead` retries, so the
 * loop is only about the first moment after the write.
 */
function postNotice(repo: string, number: string, body: string): void {
  const commentId = commentOnWithId(repo, number, body);
  if (commentId === null) {
    throw new Error(`could not post the notice that this run's session was not saved on #${number}`);
  }
  for (let attempt = 0; ; attempt++) {
    const read = ghRead("api", `repos/${repo}/issues/comments/${commentId}`, "--jq", ".body");
    if (read.code === 0 && SESSION_UNSAVED_TAG.hasProse(read.stdout ?? "")) return;
    const delay = READ_DELAYS_MS[attempt];
    if (delay === undefined) break;
    Bun.sleepSync(delay);
  }
  throw new Error(
    `the notice that this run's session was not saved (comment ${commentId} on #${number}) never read back`,
  );
}

function main(): void {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: {
      session: { type: "string" },
      type: { type: "string" },
      number: { type: "string" },
      agent: { type: "string" },
    },
  });
  if (!values.session || !values.type || !values.number || !values.agent) {
    console.error("usage: save-agent-session.ts --session FILE --type issue|pr --number N --agent NAME");
    process.exit(2);
  }
  if (!existsSync(values.session)) {
    console.error("No session.json found, skipping save.");
    return;
  }

  const target = sessionTargetPath(values.type, values.number, values.agent);
  const runId = process.env.GITHUB_RUN_ID ?? "";
  const why = saveOrWhy(values.session, target, `session: ${values.agent} on ${values.type} ${values.number} (run ${runId})`);
  if (why === undefined) {
    console.error(`Session saved to atomaton-data:${target}`);
    return;
  }

  console.log(`::warning::Failed to save the session to atomaton-data:${target}: ${why}`);
  postNotice(process.env.GITHUB_REPOSITORY ?? "", values.number, unsavedSessionNotice({ target, why, runId }));
  console.error(`Session not saved; the node's thread carries a notice saying so: atomaton-data:${target}`);
}

if (import.meta.main) main();
