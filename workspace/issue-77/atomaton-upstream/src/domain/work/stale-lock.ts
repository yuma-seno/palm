/**
 * stale-lock.ts — is the lock on a node still held by something that can release it?
 *
 * ## The state this exists for
 *
 * A run says it took the turn (`atomaton:took=<ask> run=<run>`), and every reader treats
 * that line as "an agent is working" until an ending answers the same ask. A run that
 * dies before it answers — the context budget, a lost runner, a timeout — leaves the
 * claim standing, and the claim then holds the node forever: the guard reads it as a
 * live run and removes what a person writes next, so there is no way in, and no run
 * arrives that could release it. A park (`atomaton:ended=waiting`) is the same shape one
 * step later: the turn is held open for a resume the aggregation is supposed to deliver,
 * and if that resume never comes the node waits for a parent that is not coming.
 *
 * The same shape exists with no claim at all, and that is #985's node: a request the
 * machinery put down — a person's command whose dispatch went out, a marker, a hand-off's
 * result comment — that no run ever took up. Nothing on the thread is wrong, nothing is
 * claimed, and the guard still removes every comment a person writes, because the ball is
 * the machinery's and a run is "coming". It is coming from a dispatch that did not fire,
 * so nothing but a read can ever say so.
 *
 * ## Run facts first, the clock only where a run cannot answer
 *
 * The evidence that a lock is dead is the RUN, not the clock: a claim names the run that
 * took it, and GitHub says whether that run has finished. Finished + no release is the
 * whole of "nobody is coming", and it needs no timer — a run that ended ten seconds ago
 * is as dead as one that ended ten days ago. So run facts are the primary signal, and
 * the timer exists for the states run facts cannot speak to:
 *
 *   - a claim whose `run` is 0 — an older format, or one written outside any run.
 *     `CLAIM_WITHOUT_RUN_MINUTES` is then the only thing saying "this has sat too long".
 *   - a park. Its run has ALWAYS finished by definition (it ended inside a
 *     child-starting call), so "the run is over" says nothing about whether the
 *     aggregation is about to collect it. `PARK_COLLECTION_MINUTES` is that grace.
 *   - an ask nobody has claimed. There is no run to ask about, so the question is
 *     whether one EXISTS for the node — the outside read — and the grace behind it is
 *     the window in which a dispatch's run is real and not yet visible
 *     (`ASK_RUN_GRACE_MINUTES`).
 *
 * All three constants are far longer than the thing they wait for, because the two errors
 * are not symmetric: holding a dead lock one read longer costs nothing but the read, while
 * releasing a live one removes the guard from a node a run is working on — the
 * interruption the guard exists to close.
 *
 * `unknown` is a third answer rather than a silent `fresh`: a read that failed is not an
 * answer, and every reader says so instead of acting on a guess — the guard keeps the
 * person's comment, the dispatch hold keeps its refusal, and the claim path keeps its
 * back-off.
 *
 * ## Why one rule
 *
 * The dispatch hold (`latestRequestOn`), the claim path (`claim-turn.ts`'s dead-claim
 * exception) and the guard (which must not delete a person's comment under a live
 * lock) are actions taken on ONE judgement. Multiple spellings of it would drift, and
 * the drift is exactly the disagreement that costs a person their comment or leaves a
 * node locked: one caller releasing what another still calls live. So the judgement
 * lives here and every caller asks it — the dispatch hold and the guard through
 * `lockVerdict`, the claim path through `claimFreshness`, and the machinery's unclaimed
 * ask through the same `lockVerdict` and its `askFreshness` (#985).
 *
 * Pure: instants arrive as arguments (`nowMs`), never from the clock.
 */

/**
 * How a lock's liveness reads.
 *
 * - `fresh` — something may still be holding it: the run is not finished, the claim is
 *   too recent to call, or a run for the node is queued or on its way.
 * - `stale` — the run that took the turn has finished and nothing released it, or nothing
 *   at all took the ask and nothing is left that could.
 * - `unknown` — the question could not be answered (an unreadable run, an unreadable
 *   time). Not an answer, and neither caller acts on it.
 */
export type LockFreshness = "fresh" | "stale" | "unknown";

/**
 * What is known about a run, or why it could not be read.
 *
 * `finished` rather than a status word. Which word a forge reports for a run that is
 * over belongs to that forge, and it is translated where the run is read
 * (`adapters/github/run-status.ts`); what a lock decision needs is the answer alone.
 *
 * The unreadable case is a third answer rather than either of the two: a run nobody
 * could ask about is not a run that has stopped.
 */
export type RunStatusRead =
  | { readonly read: true; readonly finished: boolean }
  | { readonly read: false; readonly why: string };

/**
 * How long a claim that names no run id is trusted before it is called stale.
 *
 * The fallback, and only that: a claim naming a run is judged by the run. Six hours,
 * because the longest a run may live is the runner job's own 240-minute bound and a
 * queued one can sit behind that a while longer.
 */
export const CLAIM_WITHOUT_RUN_MINUTES = 360;

/**
 * How long a parked turn is given for the aggregation to collect it.
 *
 * A park holds the turn open on purpose (#208): the run ended inside a child-starting
 * call, and the parent is re-invoked when the last child closes — seconds after it
 * closes, through its own path. So a park with nothing open under it that has survived
 * this long has missed that path, and half an hour bounds a missed park without
 * crowding the aggregation while it works.
 */
export const PARK_COLLECTION_MINUTES = 30;

/**
 * How long a turn that ended `awaiting-checks` is given before its hold is called dead.
 *
 * The same shape as a park — a `waiting` ending with its claim still open — and a
 * different wait (#937, #965). An aggregation collects a park seconds after the last
 * child closes; this one waits on a VALIDATION, whose CI wait defaults to 2400s and whose
 * job has a 45-minute ceiling. Given `PARK_COLLECTION_MINUTES`, a live validation's lock
 * was released at the half-hour: the guard kept a person's comment that the verdict was
 * about to act on, which is the interruption the guard exists to close. So this grace
 * covers that ceiling with a margin, and a validation that really died recovers on it.
 */
export const AWAITING_CHECKS_GRACE_MINUTES = 50;

/**
 * How long an ask that nothing has claimed is trusted before "no run is coming" is
 * believed (#985).
 *
 * The window is not the clock's: a dispatched run is the evidence, and the two reads that
 * would see it both miss a legitimate one for a while. The Actions run index lags a
 * dispatch by seconds, and a pull request's command goes through validation first — a run
 * whose title names no node (`atomaton-manual-comment` writes the workflow's own name on
 * a pull request, deliberately, see its `run-name`), so it is invisible to the read that
 * answers this. The second is the longer wait, and it is the same wait
 * `AWAITING_CHECKS_GRACE_MINUTES` already bounds — a validation holding a node for its
 * CI, whose wait defaults to 2400s under a 45-minute job ceiling — so the number is taken
 * from there rather than restated. Two numbers for one wait drift, and the drift here is
 * a person's comment and a dispatch decided against a run that was coming.
 */
export const ASK_RUN_GRACE_MINUTES = AWAITING_CHECKS_GRACE_MINUTES;

/** The claim a node's thread leaves open: which ask, which run, and when it was taken. */
export interface ClaimLock {
  /** The ask comment id the run claimed. */
  readonly ask: number;
  /** The run that took it — `0` when the claim names none, which is what the fallback is for. */
  readonly run: number;
  /** When the claim was written, as GitHub's `created_at`. Empty when the read had none. */
  readonly at: string;
}

/**
 * What is known about a run for a node that has not finished — or why it could not be read.
 *
 * The same two answers as `RunStatusRead`, for the same reason: a read that failed is not
 * "no run", so it is its own answer rather than either of the others. `live` is the
 * question a lock asks of a run that has not taken the turn: GitHub lists it queued or in
 * progress, so somebody may still arrive.
 */
export type RunPresenceRead =
  | { readonly read: true; readonly live: boolean }
  | { readonly read: false; readonly why: string };

/**
 * A request standing on a node's thread with no run claiming it — `handover.ts`'s
 * `unclaimed`, the state the guard reads as the machinery's ball — and what the thread and
 * GitHub say became of it (#985).
 *
 * Every field is a comparison against a record the thread carries, never an estimate: the
 * ask's id is what a claim, an ending and a settlement name, and the flags are what those
 * records say about THAT id. Collapsing any of them into a time would be the guess this
 * file exists to remove.
 *
 * Which ask stands is not a field, and cannot be: the read that produces this takes the
 * NEWEST request on the thread, so an ask with a newer request behind it is not this one
 * at all — that newer ask is the ball, and it is judged on its own facts. That is a
 * precondition of the shape, not something to check again here: a caller that judged an
 * ask it found earlier would be judging a dead letter, and the freshness it gets back says
 * so about the wrong comment.
 */
export interface StandingAsk {
  /** The ask comment's id — the name every record about it carries. */
  readonly ask: number;
  /**
   * The agent it asks for, as the comment names it — `/engineer`, or a dispatch
   * marker's `agent=`, which `readers.requestedAgent` parses with the same rules.
   *
   * A dispatch reads it to tell a dead ask from one it IS the run for: the ask this
   * dispatch is about to execute is not one nothing is coming for, however old it is
   * (#1207).
   */
  readonly agent: string;
  /**
   * Whether it is a person's own words rather than the machinery's record.
   *
   * A person's command is a promise to its author, so a dispatch that IS the run it asked
   * for must not take it down (#1207). A dispatch marker is the machinery's own
   * bookkeeping, and the run that starts claims the NEW marker — the old one really was
   * never taken up, so settling it says nothing false.
   */
  readonly human: boolean;
  /** When it was written, as GitHub's `created_at`. Empty when the read had none. */
  readonly at: string;
  /** A run took it — `atomaton:took=<ask>`. From here the claim's own judgement decides. */
  readonly claimed: boolean;
  /**
   * An ending answers it — `atomaton:ended=<verb> answers=<ask>`, whatever the verb.
   *
   * `refused` counts, and that is the point of reading the record rather than the verb: a
   * refused dispatch wrote the ending itself and gave the node back, so there is nothing
   * waiting here.
   */
  readonly answered: boolean;
  /** A `wrapped-up` handover record names it — the run that was to take it is over and took nothing. */
  readonly settled: boolean;
  /** What GitHub says about a run for this node. */
  readonly run: RunPresenceRead;
}

/** `at` in minutes before `nowMs`, or `undefined` when it cannot be read. */
function ageMinutes(at: string, nowMs: number): number | undefined {
  const parsed = Date.parse(at);
  if (!Number.isFinite(parsed)) return undefined;
  return (nowMs - parsed) / 60_000;
}

/**
 * Whether the run behind a claim may still be holding it.
 *
 * The run's own answer decides it whenever the claim names a run: a finished run is
 * over, and one that has not finished is not. That answer is `finished`, not a status
 * word, so no word a forge adds can read as "nothing is running here" — every status
 * but the one meaning "over" is unfinished by construction, and the one that means
 * "over" is named where the run is read.
 *
 * `run` is the read the caller made, and the caller decides whether to make it: a claim
 * whose `run` is 0 passes `{read:false}`, and lands on the timer.
 */
export function claimFreshness(claim: ClaimLock, run: RunStatusRead, nowMs: number): LockFreshness {
  if (claim.run > 0) {
    if (!run.read) return "unknown";
    return run.finished ? "stale" : "fresh";
  }
  const age = ageMinutes(claim.at, nowMs);
  if (age === undefined) return "unknown";
  return age >= CLAIM_WITHOUT_RUN_MINUTES ? "stale" : "fresh";
}

/**
 * Whether a run may still take up an ask nobody has claimed (#985).
 *
 * The state this answers is the one `claimFreshness` cannot: there is no claim to ask a
 * run about, so the thread's records say nothing happened to the ask, and the question is
 * whether anything is coming. Four facts, each a record rather than a wait:
 *
 *   - something already took it or closed it — a claim, an ending answering it (a refusal
 *     included), a settlement naming it. `fresh`, because the ask is not stranded; what
 *     its taker owes the thread is `claimFreshness`'s and `wrapUpHandover`'s.
 *   - a run for the node is queued or running. `fresh`, however old the ask is: the run is
 *     the answer, and a queued one has not started failing yet.
 *   - nothing is left but the clock, and the ask is older than `ASK_RUN_GRACE_MINUTES`.
 *     That is the only `stale`: no claim, no answer, no settlement, no newer ask, no run.
 *
 * A read that did not answer lands on `unknown`, never on `stale` — a failed run listing
 * is not an empty one, and releasing a live ask hands a node away from a run that is
 * coming. The same goes for an ask whose time cannot be read: it may be a second old.
 */
export function askFreshness(ask: StandingAsk, nowMs: number): LockFreshness {
  if (ask.claimed || ask.answered || ask.settled) return "fresh";
  if (!ask.run.read) return "unknown";
  if (ask.run.live) return "fresh";
  const age = ageMinutes(ask.at, nowMs);
  if (age === undefined) return "unknown";
  return age >= ASK_RUN_GRACE_MINUTES ? "stale" : "fresh";
}

/**
 * Whether a dispatch nobody has taken up yet is still on its way to a node (#1105).
 *
 * The question a finished run's ending asks, in place of grepping its own ops log for
 * `"op":"dispatch"`. Three answers, because the caller has three:
 *
 * - `coming` — an ask stands on the thread that no run has claimed, no ending has
 *   answered and no handover has settled, and it is not old enough to be a dispatch
 *   that never fired (`askFreshness`, whose grace is `ASK_RUN_GRACE_MINUTES`).
 * - `none` — nothing asks, or whatever asks has already been taken up or answered. A
 *   run that claimed the ask is running; the question the ending asks is whether one
 *   is still to COME, and its own claim says it arrived.
 * - `unknown` — the ask's run presence could not be read, or the ask's time could not.
 *   Not `none`: a listing that failed is not an empty one, and the direction that
 *   holds costs a label where the other removes what a run was coming for.
 *
 * `nowMs` is an argument rather than the clock, like everything else here.
 */
export function dispatchStillComing(ask: StandingAsk | undefined, nowMs: number): "coming" | "none" | "unknown" {
  if (ask === undefined) return "none";
  if (ask.claimed || ask.answered || ask.settled) return "none";
  const freshness = askFreshness(ask, nowMs);
  if (freshness === "unknown") return "unknown";
  return freshness === "fresh" ? "coming" : "none";
}

/** Whether a park has sat past the grace the aggregation is given for it, or the longer
 * one a validation's hold gets (#965 — see `AWAITING_CHECKS_GRACE_MINUTES`). */
export function parkOverdue(
  parkedSince: string,
  nowMs: number,
  graceMinutes: number = PARK_COLLECTION_MINUTES,
): boolean {
  const age = ageMinutes(parkedSince, nowMs);
  return age !== undefined && age >= graceMinutes;
}

/**
 * What a reader of one node's lock should do with it.
 *
 * - `release` — the run is over, or the machinery's ask has nothing left that could take
 *   it up, and nothing is coming: the guard keeps the person's comment, the dispatch hold
 *   treats the ask as free, and the next run's own ending closes the thread.
 * - `hold` — something may still hold it, a park's collection is legitimately still on
 *   its way, or a run for the node is queued. Every reader keeps the thread's word.
 * - `undetermined` — the question could not be answered. Every reader stays on the side
 *   that acts on nothing: deleting or dispatching on a guess is the harm, and silence
 *   here must not read as "there was nothing to do".
 */
export type LockVerdict = "release" | "hold" | "undetermined";

/**
 * The judgement about one node.
 *
 * A lock that is NOT parked has no legitimate resumer: the run took the turn and nothing
 * but an ending can release it, so "the run is over" is the whole answer.
 *
 * A PARK does have one — the aggregation — and that is why three more facts are required
 * before releasing one: nothing is left open under the node, the grace has passed, and the
 * links could be read at all. All three are about not racing the machinery's own resume. A
 * park released early would hand a person's next command onto a node a parent is about to
 * decide something about. The grace is the wait's own (`AWAITING_CHECKS_GRACE_MINUTES`
 * when a validation holds the node, #965): releasing a live validation's hold lets a
 * comment through a turn the verdict is about to act on.
 *
 * `claim` is absent in one real state: a person removed the claim by hand to get out of a
 * lock and left the park standing, which before this was the only way out of a stuck one.
 * There is no run to ask about then, and the park clock plus the open children are what is
 * left — which is enough, because a park is the newer of the two facts and carries its own
 * ending.
 *
 * Two shapes are NOT released however old the lock looks, and both are about not racing
 * work that is really there. A park whose collection may still be coming keeps its grace
 * and its open-work checks above. And an UNANSWERABLE claim — an unreadable run, an
 * unreadable time — lands on `undetermined`, never on `release`: `unknown` is not `stale`,
 * because acting on a guess here is a live run's node handed away.
 *
 * ## The third lock: an ask nothing has claimed (#985)
 *
 * A node with no claim is two states, not one. It is a person's turn — nothing is working
 * and nothing is coming — and it is also the MACHINERY's: a request was put down (a
 * person's command whose dispatch went out, a marker, a hand-off's result comment) and no
 * run has taken it up yet. `holderOf` names that one `machine`, and the guard removes a
 * person's comment under it because a run is coming (#965).
 *
 * That is right while a run is coming, and a dispatch that never fires leaves the state
 * standing forever: the guard removes what a person writes, and no run arrives to end it
 * — #984's node, stuck for over an hour with the ball in the machinery's hands. So the
 * caller that read the standing ask passes it, and `askFreshness` answers the same
 * question this function answers for a claim: is there still something here, or is the
 * lock dead? `standing` absent is the caller not having read that question, and the answer
 * stays the person's — the exchange every caller had before this existed.
 */
export function lockVerdict(args: {
  /** The open claim, or `undefined` when the thread leaves none. */
  readonly claim: ClaimLock | undefined;
  /** Whether the thread's newest event is a `waiting` ending — a parked turn (#208). */
  readonly parked: boolean;
  /**
   * Whether that `waiting` ending is a VALIDATION's hold rather than a park (#937, #965).
   *
   * The two are the same shape and different waits, and the wait is what the grace is
   * for: an aggregation is seconds behind, a validation's CI wait is 2400s under a
   * 45-minute job. `false` for a park, and for callers that did not read the distinction.
   */
  readonly awaitingChecks?: boolean;
  /** When that ending was written. Only read when `parked`. */
  readonly parkedSince: string;
  /**
   * Open work under the node — sub-issues AND pull requests — or `undefined` when the
   * links could not be read.
   *
   * Both lists, because a park waits on whichever it started: a sub-issue
   * (`launch_sub_agent`) or a pull request (`create_pr`). Counting only sub-issues reads a
   * leaf issue's `create_pr` park as "nothing is open" while its pull request is in review.
   */
  readonly openUnder: number | undefined;
  /**
   * The request standing on the thread with no claim on it, and what became of it (#985)
   * — `undefined` when the caller did not read it, or read that nothing asks for a run.
   *
   * Only consulted when there is no claim and no park: with either of those the lock is
   * theirs, and this ask has nothing holding the node.
   */
  readonly standing?: StandingAsk;
  /** What GitHub says about the claim's run. Ignored when there is no claim. */
  readonly run: RunStatusRead;
  readonly nowMs: number;
}): LockVerdict {
  if (args.parked) {
    if (args.openUnder === undefined) return "undetermined";
    if (args.openUnder > 0) return "hold";
    const grace = args.awaitingChecks === true ? AWAITING_CHECKS_GRACE_MINUTES : PARK_COLLECTION_MINUTES;
    if (!parkOverdue(args.parkedSince, args.nowMs, grace)) return "hold";
    // The park is overdue and nothing is open under it. A resume that IS dispatched
    // claims the parked ask first, so a claim made after the park is a live run holding
    // the ball and its own ending will answer — that is what this last check reads.
    if (args.claim === undefined) return "release";
    const parkedClaim = claimFreshness(args.claim, args.run, args.nowMs);
    return parkedClaim === "fresh" ? "hold" : parkedClaim === "unknown" ? "undetermined" : "release";
  }
  // Nothing claims the turn. Two states wear that, and only one of them has a lock: the
  // machinery's, where a request stands that no run has taken up, is released when
  // nothing is coming for it; a person's holds nothing at all, so the answer is `hold`.
  if (args.claim === undefined) {
    if (args.standing === undefined) return "hold";
    const freshness = askFreshness(args.standing, args.nowMs);
    return freshness === "fresh" ? "hold" : freshness === "unknown" ? "undetermined" : "release";
  }
  const freshness = claimFreshness(args.claim, args.run, args.nowMs);
  if (freshness === "unknown") return "undetermined";
  return freshness === "fresh" ? "hold" : "release";
}
