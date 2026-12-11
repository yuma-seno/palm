/**
 * progress.ts — stopping a chain that is not getting anywhere, rather than one
 * that is merely long.
 *
 * # Why a count of runs is the wrong thing to count
 *
 * A count of runs is a proxy and a poor one in both directions. One chain spent 2,299k
 * tokens and **finished the work**; a pointless loop can spend 30k and finish nothing.
 * Cutting on volume stops the large legitimate job and lets the small useless one run.
 *
 * The direct signal is simpler: **did the run change anything?** An engineer that
 * ran and pushed nothing changed nothing. Two of those in a row is repetition, and
 * it fires sooner than any run-count limit while leaving a long piece of real work
 * alone.
 *
 * # Counted from the comments, not stored
 *
 * The counter that used to live in `session.json` could not reach 1: it reset
 * whenever the run saw a new GitHub event, and every run posts a comment, so the run
 * after it reset the count and started over. So each result comment carries what the
 * run did (`CHANGED_TAG`), and this walks backwards over them -- there is no counter
 * to reset, no session field to migrate, and no input a test can pass that the
 * workflow could not.
 *
 * # What ends the walk
 *
 * Anything that is not an agent result comment saying it changed nothing. A person's
 * comment, a comment from the machinery -- "PR #N created" -- or a result
 * comment that did change something, all stop it.
 *
 * That is deliberately generous. A run that ends by creating a pull request posts
 * no result comment at all (its tool posts one instead), so its progress would
 * otherwise be invisible and the runs either side of it would look consecutive.
 * Stopping at anything unrecognised means this under-fires rather than over-fires,
 * and under-firing is the right direction: the cost of missing one loop is some
 * wasted runs, and the cost of interrupting real work is real work interrupted.
 *
 * An issue and a pull request count separately, on purpose: a chain that moves from
 * one to the other starts again from zero, because the comments are on a different
 * object. Opening a pull request IS progress.
 */
import { resolveLimit } from "./limits.ts";

/**
 * The subset of a GitHub comment this decision reads.
 *
 * The body, because the tags on it say what the run did. Who wrote it is not read:
 * a body that is not a result comment reporting no change ends the walk whether a
 * person or the machinery wrote it.
 */
export interface ChainComment {
  /** The comment body, which carries the tag saying what its run changed. */
  body?: string;
}

/**
 * How many consecutive runs may change nothing before a person is asked.
 *
 * Two. One run that changes nothing is ordinary -- an agent that investigated and
 * reported, or one that was asked a question. Two in a row, with nothing else
 * happening in between, is the shape of an agent going round.
 *
 * Exported because the comment a person receives names it, and a literal spliced
 * in somewhere else is how that message comes to quote a number that is not the
 * limit in force.
 */
export const DEFAULT_NO_PROGRESS_LIMIT = 2;

/**
 * Consecutive agent result comments, newest first, that report changing nothing.
 *
 * `comments` oldest first, as the API returns them. `isNoChangeResult` is passed in
 * so the tag format stays in `adapters/github/tags.ts` and this stays a pure function of its
 * inputs.
 */
export function runsWithoutChange(
  comments: readonly ChainComment[],
  isNoChangeResult: (body: string) => boolean,
): number {
  let runs = 0;
  for (let i = comments.length - 1; i >= 0; i--) {
    if (!isNoChangeResult(comments[i]?.body ?? "")) break;
    runs++;
  }
  return runs;
}

/**
 * Whether enough runs have changed nothing to stop and ask.
 *
 * `>=` rather than `>`: a limit of 2 allows two and refuses the dispatch that would
 * start a third. The run that hits it still finishes and still reports; only the
 * handoff is withheld.
 */
export function noProgressLimitReached(runs: number, limit: number): boolean {
  return runs >= limit;
}

/**
 * A limit from configuration, or the default.
 *
 * The rule is `limits.ts`'s, shared with every other limit in the project: zero and
 * negatives mean the default rather than "never stop".
 */
export function resolveNoProgressLimit(configured: unknown): number {
  return resolveLimit(configured, DEFAULT_NO_PROGRESS_LIMIT);
}

export interface StopDecision {
  stop: boolean;
  /** The sentence a person reads, naming the limit that stopped it. */
  reason?: string;
}

/**
 * `1 agent run`, `2 agent runs`.
 *
 * The sentence below quotes a count a person sees exactly once, and it reads wrong at
 * one: "The last 1 agent runs changed nothing". A count that can be one has to be
 * written for one.
 */
function counted(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}

/**
 * Whether the chain has to stop, and what to tell the person.
 *
 * One function rather than a condition in the workflow, because the message and the
 * decision have to agree. The escalation comment carries this sentence as `stop_reason`
 * instead of building one, so the explanation is the same fact as the decision rather
 * than a second reading of it.
 */
export function stopReason(counts: { runsWithoutChange: number; noProgressLimit: number }): StopDecision {
  if (noProgressLimitReached(counts.runsWithoutChange, counts.noProgressLimit)) {
    return {
      stop: true,
      reason:
        `The last ${counted(counts.runsWithoutChange, "agent run")} changed nothing — no commit was pushed by any of them ` +
        `(limit ${counts.noProgressLimit}). Repeating a run that changes nothing is unlikely to start changing something, ` +
        `so the next automatic handoff has been withheld.`,
    };
  }
  return { stop: false };
}
