#!/usr/bin/env bun
/**
 * notify-limit-reached.ts — Post a "the run reached its limit" comment on an
 * issue/PR, mentioning the notify login when known.
 *
 * ## The fallback, not the first word
 *
 * `post-result-comment.ts` posts the run's ending comment and already says the run
 * stopped and how to continue — including the mention, and the tool tally on its
 * footer. The runner asks that comment whether it named the person (its `notified`
 * output) and runs this notice only when it did not: when the comment was skipped,
 * when nobody is configured to mention, and when the mention was silenced by design
 * (a closed sub-issue). This used to run on every limit, so the common case was two
 * comments and two notifications for one event.
 *
 * ## What it carries, and what it does not
 *
 * One sentence: which agent, how it stopped, and the command that retries it. That is
 * the part a person acts on, and it is the whole reason this exists where the report
 * does not reach them — a run cut off before its final turn has a report to salvage,
 * and a failure has none at all.
 *
 * ## The judgment before the notice posts (#998)
 *
 * The notice is a person-ward handover: it says the run stopped and asks a person to
 * retry, which is the ball moving to a person. So it passes the shared handover
 * judgment (`domain/work/handback.ts`) before it writes — the same wiring
 * `report-cancelled-run.ts` and the four paths #1001 wired took — and a stand-down
 * posts nothing: something newer holds the turn, and its flow will speak for the run.
 *
 * The anchor is the run's own #285 identity (`--ask`/`--run-id`, the same ids the
 * claim and the result comment carried), plus `--ending-comment-id` — the ending
 * comment `post-result-comment` just wrote, when it wrote one. Two shapes, by whether
 * that comment exists:
 *
 *   - It exists (`notified` was false because the comment did not name a person — no
 *     notify configured, or the mention silenced on a closed node): the ending IS the
 *     run's word on the thread, and it is the word the notice rides behind.
 *   - It does not (the ending writer stood down on the same judgment, or its write
 *     failed): the claim is the run's word — the ask it still holds — and the ask is
 *     the anchor, the same shape `report-cancelled-run.ts` names.
 *
 * The checks are not read, and the scope is `none`: a limit ending is `spent` or
 * `looped` (`domain/work/turn.ts`'s `endingOf` answers both before its
 * awaiting-checks branch), so the runner arms no wait behind it (`armsChecksWait` is
 * the awaiting-checks park alone) and no verdict flow stands behind the head's checks
 * — the verdict that dispatched this run already spent itself. Reading the checks
 * here would be the reads the judgment cannot use, and a `concluded` scope would
 * stand down every notice on a pull request whose checks ever concluded — the
 * machinery validation runs that the verdict dispatched in the first place included.
 *
 * A run that claimed nothing (`ask=0`, the claimless shape #636 names) asks no
 * judgment either: nothing this run holds can be moved, and a handover judged on
 * nothing would stand down every run that reached here without a claim.
 *
 * The tally is NOT here. It is computed once, by `post-result-comment.ts`, and written
 * on that comment's footer: two scripts reading the same session to say the same thing
 * is the duplication this repository keeps deleting, and the copy that drifted would
 * be this one, on the path nobody reads. The cost is stated rather than hidden: on the
 * failure path where no result comment is posted, the tally is not on the thread at
 * all. The sentence above still is.
 *
 * ## Which runs it speaks for
 *
 * `reachedLimit` in `lib/post-result/ending.ts` — the clock, an iteration ceiling, the
 * repetition breaker, and the context window. The runner's gate reads that same answer
 * as the `limit_reached` output `read-run-ending.ts` publishes, because the four were
 * three here and on the workflow's own `if:` until the context window was added to the
 * domain and not to either list: a run that ran out of context got no notice at all,
 * and the one ceiling whose way out is the least obvious was the silent one.
 *
 * Usage: notify-limit-reached.ts --number N --agent AGENT [--notify LOGIN] [--ended-because runtime|iterations|loop|context_limit] [--ask ID] [--run-id ID] [--ending-comment-id ID]
 */
import { parseArgs } from "node:util";
import { threadStandingOn } from "./lib/thread-standing.ts";
import { handbackStands } from "../../domain/work/handback.ts";
import { withLLMContext } from "../../adapters/github/tags.ts";
import { defineScript } from "./lib/script-ref.ts";
import { howItWasCutShort } from "./lib/post-result/ending.ts";
import { postCommentVerified } from "./lib/posted-comment.ts";

export interface NotifyLimitReachedArgs {
  number: string | number;
  agent: string;
  notify?: string;
  /**
   * How the core says the run ended: `runtime`, `iterations`, `loop`, or `context_limit`.
   *
   * All four are one event to the caller -- the run stopped itself and a person has
   * to decide whether to retry -- and four different sentences, because what a person
   * does next differs. A run that looped is the one where retrying is most likely to
   * work, and saying "ran out of time" about it would send them to re-scope a task that
   * was never too big; a run that ran out of context needs a larger window or a smaller
   * task, which no amount of waiting supplies.
   */
  "ended-because"?: string;
  /**
   * The ask this run claimed (#285), the same value the claim and the result comment
   * carried. The judgment's anchor: the turn's identity, without which nothing this
   * run holds can be checked against the thread.
   */
  ask?: string;
  /** The run id beside the ask, the other half of the claim's identity. */
  "run-id"?: string;
  /**
   * The ending comment `post-result-comment` wrote moments ago, when it wrote one.
   * Present, it is the thread word this notice rides behind; absent, the claim is —
   * see the doc comment above for both shapes.
   */
  "ending-comment-id"?: string;
}

export const ref = defineScript<NotifyLimitReachedArgs>(import.meta.url);

async function main(): Promise<void> {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: {
      number: { type: "string" },
      agent: { type: "string" },
      notify: { type: "string" },
      "ended-because": { type: "string" },
      ask: { type: "string" },
      "run-id": { type: "string" },
      "ending-comment-id": { type: "string" },
    },
  });

  if (!values.number || !values.agent) {
    console.error("usage: notify-limit-reached.ts --number N --agent AGENT [--notify LOGIN]");
    process.exit(2);
  }

  // The judgment before the notice (#998), in the shape `report-cancelled-run.ts`
  // wired: the thread is read at the judgment through the canonical read, a stand-down
  // writes nothing, and the gate is the claim — a run that named none asks for nothing.
  // A stand-down is not a failure: the newer flow that took the turn will speak for the
  // run, and the notice would be a second, older word over it.
  const askId = Number(values.ask ?? 0) || 0;
  if (askId > 0) {
    // The word this notice rides behind: the ending comment when the ending writer
    // wrote one, the claim otherwise — both are this run's own words, and neither
    // may have been overtaken by the time the notice speaks.
    const endingId = Number(values["ending-comment-id"] ?? 0) || 0;
    const runId = Number(values["run-id"] ?? 0) || 0;
    const verdict = handbackStands({
      standing: threadStandingOn({ repo: process.env.GITHUB_REPOSITORY ?? "", number: values.number }),
      // Not read: a limit ending is a `spent`/`looped` one, and the runner arms no wait
      // behind it for a verdict flow to own.
      checksScope: "none",
      anchor: { newest: endingId > 0 ? endingId : askId, ask: askId, ...(runId > 0 ? { run: runId } : {}) },
    });
    if (!verdict.stands) {
      console.error(`the limit notice on #${values.number} stands down: ${verdict.why}`);
      console.error("something newer holds the turn, and its flow will speak for the run");
      return;
    }
  }

  // Tagged out of the model's context. This is addressed to a person -- it names
  // one, and asks them to retry -- and the next run can do nothing with it but
  // carry it.
  //
  // Carrying it is not free. Measured: three failed runs left a session of
  // 425 messages, and the fourth spent 348k prompt tokens over four iterations and
  // then gave up without following its instructions. The same instructions on a
  // fresh issue took 61k and completed. Failure notices are part of what filled
  // that up, and the direction is the wrong one -- failing makes the context
  // heavier, and a heavier context fails more.
  // The same words the result comment uses for the same ceilings, not a second table
  // of them: this had three (the clock, iterations, the repetition breaker) and said
  // "ran out of time" for everything else — including the context window, whose way out
  // is a larger `context_limit` or a smaller task rather than waiting less.
  const stopped = howItWasCutShort(values["ended-because"]);
  const notice = values.notify
    ? `@${values.notify} Atomaton: \`${values.agent}\` ${stopped}. Review the issue and comment \`/${values.agent}\` to retry.`
    : `Atomaton: \`${values.agent}\` ${stopped}. Comment \`/${values.agent}\` to retry.`;

  // Not a turn comment, deliberately: on this path `post-result-comment` has already
  // posted the run's report and written the ending (`limit`), and that is what answers
  // "whose turn is this node". A second ending here would say the same thing twice, and
  // a second `ENDED_TAG` is a lie about how many turns ended. This is a notice ABOUT the
  // ending, and the one thing on it is the sentence a person acts on.
  //
  // Written and READ BACK, and the step goes red when either half fails. It used to be
  // `gh issue comment` with its result dropped on the floor: a refused body exited the
  // CLI non-zero, the script ignored it, and the step reported success while the person
  // this notice exists to fetch was never told the run had stopped. The repository comes
  // from the environment, because this script is given a number and nothing else — the
  // read-back needs a path, and `gh`'s own default repository is the same value.
  await postCommentVerified({
    repo: process.env.GITHUB_REPOSITORY ?? "",
    number: values.number,
    body: withLLMContext("exclude", notice),
    what: `the limit notice on #${values.number}`,
  });
}

if (import.meta.main) void main();
