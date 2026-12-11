/**
 * thread-standing.ts — the canonical read, wired to GitHub (#1066).
 *
 * `domain/work/thread-standing.ts` is the shape and the fold; this is the same entry
 * with real readers behind it. Every person-ward judgment asks this one function at the
 * moment of the act, so "the path re-read the thread immediately before it judged" is a
 * grep for `threadStandingOn` rather than eight call sites each assembling its own view
 * of the node — a snapshot from the top of the script, a read folded into its own shape,
 * or its word about what it had just written.
 *
 * The three reads and their failures:
 *
 *   - the thread — `readRunWatchThread`, whose failure is logged and handed on as
 *     `undefined`, which the canonical read answers `readable: false`;
 *   - the node's closure — `readTargetState`, left out where a closed node is the
 *     caller's own label bend (#352);
 *   - the head's required checks — `checksOnHead`, left out where nothing machinery-side
 *     stands behind them, and `undefined` when the pull request could not be read.
 */
import { readPullRequest } from "../../../adapters/github/pull-request.ts";
import { readTargetState } from "../../../adapters/github/target-state.ts";
import { readRunWatchThread, readers } from "../../../adapters/github/thread.ts";
import type { WatchComment } from "../../../domain/work/run-report.ts";
import { readThreadStanding, type CheckStanding, type ThreadStanding } from "../../../domain/work/thread-standing.ts";
import { checksOnHead } from "./handoff-validation.ts";

/** The node a handover is judged on, and which of the two extra reads are its question. */
export interface ThreadStandingSource {
  readonly repo: string;
  readonly number: string | number;
  /**
   * Read the head's required checks. The paths that park a turn on a verdict need it;
   * a handover with nothing machinery-side behind the checks leaves it out.
   */
  readonly checks?: boolean;
  /**
   * Read the node's closure — the default. A path whose closed case is its own label
   * bend (#352: `applyTurnLabels` strips both labels off a closed target) passes
   * `false`, because standing its handover down over closure would leave the guard on a
   * node nobody will ever work.
   */
  readonly nodeClosed?: boolean;
}

/**
 * What the thread says now, read from GitHub by this call.
 *
 * The reads happen here and not at the caller's top: a caller that read first and handed
 * the snapshot over is answering about a thread that may have moved, which is the
 * residue #1066 removes.
 */
export function threadStandingOn(source: ThreadStandingSource): ThreadStanding {
  const number = String(source.number);
  return readThreadStanding({
    readers,
    thread: () => readThread(source.repo, number),
    ...(source.nodeClosed === false ? {} : { nodeClosed: () => nodeIsClosed(source.repo, number) }),
    ...(source.checks === true ? { checks: () => checksHaveConclusion(source.repo, number) } : {}),
  });
}

/** The node's comments, or `undefined` with the reason in the log when the read failed. */
function readThread(repo: string, number: string): readonly WatchComment[] | undefined {
  try {
    return readRunWatchThread(repo, number).entries;
  } catch (error) {
    console.error(`::warning::could not read the thread on #${number}: ${(error as Error).message}`);
    return undefined;
  }
}

/** Whether the node closed. An unreadable state is not a closed one. */
function nodeIsClosed(repo: string, number: string): boolean {
  const state = readTargetState(number, repo);
  return state.known && state.state !== "open";
}

/** The head's required checks, or `undefined` when the pull request could not be read. */
function checksHaveConclusion(repo: string, number: string): readonly CheckStanding[] | undefined {
  const pr = readPullRequest<{ headRefOid?: string; baseRefName?: string }>(repo, Number(number), [
    "headRefOid",
    "baseRefName",
  ]);
  if (!pr.known) return undefined;
  return checksOnHead(repo, pr.value);
}
