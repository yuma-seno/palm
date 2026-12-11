/**
 * node-lock.ts — the outside judgement about a node's lock, from the reads that answer it.
 *
 * A node's thread says an agent holds the turn. Whether that agent is still THERE is a
 * different question, answered by things the thread does not carry: whether the run the
 * claim names has finished (`actions/runs/{id}`), and — for a parked turn — whether the
 * work it waits on has closed.
 *
 * The same question exists with no claim at all (#985): the machinery put a request down
 * and no run has taken it up, so nothing can be asked about a run that never came and the
 * answer is whether one EXISTS. `standingAskOn` reads the thread for that ask and GitHub
 * for a run of the node that has not finished; `askFreshness` decides what the pair means.
 *
 * One spelling, because the callers that ask this question must not disagree about the
 * same node — the disagreement is the cost: one read releasing what another still calls
 * live, or the guard deleting under a lock another read has written off. The judgement
 * itself is `domain/work/stale-lock.ts`'s; this is the I/O that feeds it. `lockAbandoned`
 * is the guard's door into it, and it is the whole verdict: with the outside sweep gone,
 * the guard is where a missed park recovers on read, so a narrower reading of the verdict
 * here would leave the guard and the dispatch hold answering differently about parks.
 */
import { ghRead } from "./gh.ts";
import { readRunStatus, runFinished } from "./run-status.ts";
import { openUnderOf } from "./issue-links.ts";
import { readers, readAskState, endingWalkReaders, type AskComment, type ThreadLock } from "./thread.ts";
import { askStanding, isRequest, newestEventEntry } from "../../domain/work/thread.ts";
import { handoverOf } from "../../domain/work/handover.ts";
import { parseRunTitle } from "../../domain/work/run-report.ts";
import { lockVerdict, type LockVerdict, type RunPresenceRead, type StandingAsk } from "../../domain/work/stale-lock.ts";

/** What the guard asks: the lock it already read, and whether nobody is coming back for it. */
export function lockAbandoned(
  repo: string,
  number: string | number,
  lock: ThreadLock,
  nowMs: number,
  /** The run making the read — see `liveRunForNode`; required for the same reason. */
  ownRunId: number | undefined,
  /** The caller's own just-written comment, when it must not be read as the ask (#986). */
  excludeCommentId?: string | number,
): boolean {
  // Nothing claims the turn and nothing is parked on it: the node is a person's, or the
  // machinery's on a request no run took up. The second is the state a dispatch that
  // never fired leaves behind (#984), and `standingAskVerdict` is the one judgement
  // about it — read here rather than in each caller, so the guard and the dispatch
  // cannot come to different answers about the same node.
  if (lock.claim === undefined && lock.park === undefined) {
    return standingAskVerdict(repo, number, ownRunId, excludeCommentId).verdict === "release";
  }
  return (
    lockVerdict({
      claim: lock.claim,
      parked: lock.park !== undefined,
      parkedSince: lock.park?.at ?? "",
      awaitingChecks: lock.park?.awaitingChecks === true,
      openUnder: lock.park !== undefined ? openUnderOf(repo, number) : 0,
      run:
        lock.claim !== undefined && lock.claim.run > 0
          ? readRunStatus(repo, lock.claim.run)
          : { read: false, why: "the claim names no run" },
      nowMs,
    }) === "release"
  );
}

/**
 * The run making this read, from `GITHUB_RUN_ID`, so `liveRunForNode` does not count the
 * asker as a run that is coming (#985).
 *
 * `undefined` outside a run — unset, `0`, or unreadable — which is the honest answer:
 * there is no asker to exclude. The guard and the hand-off dispatch both ask from inside
 * a run whose own title names the node, so both pass this; a test that read its own CI
 * run id as the asker would answer "a run is coming" with the suite that is asking, and
 * the test harness removes the variable for exactly that reason.
 */
export function askingRunId(): number | undefined {
  const parsed = Number((process.env.GITHUB_RUN_ID ?? "").trim());
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

/**
 * The three workflows whose runs can take a node's turn, by file name.
 *
 * The same three the run watch triggers on (`atomaton-run-watch.wac.ts`), for the same
 * reason: the runner's own runs are the continuations a chain dispatches, and the two
 * entry workflows are the runs that START one — GitHub records no run for a CALLED
 * workflow, so a person's command's first run exists only as its caller's run.
 *
 * File names rather than the display names the watch uses, because `gh run list
 * --workflow` passes the value straight into `/actions/workflows/{workflow}/runs`, which
 * resolves a file name or a numeric id and not a display name.
 */
const TURN_WORKFLOWS = ["atomaton-runner.yml", "atomaton-entry.yml", "atomaton-manual-comment.yml"] as const;

/**
 * Whether GitHub lists a run for `number` that has not finished — queued or running —
 * and `read: false` when the listing could not be answered.
 *
 * Every run of those workflows is read, and the node comes out of the display title the
 * same way `parseRunTitle` reads it for the run watch: the runner's
 * "`agent` on `#N`" and the entry workflows' "`#N`". A title of any other shape is not a
 * node's run and is stepped over.
 *
 * ## The run that is asking is not a run that is coming
 *
 * `ownRunId` is the run making this read — `GITHUB_RUN_ID` — and it is excluded, because
 * the question is asked from INSIDE one of these very workflows: the guard is a step of
 * `atomaton-manual-comment`, whose issue runs are titled `#N`, and the hand-off dispatch
 * runs inside the runner. Counting the asker would answer "a run is coming" with the run
 * that is asking, always, and the device would never fire on the shape it exists for
 * (#984). It is a required argument rather than an optional one for the same reason: a
 * default here would let a caller leave the exclusion out and get a read that is quietly
 * always `live`, which is the defect and not a missing feature.
 *
 * Excluding it belongs in this function and not in the caller: a caller that filtered the
 * listing itself would be writing the second copy of "which runs are this node's".
 *
 * Fifty per workflow is enough and is not a bound on correctness: the runner's
 * concurrency group is per node (`atomaton-${{ inputs.type }}-${{ inputs.number }}`), so a
 * run queued for a node is at most one dispatch behind the node's previous run, and
 * `gh run list` answers newest first.
 *
 * A listing that failed, and one that is not the JSON it should be, are `read: false`:
 * this is the read that decides whether a dispatch's run is coming, and "the question
 * could not be asked" must not arrive as "no run exists".
 */
export function liveRunForNode(repo: string, number: number, ownRunId: number | undefined): RunPresenceRead {
  for (const workflow of TURN_WORKFLOWS) {
    const read = ghRead(
      "run",
      "list",
      "--repo",
      repo,
      "--workflow",
      workflow,
      "--limit",
      "50",
      "--json",
      "databaseId,displayTitle,status",
    );
    if (read.code !== 0) {
      return { read: false, why: (read.stderr || read.stdout || `gh exited ${read.code}`).trim().split("\n")[0] ?? "" };
    }
    let runs: unknown;
    try {
      runs = JSON.parse(read.stdout || "[]");
    } catch {
      return { read: false, why: "the run listing was not JSON" };
    }
    if (!Array.isArray(runs)) return { read: false, why: "the run listing was not a list" };
    for (const raw of runs) {
      if (typeof raw !== "object" || raw === null) continue;
      const run = raw as Record<string, unknown>;
      if (typeof run.displayTitle !== "string" || typeof run.status !== "string") continue;
      // An id the listing did not carry cannot be the asker, so it is counted: reading it
      // as ours would assume the one fact this read exists to establish.
      if (typeof run.databaseId === "number" && run.databaseId === ownRunId) continue;
      if (parseRunTitle(run.displayTitle)?.number !== number) continue;
      if (!runFinished(run.status)) return { read: true, live: true };
    }
  }
  return { read: true, live: false };
}

/** The newest request standing on a node's thread, with what became of it (#985). */
export function standingAskOn(
  repo: string,
  number: string | number,
  ownRunId: number | undefined,
  /**
   * A comment that is not the ask, excluded from the walk (#986).
   *
   * The dispatch that asks this question has just posted its own marker, and that marker
   * is the newest request on the thread — judging it would judge this dispatch's own "a
   * run is coming" and never reach the ask it is refused by. `checkDispatchMarker`
   * excludes the same comment from its read, for the same reason.
   */
  excludeCommentId?: string | number,
): StandingAsk | undefined {
  const comments = readAskState(repo, number).comments;
  // A machinery hold is the newest work on the node: a validation is running and its
  // verdict decides what happens next (#965). It is a turn event (`isMachineryHold`) but
  // not a `request` to `isRequest`, so the walk below would step past it to a request the
  // validation is already acting on and call that stranded while a run is on it. No ask
  // is stranded here; the caller's own `hold` answers.
  const newestEvent = newestEventEntry(comments, readers);
  if (newestEvent !== undefined && readers.isMachineryHold(newestEvent.body)) return undefined;
  const ask = newestRequest(comments, excludeCommentId);
  // Nothing on the thread asks for a run, so there is no ask to be stranded and the node
  // is a person's — which is what the callers answer before this question existed.
  if (ask === undefined) return undefined;
  const status = askStanding(comments, readers, ask.id);
  const bodies = comments.map((comment) => comment.body);
  return {
    ask: ask.id,
    agent: readers.requestedAgent(ask.body),
    human: ask.isHuman,
    at: ask.createdAt,
    claimed: status === "claimed",
    answered: status === "answered",
    settled: handoverOf(bodies, endingWalkReaders, ask.id).state === "wrapped-up",
    run: liveRunForNode(repo, Number(number), ownRunId),
  };
}

/**
 * The stranded-ask half of the lock judgement, and the ask it is about (#986).
 *
 * `lockAbandoned` answers the same question as a boolean, which is all the guard needs; a
 * dispatch needs the ask's id too, because going ahead past a dead request means taking it
 * off the thread — a person's command down through the take-down (#822), the machinery's
 * ask settled with the `wrapped-up` record its one writer owns. Both callers go through
 * the `lockVerdict` call here, so the answer comes from `domain/work/stale-lock.ts` once
 * and neither of them spells the judgement again.
 *
 * `standing` absent means nothing asks for a run on the node, which `lockVerdict` answers
 * as a person's turn: there is nothing stranded and nothing to settle.
 */
export function standingAskVerdict(
  repo: string,
  number: string | number,
  ownRunId: number | undefined,
  excludeCommentId?: string | number,
): { readonly standing: StandingAsk | undefined; readonly verdict: LockVerdict } {
  const standing = standingAskOn(repo, number, ownRunId, excludeCommentId);
  return {
    standing,
    verdict: lockVerdict({
      claim: undefined,
      parked: false,
      parkedSince: "",
      openUnder: 0,
      ...(standing === undefined ? {} : { standing }),
      // No claim was read, so there is no run of one to ask GitHub about. The presence
      // read inside `standingAskOn` is the whole outside question this shape has.
      run: { read: false, why: "there is no claim, so there is no run of one to ask about" },
      nowMs: Date.now(),
    }),
  };
}

/**
 * The newest comment asking for a run, or nothing when none does.
 *
 * `isRequest` — a person's command or the machinery's marker — the same pair the
 * outstanding and superseded questions read, and it is the NEWEST one because that is the
 * request the machinery is working with. An older ask with a newer one behind it is not
 * the ball at all, so taking the newest is how "nothing newer stands" is answered here,
 * and the judgement needs no comparison of its own that could drift from this one.
 *
 * Quotations are stepped over, the rule every walk here applies: the notice preserving a
 * removed command carries its text verbatim, and a `/agent` line inside it is the deleted
 * author's words rather than a live request.
 *
 * `excludeCommentId` is the caller's own write — see `standingAskOn`.
 */
function newestRequest(comments: readonly AskComment[], excludeCommentId?: string | number): AskComment | undefined {
  const excluded = String(excludeCommentId ?? "").trim();
  for (let index = comments.length - 1; index >= 0; index -= 1) {
    const entry = comments[index]!;
    if (excluded !== "" && String(entry.id) === excluded) continue;
    if (entry.quoted === true) continue;
    if (isRequest(entry.body, readers)) return entry;
  }
  return undefined;
}
