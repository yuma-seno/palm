/**
 * run-status.ts — has this run finished, according to GitHub?
 *
 * The claim a run writes at start names it (`atomaton:took=<ask> run=<run>`), and that id
 * is the only thing that can answer "is anybody still working here" from outside a run. A
 * thread that says an agent holds the turn is telling the truth about who TOOK it and
 * nothing about who is still there — a run killed by its context budget, a lost runner, a
 * timeout leaves the claim standing and no step inside the run can say so.
 *
 * `actions/runs/{id}` is the outside answer, and it is the same fact a run's own
 * `workflow_run` completion carries — only fetched rather than delivered. That difference
 * is the whole point: GitHub starts no workflow run for an event its own token triggered,
 * so a runner dispatched by the machinery never fires a `workflow_run` at all, which is why
 * the watch that listens for one has never seen the runs it exists for.
 *
 * Read-only, retried (a `ghRead`), and never throws: a status that could not be read is
 * reported as such, and the callers treat it as "not an answer" rather than as "not
 * running" — releasing a live run's lock is the harm, so the unreadable case must not
 * resolve to it.
 */
import { ghRead } from "./gh.ts";
import type { RunStatusRead } from "../../domain/work/stale-lock.ts";

/**
 * The one status GitHub reports for a run that is over.
 *
 * Named, and everything else reads as live: GitHub reports `queued`, `in_progress`,
 * `requested`, `waiting` and `pending` for a run that has not finished, so the ONE
 * value that means "over" is named here and a value this file has not seen must not
 * resolve to "nothing is running here" — that releases a live run's claim, which is
 * the harm `domain/work/stale-lock.ts` guards against.
 *
 * Compared exactly rather than case-folded: this is GitHub's own lower-case
 * vocabulary, and a value that is not it is a value this file has not seen.
 */
const FINISHED_STATUS = "completed";

/**
 * Whether GitHub's status word means the run is over.
 *
 * The one comparison, named because two reads need it now: the status of one run
 * (`readRunStatus`) and whether a node has any run that has not finished
 * (`node-lock.ts`'s `liveRunForNode`, #985). Every other word GitHub reports — `queued`,
 * `in_progress`, `requested`, `waiting`, `pending` — is a run that is not over, and a
 * second comparison written by hand is where one of them gets missed.
 */
export function runFinished(status: string): boolean {
  return status === FINISHED_STATUS;
}

/** One run's own state, as GitHub reported it at the moment of the read. */
export interface RunStateRead {
  /** False when the read did not answer; `why` then says what came back instead. */
  read: boolean;
  /**
   * GitHub's own status word — `queued`, `in_progress`, `completed` — or "" when the
   * read did not answer.
   *
   * The WORD rather than a verdict about it, because two readers ask different
   * questions of it: `readRunStatus` wants "is it over", and the expiry notice
   * (`expire-checks-wait.ts`) has to write what a run is doing without calling a
   * queued run "in progress" (#1158).
   */
  status: string;
  /** The conclusion word once the run is over, "" while it is not — and when unread. */
  conclusion: string;
  /** Why the read did not answer; "" when it did. */
  why: string;
}

/** GitHub's own answer for one run, as its state and — once over — its conclusion. */
export function readRunState(repo: string, runId: number): RunStateRead {
  const read = ghRead("api", `repos/${repo}/actions/runs/${runId}`);
  if (read.code !== 0) {
    const why = (read.stderr || read.stdout || `gh exited ${read.code}`).trim().split("\n")[0] ?? "";
    return { read: false, status: "", conclusion: "", why };
  }
  let body: { status?: unknown; conclusion?: unknown };
  try {
    body = JSON.parse(read.stdout || "{}") as typeof body;
  } catch {
    return { read: false, status: "", conclusion: "", why: "the run read did not answer JSON" };
  }
  const status = typeof body.status === "string" ? body.status.trim() : "";
  // An empty status is not an answer. GitHub's "resource not accessible" is a 403 and lands
  // above; this is the other shape of "nobody told me" — a response with no status in it.
  // Reading it as a live run would hold a dead lock forever, and reading it as finished
  // would release a live one, so it is neither.
  if (status === "") return { read: false, status: "", conclusion: "", why: "the run read returned no status" };
  const conclusion = typeof body.conclusion === "string" ? body.conclusion.trim() : "";
  return { read: true, status, conclusion, why: "" };
}

/** GitHub's own answer for one run, as whether the run is over. */
export function readRunStatus(repo: string, runId: number): RunStatusRead {
  const state = readRunState(repo, runId);
  return state.read ? { read: true, finished: runFinished(state.status) } : { read: false, why: state.why };
}
