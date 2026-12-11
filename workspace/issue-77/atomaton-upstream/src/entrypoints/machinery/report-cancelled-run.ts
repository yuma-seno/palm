#!/usr/bin/env bun
/**
 * report-cancelled-run.ts — the one inside report a CANCELLED run leaves.
 *
 * ## Why cancellation needs its own writer
 *
 * Everything that reports a run's ending reads `steps.atoma.outcome`, and the two
 * values it reports on are `success` and `failure`. A cancellation is neither: the
 * runner is stopped under the run — a person's cancel, a workflow-level timeout —
 * and "Post result comment" is gated off, on the reasoning that a person who stopped
 * a run on purpose should not be told the run died. What that gate also silences is
 * the CLAIM: the run took the turn at start, and a cancellation leaves that claim
 * standing with nothing coming to answer it. The stale claim then reads as "an agent
 * holds the turn" to every reader — the guard deletes what a person writes next,
 * a validation's verdict refuses to dispatch — and no run will ever arrive to heal
 * it, because the only writer left was the sweep.
 *
 * So a cancelled run closes its own claim here, from inside, before the machinery
 * takes it apart. The ending is `stopped` — the tag's own verb for "the run stopped,
 * the turn came back" — answering the ask the run claimed, naming the run. The
 * thread's newest word becomes the handback, and every reader agrees on something
 * true. Nothing is decided by the run: whatever it reached before the stop is what
 * exists, and the text says so rather than implying a report.
 *
 * ## What this does NOT cover
 *
 * A run whose runner vanished without a cancellation — GitHub losing the runner
 * mid-job. Nothing inside runs there either, but the machinery recovers by read:
 * `latestRequestOn` and `claim-turn` now judge a claim by its RUN (the judgement
 * `domain/work/stale-lock.ts` has always made) and treat a finished run's claim as
 * dead, so a person's next command simply works. See `adapters/github/thread.ts`'s
 * `latestRequestOn` for the heal-on-read half and the run watch's history for why
 * the outside sweep that used to do this job is gone.
 *
 * ## The judgment before the ending posts (#998)
 *
 * The closing is a handover: it says "the turn came back", and a newer claim or
 * dispatch between the read that decided the stop and this write makes that false —
 * the exact shape `domain/work/handback.ts` exists for. So the ending passes the
 * shared judgment first and a stand-down writes nothing: the newer flow owns the
 * turn, and its own ending will close the claim in its own words. An unreadable
 * thread stands the closing down too — the claim a cancelled run left is dead on the
 * read (`latestRequestOn` judges it by the run, which a cancellation finishes), so
 * the read-heal this module's doc names is what remains, and writing a handover
 * nobody could verify against the thread is the harm the judgment exists to prevent.
 *
 * The comment's id is written to `$GITHUB_OUTPUT` when it lands. The runner's release
 * step (#998's label move) names its anchor as "the ending THIS run wrote" — the
 * result step's on the ordinary endings, this one on a cancellation — and a comment
 * whose id goes nowhere leaves that anchor on the claim, where the run's own
 * `stopped` ending stands newer than it and the release wrongly stands down. So the
 * id travels, the same way the result step publishes its `comment_id`.
 *
 * Usage: report-cancelled-run.ts --number N --agent AGENT --ask ID --run-id ID
 */
import { parseArgs } from "node:util";
import { turnCommentBody } from "../../adapters/github/turn-comment.ts";
import { postCommentVerified } from "./lib/posted-comment.ts";
import { threadStandingOn } from "./lib/thread-standing.ts";
import { handbackStands } from "../../domain/work/handback.ts";
import { recoveryLines } from "../../domain/work/comment-command.ts";
import { defineScript } from "./lib/script-ref.ts";
import { writeStepOutput } from "./lib/step-output.ts";

export interface ReportCancelledRunArgs {
  number: string | number;
  agent: string;
  /** The ask this run claimed; `0` when it claimed none, which writes an answer to nothing. */
  ask?: string;
  "run-id"?: string;
}

export const ref = defineScript<ReportCancelledRunArgs>(import.meta.url);

export function cancelledNotice(agent: string): string[] {
  return [
    "Atomaton: this run was stopped — cancelled from outside — and it posted no report.",
    "Nothing was decided by it: whatever it reached — commits, pull requests, saved",
    "history — is whatever reached GitHub before the stop.",
    "",
    ...recoveryLines(agent),
  ];
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: {
      number: { type: "string" },
      agent: { type: "string" },
      ask: { type: "string" },
      "run-id": { type: "string" },
    },
  });

  if (!values.number || !values.agent) {
    console.error("usage: report-cancelled-run.ts --number N --agent AGENT [--ask ID] [--run-id ID]");
    process.exit(2);
  }

  // The judgment comes before the body: a stand-down writes nothing, so the body is
  // not built for a handover that will not post. The gate is the claim the run took —
  // `--ask` is what the ending answers, and a run that claimed nothing (#636's
  // claimless shape, which the step never runs for but the ids still arrive as `0`)
  // names no anchor, so the judgment is not asked and the plain record of a run that
  // stopped posts as it always did.
  const askId = Number(values.ask ?? 0) || 0;
  if (askId > 0) {
    const verdict = handbackStands({
      standing: threadStandingOn({ repo: process.env.GITHUB_REPOSITORY ?? "", number: values.number }),
      // Nothing machinery-side stands behind the head's checks for a stopped run.
      checksScope: "none",
      anchor: { newest: askId, ask: askId, ...(Number(values["run-id"] ?? 0) > 0 ? { run: Number(values["run-id"]) } : {}) },
    });
    if (!verdict.stands) {
      console.error(`the cancelled run's ending on #${values.number} stands down: ${verdict.why}`);
      console.error("the claim the run took is dead on the read (`latestRequestOn` judges it by this run), and the newer flow will speak for it");
      return;
    }
  }

  // A turn comment, unlike the limit notice: this one closes the claim the run took
  // at start, which is exactly what no other writer does on this path. The ending
  // carries the ask and the run id — the turn's identity closing (#285) — so the
  // thread's fold releases the claim instead of leaving it standing.
  const body = turnCommentBody({
    ended: "stopped",
    audience: "person",
    agent: values.agent,
    answers: Number(values.ask ?? 0) || 0,
    run: Number(values["run-id"] ?? 0) || 0,
    body: cancelledNotice(values.agent).join("\n"),
  });

  // The header carries `llm-context=exclude` already: this is addressed to the person
  // who stopped the run, and the next run can do nothing with it but carry it.
  //
  // Through the comments API rather than `gh issue comment`, the way the result step
  // posts: the id comes back directly, and the id is what the release step's anchor
  // names. The repository comes from the environment — this script is given a number
  // and nothing else — and it is passed on because the read-back below needs a path to
  // read.
  //
  // Written, then READ BACK, and the step goes red unless the thread holds the ending
  // whole (`lib/posted-comment.ts`). Exit status alone was the earlier answer, and it is
  // not the same question: a writer whose flag the CLI refuses exits before posting
  // anything, and that run then reported success with the claim standing and no comment
  // anywhere — the state this module exists to remove.
  const posted = await postCommentVerified({
    repo: process.env.GITHUB_REPOSITORY ?? "",
    number: values.number,
    body,
    what: `the cancelled run's ending on #${values.number}`,
  }).catch((e: unknown) => {
    // A comment that did not land leaves the claim standing — the exact state this
    // module exists to remove, with nobody coming to heal it — and the step is the last
    // chance the job has to say so. Red is the signal the thread was denied; the job's
    // own log is where the reason has to be, because the thread got nothing.
    console.error(`::error::${e instanceof Error ? e.message : String(e)}`);
    process.exitCode = 1;
    return undefined;
  });
  if (posted === undefined) return;
  // The id is the release step's anchor on a cancellation: the ending this run wrote,
  // which the label move rides behind. A comment that was stood down publishes nothing —
  // no post, no id — and the claim's ask stays the anchor.
  writeStepOutput({ comment_id: posted.id });
  console.error(`Posted comment ID: ${posted.id}`);
}

if (import.meta.main) void main();
