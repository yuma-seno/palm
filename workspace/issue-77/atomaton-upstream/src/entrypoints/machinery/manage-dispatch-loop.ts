#!/usr/bin/env bun
/**
 * manage-dispatch-loop.ts — decide whether the agent chain is getting anywhere.
 *
 * The I/O half. The decision is `domain/work/progress.ts`'s: a chain stops when
 * consecutive runs change nothing, counted from the result comments rather than from
 * a counter of its own -- briefly, the counter it used to keep could not reach 1,
 * because the reset fired on any new event and every run posts a result comment.
 *
 * Usage:
 *   manage-dispatch-loop.ts --number 123 [--repo owner/name]
 *
 * Writes `loop_limit_reached=true|false`, `runs_without_change=N` and
 * `stop_reason=<sentence>` to $GITHUB_OUTPUT. `loop_limit_reached` and `stop_reason`
 * are what the workflow's guard and `decide-turn-ending` read.
 *
 * No longer takes `--session`. Nothing is written back: the count is derived, so
 * there is nothing to persist and nothing for a stale session to contradict. Old
 * sessions still carry `metadata.github_context.auto_dispatch_count`; it is dead
 * and nothing reads it.
 */
import { parseArgs } from "node:util";
import { resolveNoProgressLimit, runsWithoutChange, stopReason, type ChainComment } from "../../domain/work/progress.ts";
import { getNoProgressLimit } from "../../adapters/runner/config.ts";
import { listComments } from "../../adapters/github/thread.ts";
import { CHANGED_TAG, isResultComment } from "../../adapters/github/tags.ts";
import { defineScript } from "./lib/script-ref.ts";
import { writeStepOutput } from "./lib/step-output.ts";

export interface ManageDispatchLoopArgs {
  number: string | number;
  repo?: string;
}

export const ref = defineScript<ManageDispatchLoopArgs>(import.meta.url);

/**
 * The target's comments, oldest first, reduced to what the decision reads.
 *
 * `--paginate` (inside the shared `listComments`) because a long-running issue passes
 * 100 comments, and the count is read from the END of the list: a truncated read would
 * silently drop the recent runs, which are the only ones that matter.
 *
 * A failed read returns an empty list, which counts zero runs that changed nothing and
 * lets the chain continue. That is the wrong direction for a safety limit, and it is
 * deliberate: this bounds a loop that wastes model runs, and refusing to hand off
 * because GitHub was briefly unreachable would stop work that is going fine. The
 * caller logs it so a run that could not check says so.
 */
function readComments(repo: string, number: string): { comments: ChainComment[]; read: boolean } {
  try {
    return {
      comments: listComments(repo, number).map((comment) => ({ body: comment.body ?? "" })),
      read: true,
    };
  } catch {
    return { comments: [], read: false };
  }
}

function main(): void {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: {
      number: { type: "string" },
      repo: { type: "string" },
    },
  });

  const number = values.number ?? "";
  const repo = values.repo ?? process.env.GITHUB_REPOSITORY ?? "";
  if (!number || !repo) {
    console.error("usage: manage-dispatch-loop.ts --number N [--repo owner/name]");
    process.exit(2);
  }

  const noProgressLimit = resolveNoProgressLimit(getNoProgressLimit());
  const { comments, read } = readComments(repo, number);
  if (!read) console.error(`WARN could not read comments on ${repo}#${number}; treating the chain as fresh`);

  // `isResultComment` is where the three shapes that look like a result comment from
  // the outside are sorted out (#354): a quotation of one, a body inside a fenced
  // sample, and a `waiting` ending -- the run parked on work UNDER the node, which is a
  // decomposition progressing rather than a run that reported and changed nothing. The
  // domain stays pure; the tag rules are composed into the reader there, which is where
  // the raw bodies' vocabulary lives.
  //
  // A result comment that says it changed nothing. Both halves: the result tag says it
  // is a result comment at all, and the changed tag says what the run did. A comment
  // from before this tag existed has no `changed` value and is read as something else,
  // which ends the walk -- old threads count zero rather than guessing.
  const stalled = runsWithoutChange(
    comments,
    (body) => isResultComment(body) && CHANGED_TAG.readProse(body) === "no",
  );
  const decision = stopReason({ runsWithoutChange: stalled, noProgressLimit });

  writeStepOutput({
    loop_limit_reached: decision.stop,
    runs_without_change: stalled,
    stop_reason: decision.reason ?? "",
  });
  console.error(`Consecutive runs that changed nothing: ${stalled}/${noProgressLimit} (stop=${decision.stop})`);
}

if (import.meta.main) main();
