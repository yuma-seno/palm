#!/usr/bin/env bun
/**
 * read-open-under.ts — how much work is open under this node, as the thread says.
 *
 * Usage: read-open-under.ts --repo OWNER/NAME --number N
 *
 * Writes two step outputs:
 *
 *   open_under         the count of open sub-issues and pull requests under the node
 *   open_under_unread  `true` when the links could not be read at all
 *
 * ## Why this is its own step
 *
 * Two steps need this fact and they run in an order that forbids one from feeding
 * the other: `post-result-comment.ts` writes the ending onto the thread, and
 * `decide-turn-ending.ts` decides the label from it, and the comment posts first.
 * When each read the thread for itself, the two could describe one run differently —
 * which is the disagreement this step ends.
 *
 * So it is read once, before both, and both consume the same value. The park is a
 * fact about the THREAD and not about the run's path (#1118): whether work is open
 * under this node is asked of the node's own links (`openUnderOf`, the same read
 * `stale-lock.ts`'s `lockVerdict` asks when a thread says it is waiting), never of
 * the run's ops log.
 *
 * ## Unreadable is its own answer
 *
 * An empty count and a count of zero are opposite answers, so they cannot both be
 * `0`: the count is left empty and `open_under_unread` says why. The ending reads it
 * as parked — the node is held rather than released under work that may be running,
 * which is the recoverable direction, since a park nothing collects is released by
 * `PARK_COLLECTION_MINUTES`.
 */
import { parseArgs } from "node:util";
import { openUnderOf } from "../../adapters/github/issue-links.ts";
import { defineScript } from "./lib/script-ref.ts";
import { writeStepOutput } from "./lib/step-output.ts";

export interface ReadOpenUnderArgs {
  repo: string;
  number: string;
}

export const ref = defineScript<ReadOpenUnderArgs>(import.meta.url);

function main(): void {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: {
      repo: { type: "string" },
      number: { type: "string" },
    },
  });
  if (!values.repo || !values.number) {
    console.error("read-open-under: --repo and --number are required");
    process.exit(2);
  }

  const open = openUnderOf(values.repo, values.number);
  writeStepOutput({
    open_under: open === undefined ? "" : String(open),
    open_under_unread: String(open === undefined),
  });
  console.error(
    open === undefined
      ? `read-open-under: #${values.number} links could not be read; the turn is held`
      : `read-open-under: ${open} open under #${values.number}`,
  );
}

if (import.meta.main) main();
