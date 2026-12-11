/**
 * run-holding.ts — whether a run holds a node, asked at the moment a receipt is written
 * (#1051).
 *
 * ## Why not the tree's `running`
 *
 * `runInFlight` answers "should a run be expected here", and it counts a request nobody
 * has picked up yet. A receipt that says "it will stop after its current step and report
 * here when it has" is speaking about a run that is watching the thread — and a run polls
 * for a stop from its own start, so one that has not started yet never sees the tag this
 * sentence promises will reach it.
 *
 * The open claim is that run: the `atomaton:took` a run writes when it starts, with no
 * ending answering it. `openClaimStopState` in `adapters/github/thread.ts` is that
 * question already asked of a thread, and it is what the pull-request close judges its
 * stop by — so a stop's sentence and a stop's own gate cannot come to different answers.
 *
 * ## Why a failed read is `unknown` and not `idle`
 *
 * "Nobody could tell" and "nothing is there" are the two answers a person acts on
 * differently, and turning the first into the second is how a receipt tells somebody no
 * run was working on a node while one was. So the failure is logged where it happens and
 * carried on as its own answer.
 */
import { openClaimStopState } from "../../../adapters/github/thread.ts";
import type { RunHolding } from "../../../domain/work/work-tree.ts";

/** Whether a run holds `number` now, read by this call. */
export function runHoldingOn(source: { repo: string; number: string | number }): RunHolding {
  try {
    return openClaimStopState(source.repo, source.number).claimed ? "run" : "idle";
  } catch (error) {
    console.error(`::warning::could not read the thread on #${source.number}: ${(error as Error).message}`);
    return "unknown";
  }
}
