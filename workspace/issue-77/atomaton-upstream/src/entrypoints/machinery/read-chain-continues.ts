#!/usr/bin/env bun
/**
 * read-chain-continues.ts — is a run this turn started still on its way, as the
 * threads say.
 *
 * Usage: read-chain-continues.ts --repo OWNER/NAME --number N --type issue|pr
 *          [--merged true]
 *
 * Writes two step outputs:
 *
 *   chain_continues         `true` when a dispatch nobody has taken up is still coming
 *   chain_continues_unread  `true` when that could not be read at all
 *
 * ## Why this is its own step
 *
 * Two steps need this fact and they run in an order that forbids one from feeding the
 * other: `post-result-comment.ts` writes the ending onto the thread, and
 * `decide-turn-ending.ts` decides the label from it, and the comment posts first. One
 * read, before both, so the tag and the label name the same ending — the rule
 * `read-open-under.ts` settled for the park (#1118).
 *
 * ## The fact it reads, in place of the run's own log
 *
 * It used to be a grep over the run's ops log — `"op":"dispatch"` present meant "a
 * chain continues" — and that is a fact about what the run DID, not about whether
 * anything is coming (#1105). What replaces it is the thread's own answer: an ask
 * stands with no run claiming it (`stale-lock.ts`'s `StandingAsk`, the read the guard
 * and the dispatch hold already make), so the dispatched run has not arrived yet.
 *
 * Two threads carry that ask, and both are read off links rather than off the log:
 *
 *   - this node's own — a dispatch along this node's chain, whose ask stands until a
 *     run claims it;
 *   - the issue a merged pull request DELIVERS to, which this run wakes through
 *     `dispatchPostMergeAgent` (#449). A pull request is a leaf, and the issue it
 *     belongs to is the `atomaton:parent-issue` tag in its body — the same tag
 *     `merge_pr` reads when it decides where the post-merge run goes.
 *
 * The deliver target is read only for a merge (`--merged`), because that is the one
 * thing a run on a pull request does that wakes a run somewhere else. A pull request
 * under review whose parent happens to have a request standing has nothing to do with
 * this turn.
 *
 * ## Unreadable is its own answer
 *
 * "Nothing is coming" and "nobody could tell" end a turn differently — the first hands
 * the node back to a person, the second holds it — so they cannot both be `false`. A
 * read that failed is published beside the answer, and the ending reads it as the hold:
 * the label stays, and the person is told nothing about nothing running. That hold is
 * re-judged the next time the node is read, on the grace `stale-lock.ts` already gives
 * a stranded ask (`ASK_RUN_GRACE_MINUTES`), so a dispatch that really died is released
 * rather than held forever.
 */
import { parseArgs } from "node:util";
import { askingRunId, standingAskOn } from "../../adapters/github/node-lock.ts";
import { readPullRequest } from "../../adapters/github/pull-request.ts";
import { PARENT_ISSUE_TAG } from "../../adapters/github/tags.ts";
import { dispatchStillComing } from "../../domain/work/stale-lock.ts";
import { isTrue } from "./lib/flags.ts";
import { defineScript } from "./lib/script-ref.ts";
import { writeStepOutput } from "./lib/step-output.ts";

export interface ReadChainContinuesArgs {
  repo: string;
  number: string;
  type?: string;
  merged?: string;
}

export const ref = defineScript<ReadChainContinuesArgs>(import.meta.url);

/** What one node's thread said: a run is coming, is not, or could not be read. */
type Coming = "coming" | "none" | "unknown";

/**
 * One node's answer, and the thread read's failure is an answer of its own.
 *
 * `standingAskOn` throws when the comments cannot be listed — that read is the one
 * every thread decision stands on, and a silent empty list would say "nothing asks"
 * about a thread nobody could see. Here that failure is `unknown`, which holds: an
 * empty step output would say the same thing as a thread with no ask on it, and the
 * two are opposite answers.
 */
function coming(repo: string, number: string | number): Coming {
  try {
    return dispatchStillComing(standingAskOn(repo, number, askingRunId()), Date.now());
  } catch (error) {
    console.error(`read-chain-continues: #${number} could not be read: ${(error as Error).message}`);
    return "unknown";
  }
}

/**
 * The issue this pull request delivers to, from the tag its body carries.
 *
 * `undefined` when the body names none — a pull request opened outside Atomaton, or
 * one whose tag a person removed — which is the same answer as an issue with nothing
 * dispatched onto it: this run woke nobody there.
 */
function deliveredTo(repo: string, number: string): { issue: number } | { unread: string } | undefined {
  const read = readPullRequest<{ body?: string }>(repo, Number(number), "body");
  if (!read.known) return { unread: read.why };
  const issue = PARENT_ISSUE_TAG.readProse(read.value.body ?? "");
  return issue === undefined ? undefined : { issue };
}

/**
 * Two nodes' answers as one, one thread each: a run is coming if either says so, and
 * `unknown` only when neither does. "Both said no" is the only `none` — an unreadable
 * second thread while the first has a run on its way is not a reason to forget it.
 */
function strongest(answers: readonly Coming[]): Coming {
  if (answers.includes("coming")) return "coming";
  if (answers.includes("unknown")) return "unknown";
  return "none";
}

function main(): void {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: {
      repo: { type: "string" },
      number: { type: "string" },
      type: { type: "string" },
      merged: { type: "string" },
    },
  });
  if (!values.repo || !values.number) {
    console.error("read-chain-continues: --repo and --number are required");
    process.exit(2);
  }

  const answers: Coming[] = [coming(values.repo, values.number)];
  const why: string[] = [];
  if (values.type === "pr" && isTrue(values.merged)) {
    const target = deliveredTo(values.repo, values.number);
    if (target === undefined) answers.push("none");
    else if ("issue" in target) answers.push(coming(values.repo, target.issue));
    else {
      answers.push("unknown");
      why.push(target.unread);
    }
  }

  const answer = strongest(answers);
  writeStepOutput({
    chain_continues: String(answer === "coming"),
    chain_continues_unread: String(answer === "unknown"),
  });
  console.error(
    answer === "unknown"
      ? `read-chain-continues: the dispatch check for #${values.number} could not be read${why.length > 0 ? `: ${why.join("; ")}` : ""}; the turn is held`
      : `read-chain-continues: #${values.number} ${answer === "coming" ? "has a run on its way" : "has no run on its way"}`,
  );
}

if (import.meta.main) main();
