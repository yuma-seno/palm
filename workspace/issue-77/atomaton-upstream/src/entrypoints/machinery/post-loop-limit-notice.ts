#!/usr/bin/env bun
/**
 * post-loop-limit-notice.ts — the comment that withdraws a hand-off the chain's own
 * limit refused (#194).
 *
 * ## Why a second comment, and why it carries an ending
 *
 * The result comment says what the run did, and it says it before the limit is known:
 * the tally that bounds a chain is counted from the thread and includes that very
 * comment (`manage-dispatch-loop.ts` — counting earlier counts one short). So the
 * ordinary ending it writes is `handoff`, promising that the agent it named runs next.
 * When the limit then refuses that hand-off, the thread's newest word is a promise
 * nobody will keep: every later reader takes the node as busy — the guard removes what
 * a person writes next, a verdict refuses to dispatch — on a successor that was never
 * started.
 *
 * The correction is a comment of its own, carrying `refused` — the tag's own word for
 * exactly this — answering the same ask the promise did. It is not a second ending of
 * the turn; it is the same turn's ending corrected, which is why it names the result
 * comment's id as the ask it answers.
 *
 * ## Written, then read back
 *
 * The notice used to be three `printf`s into a temp file and a `gh issue comment` whose
 * result nobody read. Two things were wrong with that: the body was assembled in bash
 * where the tags live in `adapters/github/tags.ts`, and the write was judged by its
 * exit status alone — the shape this machinery is removing everywhere it writes an
 * ending (`lib/posted-comment.ts`). Both halves go through the tag writers and the
 * verified post now; a refusal is a red step, because the thread's newest word is then
 * still `handoff` and nothing else will correct it.
 *
 * ## What it does not say
 *
 * Not the tally, and not the sentence — `manage-dispatch-loop.ts` decided why the chain
 * stopped (`stop_reason`) and that sentence arrives as `--reason`. This script decides
 * the wire: the tags, the mention, and the one line naming who would have run.
 *
 * Usage: post-loop-limit-notice.ts --number N --directive AGENT --reason SENTENCE
 *          [--notify LOGIN] [--ask-comment ID] [--run-id ID] [--run-url URL]
 */
import { parseArgs } from "node:util";
import { ENDED_TAG, LLM_CONTEXT_TAG } from "../../adapters/github/tags.ts";
import { endedTag } from "./lib/post-result/ending.ts";
import { postCommentVerified } from "./lib/posted-comment.ts";
import { defineScript } from "./lib/script-ref.ts";

export interface PostLoopLimitNoticeArgs {
  number: string | number;
  /**
   * The agent that WOULD have run — the hand-off the limit refused.
   *
   * Required, and it is the fire condition spelled as an argument: this notice exists
   * to withdraw a promise, and a run that named nobody made none. A chain that stops on
   * a run with no hand-off is a limit reaching a person some other way (the result
   * comment's own mention), not this.
   */
  directive: string;
  /** Why the chain stopped, from `manage-dispatch-loop.ts`'s `stop_reason`. */
  reason: string;
  notify?: string;
  /**
   * Whether work is open under this node (#1118). The limit is decided above the park,
   * so a chain-over with a child running is both: the hand-off is refused AND the node
   * is not a person's to restart. The notice still withdraws the promise
   * (`ended=refused`), and withholds the invitation while this is true — the sentence
   * "post /X to resume" would ask for a turn a running child will collect.
   */
  held?: string;
  /**
   * This run's result comment: the promise being withdrawn, and the ask this ending
   * answers. Absent or `0` writes `answers=0`, which matches no real comment id.
   */
  "ask-comment"?: string;
  "run-id"?: string;
  "run-url"?: string;
}

export const ref = defineScript<PostLoopLimitNoticeArgs>(import.meta.url);

/** What a person reads, in the order they need it: why, who, and how to resume. */
export function loopLimitNotice(args: {
  notify?: string;
  directive: string;
  reason: string;
  runUrl?: string;
  /** Work open under this node: the invitation branch a person does NOT get (#1118). */
  held?: boolean;
}): string[] {
  const runUrl = (args.runUrl ?? "").trim();
  // Two different notices, because the truth is two different things. With work open
  // under this node the hand-off is still refused, but nobody is invited to take a node
  // whose child will collect it: the aggregation re-invokes this node when that closes,
  // and the invitation would be the same false hand-back a park exists to stop.
  const resume = args.held
    ? "Work is still open under this node, so no agent will be executed here until it closes: the run that closes it collects this turn. Nothing is yours to start."
    : `Please review the progress so far. To resume, post a manual comment on the Issue/PR (e.g. /${args.directive}) to trigger the next agent at any time.`;
  // The mention follows the invitation, not the refusal: a node whose child is running
  // hands its turn to that child, so a person is not the ball's next holder and must not
  // be called as one (#1118). The refusal stands in the body for whoever reads it later.
  const mention = args.notify && !args.held ? `@${args.notify} - ` : "";
  return [
    `${mention}${args.reason}`,
    `The next agent would have been ${args.directive}.`,
    resume,
    ...(runUrl === "" ? [] : [`See the workflow run for details: ${runUrl}.`]),
  ];
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: {
      number: { type: "string" },
      directive: { type: "string" },
      reason: { type: "string" },
      notify: { type: "string" },
      held: { type: "string" },
      "ask-comment": { type: "string" },
      "run-id": { type: "string" },
      "run-url": { type: "string" },
    },
  });

  if (!values.number || !values.directive || !values.reason) {
    console.error(
      "usage: post-loop-limit-notice.ts --number N --directive AGENT --reason SENTENCE [--notify LOGIN] [--ask-comment ID] [--run-id ID] [--run-url URL]",
    );
    process.exit(2);
  }

  // Out of the model's context, like the other operational notices: it names a person
  // and tells them how to resume, and the next run can do nothing with it but carry it.
  //
  // The verb comes from `endedTag` rather than being spelled `refused` here: this is a
  // chain-over ending, and the projection is where the tag's vocabulary for an ending
  // lives. Writing it by hand is how the notice and the result comment would come to
  // disagree about what a refused hand-off is called.
  const body = [
    LLM_CONTEXT_TAG.write("exclude"),
    ENDED_TAG.write({
      verb: endedTag({ ended: "chain-over" }),
      answers: Number(values["ask-comment"] ?? 0) || 0,
      run: Number(values["run-id"] ?? 0) || 0,
    }),
    ...loopLimitNotice({
      notify: values.notify,
      directive: values.directive,
      reason: values.reason,
      runUrl: values["run-url"],
      held: values.held === "true",
    }),
  ].join("\n");

  await postCommentVerified({
    repo: process.env.GITHUB_REPOSITORY ?? "",
    number: values.number,
    body,
    what: `the loop-limit notice on #${values.number}`,
  });
}

if (import.meta.main) void main();
