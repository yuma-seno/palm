/**
 * dispatch.ts — start an agent run by dispatching the runner workflow.
 *
 * Four places hand work to another agent: an atomaton launching sub-agents,
 * a created PR summoning its reviewer, a merged PR re-invoking the agent that
 * opened it, and the aggregation gate re-invoking an atomaton once its
 * sub-issues are done. Each had built its own `gh workflow run` call, and the
 * copies had diverged in the two ways that matter.
 *
 * They disagreed on how the workflow is named -- `||`, `??`, a hardcoded
 * string, and a per-call option nothing ever passed.
 *
 * More seriously, two of them ignored the exit code and reported success
 * unconditionally. A dispatch that failed -- a bad token, a renamed workflow, a rate
 * limit -- then read as one that had gone out, in a tool result an agent acted on and
 * in the entry that records what the run did.
 *
 * Binding the two together here is the point of this module: the ops-log entry, and
 * the answer the caller gets, are written if and only if GitHub accepted the
 * dispatch, and it cannot be forgotten by the next call site added.
 *
 * The same argument put the closed-target guard here. #803 was closed by hand while
 * its sub-issues were finishing, and eighteen seconds later the aggregation gate
 * dispatched an atomaton onto it -- which ran for five minutes and opened a pull
 * request nobody was waiting for. None of the four call sites looked at the state of
 * the number it was dispatching onto, and a guard that each of them has to remember is
 * one the fifth will not have. See #827.
 */
import { dispatchWorkflowAttempt, gh } from "../../adapters/github/gh.ts";
import { dispatchableWorkflow, RUNNER_WORKFLOW, type DispatchableWorkflow } from "../../domain/delivery/shipped-workflows.ts";
import { logDispatch, logOp } from "../../adapters/runner/ops-log.ts";
import { nodeNumber } from "../runner/run-node.ts";
import { readTargetState } from "../../adapters/github/target-state.ts";
import {
  checkDispatchMarker,
  endingWalkReaders,
  isAskSuperseded,
  listComments,
  readers as threadReaders,
  readRunWatchThread,
  readThreadRequest,
  type Comment,
  type MarkerCheck,
} from "../../adapters/github/thread.ts";
import { askingRunId, standingAskVerdict } from "../../adapters/github/node-lock.ts";
import { resolveRepoSlug } from "../../adapters/github/repo-slug.ts";
import { DISPATCH_TAG, ENDED_TAG, LLM_CONTEXT_TAG, withLLMContext } from "../../adapters/github/tags.ts";
import { classifyDispatchRejection, dispatchFailedNotice, dispatchOutcomeUnknown, dispatchRefusedNotice, dispatchUnconfirmedNotice, dispatchUnidentifiedNotice, mayStartWorkOn, type DispatchNoticeStanding, type TargetState } from "../../domain/work/closed-target.ts";
import { wrapUpHandover, type WrapUp } from "../../domain/work/handover.ts";
import { readThreadStanding } from "../../domain/work/thread-standing.ts";
import { mentionPrefix } from "../../domain/work/mention.ts";
import type { LockVerdict, StandingAsk } from "../../domain/work/stale-lock.ts";
import type { RequestClaim } from "../../domain/work/thread.ts";
import { handoverRecordBody } from "../github/handover-record.ts";
import { takeDownPersonCommand } from "../github/removed-comment.ts";

/**
 * The reusable workflow every agent run enters through.
 *
 * `ATOMATON_DISPATCH_WORKFLOW` overrides it, and nothing in this repository sets it:
 * it is a seam a test could point the hand-off at a second runner workflow with,
 * without one having to be shipped. It is not configuration — a project that wanted
 * its own runner namespace has no such key in config.yaml — so when it IS set, the
 * value is passed through `dispatchableWorkflow` like every other name Atomaton
 * starts: a name declared here, rather than a way around the declaration.
 */
function runnerWorkflow(): DispatchableWorkflow {
  return dispatchableWorkflow(process.env.ATOMATON_DISPATCH_WORKFLOW || RUNNER_WORKFLOW);
}

export interface RunnerDispatch {
  /**
   * Prefixes both log lines, so a failure names who was dispatching and why.
   * Carry the detail here -- "re-invoking engineer on #12 to confirm and close"
   * -- rather than leaving it to the generic message.
   */
  context: string;
  agent: string;
  type: "issue" | "pr";
  number: number | string;
  /** Omit or leave empty when there is nobody to mention; a silent run is normal. */
  notify?: string;
  /**
   * Pass when the caller's working directory is not a checkout of the target
   * repository. The MCP servers run inside one and so may omit it; a helper
   * called from an arbitrary job should not assume that.
   */
  repo?: string;
  /**
   * How many environment rebuilds this work has already had, for the run being
   * started to carry forward.
   *
   * Passed as a workflow input rather than counted from anywhere, because a reload
   * leaves nothing behind to count -- unlike a run, which leaves a comment
   * (see `domain/work/progress.ts`). The tally has to travel with the dispatch or it
   * does not exist.
   *
   * Omitted by every other caller, which is correct: dispatching for any other
   * reason starts the count again, because the new run is not the result of a
   * rebuild.
   */
  reloadCount?: number;
  /**
   * The agent that started this run, so the run knows who to report back to.
   *
   * A run is started by a person, by another agent, or by the machinery. When it
   * is another agent, that agent is the one waiting on the result -- and the run
   * has no other way to learn its name: the dispatch comment names the agent being
   * STARTED, never the one starting it. So an engineer dispatched by an atomaton
   * could not tell that an atomaton was waiting, and ended with a plain comment on
   * its own sub-issue instead of reporting back.
   *
   * Omitted when a person or the machinery started the run, which is the honest
   * answer: there is no agent to report to, and the prompt says so.
   */
  dispatchedBy?: string;
  /**
   * The request this dispatch fulfils, when it fulfils one (#1230).
   *
   * The two halves are the turn's identity: WHO the run will take the turn from, and
   * HOW the thread carries that request. A comment has an id — a person's command, a
   * hand-off, a dispatch marker, the push comment a re-validation was armed with — and
   * the run claims it (`atomaton:took=<id>`, #285). The node's own body has no id: a
   * pull request opened with a `/<agent>` line asks for a reviewer with nothing on the
   * thread to claim, which is why the claim names the body and the run mints its own
   * marker at claim time (#636).
   *
   * Supplied by a caller that is answering a request rather than starting one: the
   * validation workflow (the request the pull request carries), and `reload_environment`
   * (the hand-off comment it just wrote, which the new run claims). Verified here before
   * the run starts — see `verifyClaim` — rather than trusted, because CI can hold a
   * validation for minutes and the thread it lands on is the one that exists at the end
   * of the wait (#283's two runs on one head).
   *
   * It replaced a boolean `answersRequest` beside an optional `ask` id, and the pair is
   * what #1230 is about: `answersRequest: true` with no ask was a state a caller could
   * write, and the module answered it with one log line and nothing else. The union
   * cannot be written without saying which request it is.
   *
   * Omitted by a dispatch that is not taking up a request: a new turn, which posts a
   * marker and must not start on a node that already has one (`refuseOutstandingRequest`).
   */
  claim?: RequestClaim;
  /**
   * The ask comment this dispatch's run should claim, when the dispatch is NOT
   * answering a request.
   *
   * The runner's hand-off names its own result comment — the comment carrying the
   * directive, which is also the ask the successor answers back (#285) — and the
   * aggregation names its completion marker; neither is a request this dispatch
   * verifies, so the identity travels here instead. Defaults to the marker this
   * dispatch posts, which is the ordinary "the run claims what asked for it".
   *
   * Ignored when `claim` is given: the claim IS the ask there, and naming a second one
   * would leave the run claiming a comment the verified request did not name.
   */
  ask?: number | string;
  /**
   * A comment this dispatch's caller wrote moments before asking to be dispatched,
   * which the claim's verification must be able to see before it judges the thread —
   * the freshness probe, the same instrument the marker is for the ordering check
   * (`MarkerCheck`).
   *
   * `reload_environment` passes the handoff comment it posts immediately before
   * dispatching: until that comment is visible, the read may still predate the write
   * the `handed-off` answer rests on, and refusing on it would break the reload over
   * read-after-write lag. A comment that never posted leaves no id, and the check
   * then judges the thread as it stands — which refuses, rightly, because the
   * handoff the claim rests on is not in it. Validation has no such write — its
   * thread was last touched minutes ago — and passes nothing, which reads once.
   *
   * Omitted everywhere else. Only a dispatch carrying a `claim` has a claim about the
   * thread's present state to verify, and only one of those has just written to it.
   */
  freshnessProbeId?: number | string;
  /**
   * A comment the CALLER posted moments before this dispatch, which is to be this
   * dispatch's marker and its run's ask instead of one posted here.
   *
   * The post-merge and rejection directives are already a comment on the node — the
   * first user message the re-invoked run reads — so posting a second marker beside
   * them left every restart as two comments saying one thing. Passing the directive's
   * id makes it both: `refuseOutstandingRequest` excludes it from the outstanding read
   * and uses it as the freshness probe exactly as it used the marker, and the run
   * claims that comment at start.
   *
   * The aggregation gate is the third caller, and the reason this parameter's comment
   * matters beyond tidiness: it already writes an `atomaton:aggregated` marker, and
   * passing the id is what stops a second marker being written beside it. That comment
   * has to carry `atomaton:dispatch` too, or `claim-turn.ts` cannot append the run's
   * claim to it in place and posts one of its own — two new comments again.
   *
   * A refusal removes it, as it removes a marker posted here: the directive would
   * otherwise stay on the thread as an ask nobody took up, and no run will read it
   * because none was started. A marker that never became visible is not re-posted —
   * the caller's comment already IS the post, so there is nothing to retry here.
   *
   * For the aggregation that removal is load-bearing rather than tidy: the marker is
   * also the idempotency claim (“this completion has been aggregated”), so a refusal
   * that left it in place would make every later caller answer `already-aggregated`
   * about an aggregation that never happened.
   */
  markerCommentId?: number | string;
  /**
   * Whether the verdict this dispatch rides on judged the work `passed` — for
   * validation, `contextsPassed` of the verdict it wrote the checks from; for every
   * other caller, unsupplied.
   *
   * The comment arm of `verifyClaim` reads it in one place only: the thread's last event
   * is a `returned` verdict of the agent being dispatched. That verdict is then the
   * thread's newest word on the work, and what the caller judged decides whether it
   * still stands — a green run confirms it, and dispatching the same agent again would
   * re-deliver a judgement the thread already holds (#282); a red one refutes it, and
   * the engineer's "done" was wrong about its own push, so the retry must go. The
   * thread cannot carry this: a verdict comment does not name the commit it judged.
   * Unsupplied, the standing verdict is treated as unrefuted — the conservative
   * reading, and the one that keeps #282's refusal for a caller that forgot the fact.
   *
   * A `returned` from another agent never reaches this field: the fix push that
   * answers a reviewer's directive ends `returned` with the engineer's name on it, and
   * the reviewer it routes to has not spoken on that work at all.
   */
  verdictPassed?: boolean;
  /**
   * This dispatch is the run's own conclusion continuing the chain — on another node.
   *
   * The default classification compares the target with the node the run sits on:
   * onto it moves the turn on, under it starts work and leaves the node waiting. One
   * dispatch fits neither: a merged pull request's re-invocation of the issue it
   * delivers. The run sits on the pull request, the run it wakes sits on the parent
   * issue, and the dispatch is not work under the pull request — it IS the pull
   * request's outcome. The caller knows that; no node comparison can recover it. So
   * the caller says so and the op is logged as `dispatch` rather than
   * `dispatch-elsewhere`, which is what the record of this run should say.
   *
   * Before the node env was renamed (#259) the comparison stumbled into this by
   * accident: the env then held the session's canonical issue, which on a pull
   * request run is exactly the parent the dispatch wakes.
   *
   * Set by `dispatchPostMergeAgent` and by `merge_pr`'s close-directly fallback;
   * nowhere else.
   */
  continuesChain?: boolean;
  /**
   * The chain identity a hand-off dispatch carries, for the refusal that ends it (#194).
   *
   * A hand-off is a PROMISE: the run ended `ended=handoff answers=<ask> run=<run>`, and
   * the dispatch of the successor is what makes the promise true. When that dispatch is
   * refused — the target is closed, the marker cannot be confirmed, GitHub rejects the
   * call — the promise breaks, and the thread's newest word would stay "a hand-off":
   * `runInFlight` reads it as a run working or coming, forever, and `stop-on-close`
   * stops that phantom on every close. So the refusal withdraws it on the thread, and the
   * label the run kept for the hand-off comes off with it.
   *
   * How it is withdrawn is not the same for all three, and #938 is why: two of them are
   * decided before anything was started (`ended=refused`, answering the ask the successor
   * would have claimed), and the third — GitHub refusing the call — is a handover that
   * never completed, written as the `wrapped-up` record `domain/work/handover.ts` owns.
   * `settleHandover` and `refuseRejectedDispatch` carry that argument.
   *
   * `answers` is the `ask` this dispatch names — for the runner's hand-off that is the
   * result comment the successor was to claim, and for validation the request the
   * pull request carries. It is used only when BOTH ids are known; a refusal that cannot
   * name them stays a plain notice, which is the right shape for callers whose thread is
   * not held open by a promise — the aggregation's re-invocation of a parent is the one
   * that remains.
   *
   * Set by the runner's `Dispatch next agent` step and by validation's dispatch;
   * nowhere else.
   */
  refusalEnding?: RefusalEnding;
  /**
   * Told when GitHub refuses the dispatch call, with what `gh` printed and how often.
   *
   * The aggregation gate is the one caller whose failure is its own to report: it takes its
   * marker back, so a later close dispatches again, and it is the caller that knows the
   * work under the node is done. `refuseRejectedDispatch` posts no notice of its own when
   * no `refusalEnding` is given — the caller speaks — so the cause it would have quoted is
   * handed over here rather than returned, which leaves every other caller's call
   * unchanged.
   *
   * Called only in the branch where no `refusalEnding` is given. That is where the boundary
   * sits: further down, a hand-off's settlement can come back `taken`/`answered`, meaning a
   * run may be working after all, and a caller told "failed" would post a notice that is
   * false — see the call in `refuseRejectedDispatch`.
   */
  onRejected?: (failed: { readonly cause: string; readonly attempts: number }) => void;
  log?: (message: string) => void;
}

/**
 * The chain identity a refused hand-off settles with (#194).
 *
 * `answers` names the ask the refused successor would have claimed; `run` names the run
 * whose hand-off it was — the job the refusing dispatch runs inside, not a run that
 * exists on GitHub for the successor. The pair is the same shape every record of a
 * promise keeps, because the readers are the same readers: `handoverOf` by the ask,
 * `handoverOfRun` by the run, `ended=refused` by the ask.
 */
export interface RefusalEnding {
  answers: number;
  run: number;
}

/**
 * The tags that turn a refusal notice into the ending it is (#194).
 *
 * Empty when the caller named no chain identity: the notice then stays the plain
 * person-facing escalation it has always been, and the thread keeps whatever state it
 * had. `llm-context=exclude` because the notice is machinery bookkeeping addressed to
 * a person — the same envelope the stop receipt and the dispatch marker travel in.
 *
 * The two refusals that still use it — a closed target, and a marker the thread would not
 * confirm — never reached the call that starts a run, so the promise is withdrawn as an
 * ending: the ask nothing will claim is answered `refused`. The third, GitHub refusing
 * that call, goes through `settleHandover` instead: the call was made and no run came to
 * take the ask, which is the `wrapped-up` handover rather than a turn that ended (#938).
 */
function refusalEndingLines(d: RunnerDispatch): string[] {
  if (d.refusalEnding === undefined) return [];
  return [
    LLM_CONTEXT_TAG.write("exclude"),
    ENDED_TAG.write({ verb: "refused", answers: d.refusalEnding.answers, run: d.refusalEnding.run }),
  ];
}

/**
 * What a dispatch did, as three answers rather than two.
 *
 * It used to be a boolean, and `false` already meant two things once this module
 * started refusing closed targets: GitHub rejected the call, or the target was in no
 * state to receive one. Only the first is a fault, only the second has a person
 * already being told, and a caller that cannot tell them apart reports the wrong one.
 * The same lesson `DispatchGateResult` in `aggregation.ts` was written down for.
 */
export type DispatchOutcome =
  /** GitHub accepted it and the ops-log entry is written. */
  | "dispatched"
  /** The target is closed, or its state could not be read. Nobody was dispatched, and the escalation is posted. */
  | "refused-closed"
  /** A request for an agent was already outstanding on the target. Nobody was dispatched, and the marker is removed. */
  | "refused-outstanding"
  /**
   * The dispatch has no marker in the thread — the post failed, or it was posted and
   * never became visible — so the ordering check could not be trusted and could not
   * be replaced. Nobody was dispatched, and a notice is posted.
   *
   * Separate from `failed`, which is GitHub rejecting the dispatch itself. Both halves
   * here are about the evidence: without a marker the read that rules out a second run
   * cannot be taken, and a run whose start left nothing in the thread is one no later
   * reader can account for. A dispatch that names an ask of its own is the exception —
   * that comment is the record the run will claim, so it goes out (see
   * `refuseOutstandingRequest`).
   */
  | "unconfirmed"
  /**
   * The wait this dispatch was answering had already resolved, or the thread could not
   * be read well enough to rule that out. Nobody was dispatched, nothing is posted,
   * and no marker was written — a dispatch carrying a claim makes no marker to take
   * back.
   *
   * Quiet on purpose, which is what separates it from every other refusal here. In the
   * resolved case the thread already holds the judgement the dispatch would have
   * produced — a reviewer has reviewed, a run has handed the ball back — so a notice
   * would restate what a person can read above it and make the newest judgement harder
   * to find, which is the second half of the harm #283 reports. In the unreadable case
   * there is nobody whose attention the refusal needs: the caller decides what a
   * refused reload or a refused validation means, and both have a path for it. One log
   * line is the whole account, either way.
   */
  | "superseded"
  /**
   * The request this dispatch answers could not be identified — the thread would not
   * read, the pull request's body no longer carries the `/<agent>` line it was
   * dispatched for, or the name it carries is no longer the one being started. Nobody
   * was dispatched, and a notice says so.
   *
   * The refusal `superseded` must not swallow (#1230). `superseded` says the thread
   * already holds the judgement, which is a reason to stay quiet; this is the thread
   * NOT holding one, and the old shape answered it with a line in the log and nothing
   * else — a pull request whose body named a reviewer and which never got one, with no
   * comment anywhere saying why. It is only reachable from a claim the thread has to
   * be re-read to resolve (a body), because a comment claim carries its own id.
   */
  | "unidentified"
  /** GitHub rejected the dispatch. Nothing is running and nothing will retry. */
  | "failed";

/**
 * Refuse to start an agent on a target that is not open, and say what will not happen.
 *
 * Here rather than at the four call sites, for the reason this module exists: each of
 * them built its own `gh workflow run` and the copies diverged. A guard that has to be
 * remembered is one the fifth caller will not have.
 *
 * The notice goes on the target itself, because that is where somebody looking for
 * this work will look, and a closed issue is still readable. `notify` carries whoever
 * asked for the run -- see `adapters/github/notify.ts`, which settles that question for every path
 * that starts one.
 */
function refuseClosedTarget(d: RunnerDispatch, state: TargetState): "refused-closed" {
  const log = d.log ?? ((message: string) => console.error(message));
  const body = [
    ...refusalEndingLines(d),
    dispatchRefusedNotice({
      agent: d.agent,
      number: Number(d.number),
      context: d.context,
      state,
      notify: d.notify ?? "",
    }),
  ].join("\n");
  const { code, stdout, stderr } = gh(
    "issue", "comment", String(d.number), ...(d.repo ? ["--repo", d.repo] : []), "--body", body,
  );
  // A warning rather than a throw: the refusal stands either way, and the caller has
  // its own way of reporting. What is lost is the person being told, which is worth a
  // line in the log that says so rather than an exception that hides the refusal.
  if (code !== 0) {
    log(`${d.context}: refused to dispatch onto #${d.number} (not open), and could not post the notice: ${stderr || stdout}`);
  } else {
    log(`${d.context}: refused to dispatch onto #${d.number} (not open); notice posted`);
  }
  // And the request itself comes down (#822). Nothing will be dispatched onto a closed
  // node, so the command that asked for this run is a request nobody will answer: it
  // would sit on the thread looking exactly like a live one, and the next reader —
  // `latestRequest`, a guard, a person — would read it as one. After the
  // refusal notice, so the notice explaining the refusal is the one above it.
  takeDownAsk(d, "Nothing is started on a closed issue or pull request, so this command was never going to run.");
  return "refused-closed";
}

/**
 * The comment id a dispatch's turn identity names, whichever spelling carried it.
 *
 * A `claim` names one when the request lives on a comment; a marker dispatch names one
 * in `ask` (the caller's directive, or the marker that will be posted). The body claim
 * names none — there is no comment to take down, and the body is the request itself.
 */
function askIdOf(d: RunnerDispatch): number | undefined {
  const raw = d.claim === undefined ? d.ask : d.claim.kind === "comment" ? d.claim.id : undefined;
  const askId = Number(raw);
  return Number.isInteger(askId) && askId > 0 ? askId : undefined;
}

/**
 * Take down the person's command this dispatch named as its ask, when it will never be
 * acted on (#822).
 *
 * Shared by the two refusals that establish it — a closed target, and an ask the thread
 * has already moved past — so the removal shape is one definition
 * (`adapters/github/removed-comment.ts`) and not two. Every guard lives there: the
 * author must be a person, the body must carry a command, and the thread is read again
 * before the delete. An ask that is a machinery comment — a marker, a hand-off, the
 * `waiting` ending that opened a pull request — is kept by those checks, which is what
 * makes this safe to call on every dispatch's ask.
 *
 * `reason` is the caller's sentence for a fact the thread does not carry; omitted, the
 * thread's own standing is the reason and only an ask it has moved past comes down.
 */
function takeDownAsk(d: RunnerDispatch, reason?: string): void {
  const askId = askIdOf(d);
  if (askId === undefined) return;
  takeDownPersonCommand({
    ...(d.repo === undefined ? {} : { repo: d.repo }),
    number: d.number,
    askId,
    ...(reason === undefined ? {} : { reason }),
    log: d.log ?? ((message: string) => console.error(message)),
  });
}

/**
 * Post the marker that says this node has been handed to an agent, and return its id.
 *
 * The marker is what makes the ordering check below possible: it is the "asked" event
 * this dispatch writes, so a request that came BEFORE it is one nobody has taken up.
 * It is also the record a person reads — the same line the runner used to post on a
 * pull request, now posted for every node and every path, because the check needs it
 * everywhere.
 *
 * Returns `undefined` when it could not be posted. The ordering check cannot run
 * without it, and what `refuseOutstandingRequest` does next depends on whether the
 * dispatch has an ask of its own: one that does may still go out, and one that does
 * not is refused rather than started without a record.
 */
function postDispatchMarker(d: RunnerDispatch): string | undefined {
  const log = d.log ?? ((message: string) => console.error(message));
  const body = withLLMContext(
    "exclude",
    `${DISPATCH_TAG.write(d.agent)}\n` +
      `Atomaton: \`${d.agent}\` starting on this ${d.type === "pr" ? "pull request" : "issue"}.`,
  );
  const { code, stdout, stderr } = gh(
    "api",
    `repos/${d.repo ?? "{owner}/{repo}"}/issues/${d.number}/comments`,
    "--method",
    "POST",
    "-f",
    `body=${body}`,
    "--jq",
    ".id",
  );
  if (code !== 0) {
    log(`${d.context}: could not post the dispatch marker on #${d.number}: ${stderr || stdout}`);
    return undefined;
  }
  return stdout.trim();
}

/**
 * Take a request nothing is coming for off the thread (#986).
 *
 * The dispatch has established that the ask it was refused by has no run behind it, and
 * the thread has to say so, or the next reader sees the same live-looking request and the
 * node stays stuck: the guard keeps removing the person's way in, and every dispatch is
 * refused against it. Two shapes, one cleanup:
 *
 *   - a PERSON's command comes down through the take-down every "no run will ever answer
 *     this" goes through (#822), with the reason this caller establishes and the thread
 *     does not carry. `kept` is that function's own answer for a comment that is not a
 *     person's command — it is the test, not a failure — so the branch below is exactly
 *     the machinery's asks.
 *   - the MACHINERY's ask — a dispatch marker, a hand-off's result comment — is a
 *     handover that never completed, so it is settled through `wrapUpHandover`, the one
 *     writer of the `wrapped-up` state, and posted with `handoverRecordBody`. The record
 *     names no run (`run=0`), because there is no run that took this ask up.
 *
 * Best-effort: a thread that will not read leaves the ask as it is and the dispatch goes
 * on anyway. The dead ask is a residue, and refusing the dispatch over a cleanup that
 * could not be made would hand the node back to the very state this exists to end.
 *
 * The ask a dispatch is ITSELF the run for never arrives here (#1207) — see
 * `refuseOutstandingRequest`.
 */
function settleDeadAsk(d: RunnerDispatch, ask: StandingAsk): void {
  const log = d.log ?? ((message: string) => console.error(message));
  const removed = takeDownPersonCommand({
    ...(d.repo === undefined ? {} : { repo: d.repo }),
    number: d.number,
    askId: ask.ask,
    reason: "No run exists for this request: it was never taken up, so nothing is coming to execute it.",
    log,
  });
  if (removed !== "kept") return;

  let comments: Comment[];
  try {
    comments = listComments(d.repo ?? "{owner}/{repo}", d.number);
  } catch (e) {
    log(`${d.context}: could not read the thread on #${d.number}, so the dead request #${ask.ask} was left as it is: ${e}`);
    return;
  }
  const decision = wrapUpHandover({
    bodies: comments.map((comment) => comment.body ?? ""),
    readers: endingWalkReaders,
    ask: ask.ask,
    // `0`, because no run took this ask up: `wrapped-up`'s `run` is the run that did not
    // (`HandoverSettlement`). A hand-off's result comment carries the ending of the run
    // that handed OFF, which answered the ask before this one — recording that id here
    // would name a run that ended normally, and `handoverOfRun` reads a record by run id,
    // so `endingLeftBy` would answer "settled" about it (#991's review).
    run: 0,
    // Nothing took this ask up, and the presence read that released it said no run of the
    // node is queued or running — so there is no taker that may still claim it. The same
    // fact `domain/work/handover.ts` reads from a dying run, reached from the outside.
    taker: { read: true, finished: true },
  });
  if (!decision.write) {
    log(`${d.context}: the dead request #${ask.ask} on #${d.number} was not settled (${decision.why})`);
    return;
  }
  const posted = gh(
    "issue",
    "comment",
    String(d.number),
    ...(d.repo ? ["--repo", d.repo] : []),
    "--body",
    handoverRecordBody(
      decision.record,
      [
        `${mentionPrefix(d.notify ?? "")}Atomaton: the request that was holding this node was never taken up, and no run is coming for it.`,
        "",
        `#${d.number} is free again. Nothing that request asked for ran, and nothing of it was decided.`,
      ].join("\n"),
    ),
  );
  if (posted.code !== 0) {
    log(`${d.context}: could not settle the dead request #${ask.ask} on #${d.number}: ${posted.stderr || posted.stdout}`);
  }
}

/**
 * Refuse a dispatch when a request for an agent is already outstanding on the target.
 *
 * A node holds one turn. A person's command, or a marker from a dispatch that already
 * went out, is a request — and if the last turn-changing event in the thread is one of
 * those, nobody has taken it up, so this dispatch would be a second run on a node that
 * already has one. Two agents, two comments, one issue.
 *
 * The marker posted just above is excluded from the read, so the question is what came
 * BEFORE this dispatch. When the answer is "a request", the marker is removed: it was
 * the second one, and leaving it would make the thread say two agents were asked for.
 *
 * ## A request nobody is coming for is not a request (#986)
 *
 * `outstanding` is a fact about the THREAD — the newest turn-changing word is an
 * unclaimed ask — and not a fact about a run. A dispatch that never fired, a hand-off
 * whose successor was never asked, a person's command whose run never started: each
 * leaves that word standing forever, and every later dispatch was refused against a
 * request that would never be taken up (#984). So the ask the check found is judged by
 * `#985`'s standing-ask read and `domain/work/stale-lock.ts`'s verdict — the same
 * judgement the guard makes — and a dead one is settled (`settleDeadAsk`) and the
 * dispatch goes ahead. A live, recent, or unreadable ask keeps the refusal: the
 * asymmetry this module applies to every read it cannot make.
 *
 * `markerId` is excluded from that read as well. The marker this dispatch has just
 * posted is the newest request on the thread, and judging it would judge this dispatch's
 * own "a run is coming" instead of the ask behind it.
 *
 * ## Unless this dispatch is the run that command is waiting for (#1207)
 *
 * An ask is not dead when this dispatch is the run it asked for: the patrol re-dispatches
 * the agent of a person's stranded command, so the run it starts IS that command's
 * execution. Settling it told the person their command would never be run in the same
 * second the run for it started, and deleted their comment as the evidence. So a person's
 * ask naming this dispatch's own agent is left alone and the dispatch goes ahead; an ask for
 * a different agent is settled as before, because the dispatch is then not its execution.
 * #986's machinery markers still settle — see the branch below for why.
 *
 * ## Why the marker is confirmed before the check is trusted
 *
 * GitHub does not guarantee read-after-write: a comment can be missing from the listing
 * for a moment after it is created. The check reads the thread to see whether ANOTHER
 * dispatch's marker is there — and if this dispatch's own marker is not visible yet, the
 * read has not caught up, so another's may be missing too. Two dispatches racing would
 * then both see "no request" and both start a run, which is exactly what this exists to
 * prevent.
 *
 * So the marker is a freshness probe: read the thread, and if the marker is not there,
 * wait and read again. Once the marker is visible the read has caught up at least to
 * this dispatch's own write, and a write that happened before it is very likely visible
 * too. This is a heuristic, not a guarantee — but it is strictly better than reading
 * once and hoping.
 *
 * ## When the marker never appears
 *
 * The thread can lag behind the write, so the listing is polled a few times, and a
 * marker this module posted is re-posted once before giving up — a second post is safe
 * precisely because the first is not in the listing. If it still is not there, the
 * ordering check cannot be trusted and nobody is dispatched: a notice is posted and the
 * outcome is `unconfirmed`. Starting a run on an unverified thread is the failure this
 * whole function exists to prevent, so the cautious answer is to stand down.
 *
 * A read that fails refuses too, for the same reason.
 *
 * ## When the marker could not be posted at all
 *
 * The same answer, because it is the same absence: no marker means no ordering check,
 * and the marker is also the one thing on the thread that says a run is coming. A
 * dispatch that names an ask of its own still has that record — the hand-off's result
 * comment, which its run will claim — so it goes out with the check skipped rather
 * than guessed at. Every other caller would start a run the thread cannot account
 * for, and the next reader would see a node with an agent working on it and nothing
 * that asked for one. So it stands down, `unconfirmed`, and the target is told.
 *
 * Returns the refusal, or `undefined` when the dispatch may proceed.
 */
function refuseOutstandingRequest(d: RunnerDispatch, markerId: string | undefined, ownMarker: boolean): "refused-outstanding" | "unconfirmed" | undefined {
  const log = d.log ?? ((message: string) => console.error(message));
  // The repository as a `gh` path segment, the same way `postDispatchMarker` writes it.
  // A caller that named none — the runner's own hand-off, via `dispatch-agent.ts` — gets
  // the placeholder, which `gh api` fills in from the checkout: the same repository the
  // POST reached. The judgement below is handed a real slug instead, for the one read here
  // that is not `gh api`; see there.
  const repoPath = d.repo ?? "{owner}/{repo}";
  const removeMarker = (): void => {
    if (markerId === undefined) return;
    gh("api", "--method", "DELETE", `repos/${repoPath}/issues/comments/${markerId}`);
  };

  // No marker means the ordering check has nothing to be ordered against, so it cannot
  // run — and nothing on the thread records that this dispatch is coming. The ask a
  // caller named is that record, so a dispatch with one goes out and the check is
  // skipped rather than guessed at. Without one there is nothing to skip to: see this
  // function's doc.
  if (markerId === undefined) {
    const ownAsk = d.ask === undefined ? "" : String(d.ask).trim();
    if (ownAsk === "") {
      return refuseUnconfirmed(
        d,
        `the dispatch marker on #${d.number} could not be posted, so nothing on the thread would record this dispatch`,
      );
    }
    return undefined;
  }

  // Widening, like `ghRead`: the point is to outlast a lag, not to sit out an outage.
  // A run holds a runner while this sleeps, so the total is bounded.
  const delays = [1_000, 2_000, 4_000];
  let check: MarkerCheck | undefined;
  for (let attempt = 0; attempt <= delays.length; attempt++) {
    try {
      check = checkDispatchMarker(repoPath, d.number, markerId);
    } catch (e) {
      removeMarker();
      log(`${d.context}: could not read the thread on #${d.number}, so ${d.agent} was not started: ${e}`);
      return "refused-outstanding";
    }
    if (check.markerVisible) break;
    const delay = delays[attempt];
    if (delay === undefined) break;
    log(`${d.context}: the dispatch marker on #${d.number} is not visible yet; waiting ${delay}ms and reading again`);
    Bun.sleepSync(delay);
  }

  if (check === undefined || !check.markerVisible) {
    // The marker never became visible. The post may have failed, so try once more before
    // giving up -- a second post is safe, because the first is not in the thread. Only
    // for a marker this module posted: a caller-supplied marker already IS the caller's
    // write, and re-posting would put a second comment where the caller wrote one.
    if (ownMarker) {
      const reposted = postDispatchMarker(d);
      if (reposted !== undefined) {
        try {
          if (checkDispatchMarker(repoPath, d.number, reposted).markerVisible) {
            // The repost is visible, so the thread has caught up. The first marker, if it
            // exists at all, is a duplicate of this one -- remove it so the thread does not
            // say two agents were asked for.
            removeMarker();
            return undefined;
          }
        } catch (e) {
          log(`${d.context}: could not read the thread on #${d.number} after reposting the marker: ${e}`);
        }
        gh("api", "--method", "DELETE", `repos/${repoPath}/issues/comments/${reposted}`);
      }
    }
    // The marker this dispatch posted is taken back even though it never showed: a
    // comment that appears after the refusal would sit in the thread as a request
    // nobody claimed -- the exact residue this module's refusals exist not to leave
    // (#194). The repost was already deleted above.
    removeMarker();
    return refuseUnconfirmed(
      d,
      `the dispatch marker on #${d.number} never became visible, so the ordering check could not be trusted`,
    );
  }

  if (!check.outstanding) return undefined;

  // The outstanding ask may be one nothing is coming for — see this function's doc.
  //
  // The judgement is handed a real repository, not the placeholder: it reads the thread
  // through `gh api` and also asks `gh run list --repo` whether a run of the node is
  // coming, and that one takes a slug. The runner's own hand-off passes no `--repo`, so
  // the placeholder used to reach the listing, fail, and read `unknown` — refused, on the
  // very path #984 measured (#991's review). `resolveRepoSlug` is this repository's one
  // spelling of "which repository is this"; nothing resolved keeps the placeholder, which
  // is the unreadable answer it already was.
  const judgedIn = d.repo ?? resolveRepoSlug() ?? repoPath;
  let read: { standing: StandingAsk | undefined; verdict: LockVerdict };
  try {
    read = standingAskVerdict(judgedIn, d.number, askingRunId(), markerId);
  } catch (e) {
    removeMarker();
    log(`${d.context}: could not read the request standing on #${d.number}, so ${d.agent} was not started: ${e}`);
    return "refused-outstanding";
  }
  if (read.verdict === "release" && read.standing !== undefined) {
    // The one released ask that is not dead: a person's command asking for the agent this
    // dispatch is about to start (#1207). The patrol re-dispatches the agent of a stranded
    // command, so the run starting here IS the run that command waits for — and a
    // take-down would tell its author it will never be run, seconds before it is.
    //
    // Nothing is written in its place: the marker above is the newer request, so the
    // command stops standing on its own (`newestRequest`), and a `supersededBy` record
    // cannot name a run that does not exist yet. A MACHINERY marker for the same agent
    // settles as before — the run claims the NEW marker, so the old one really was never
    // taken up.
    if (read.standing.human && read.standing.agent === d.agent) {
      log(
        `${d.context}: the request #${read.standing.ask} standing on #${d.number} asks for ${d.agent}, ` +
          `which is the run this dispatch is starting, so it is left on the thread and ${d.agent} was started`,
      );
      return undefined;
    }
    settleDeadAsk(d, read.standing);
    log(
      `${d.context}: the request #${read.standing.ask} standing on #${d.number} has no run coming for it, ` +
        `so it was settled and ${d.agent} was started`,
    );
    return undefined;
  }

  removeMarker();
  log(
    `${d.context}: #${d.number} already has an agent asked for on it, so ${d.agent} was not started; ` +
      "the dispatch marker was removed",
  );
  return "refused-outstanding";
}

/**
 * Stand down with `unconfirmed`, and tell the target why.
 *
 * Shared by the two ways a dispatch ends up with no marker to order against — the one
 * it posted never appeared, and the one it tried to post never existed — so the notice
 * a person reads is the same sentence for the same absence. `why` is the log line's
 * half; the notice says what a person can act on.
 *
 * The marker, where there is one, is taken back by the caller before this: a comment
 * that appears after the refusal would sit in the thread as a request nobody claimed.
 */
function refuseUnconfirmed(d: RunnerDispatch, why: string): "unconfirmed" {
  const log = d.log ?? ((message: string) => console.error(message));
  log(`${d.context}: ${why}; ${d.agent} was not started`);
  const body = [
    ...refusalEndingLines(d),
    dispatchUnconfirmedNotice({
      agent: d.agent,
      number: Number(d.number),
      context: d.context,
      notify: d.notify ?? "",
    }),
  ].join("\n");
  const { code, stdout, stderr } = gh(
    "issue", "comment", String(d.number), ...(d.repo ? ["--repo", d.repo] : []), "--body", body,
  );
  if (code !== 0) {
    log(`${d.context}: could not post the unconfirmed notice on #${d.number}: ${stderr || stdout}`);
  }
  return "unconfirmed";
}

/**
 * Verify the request this dispatch answers, before anything is started.
 *
 * A dispatch carrying a `claim` says the thread still waits for what it delivers. Like
 * every claim this module acts on, it is verified here rather than trusted: CI can hold
 * a validation for minutes, and the thread it lands on is the one that exists at the
 * END of the wait. #283 is what skipping the verification cost: while the validation
 * polled CI, a hand-off ran the reviewer, that reviewer reviewed and gave the ball back
 * to a person — and five minutes after the ball had settled, the validation dispatched
 * the same reviewer onto the same head.
 *
 * ## Two arms, one question
 *
 * The question is always "does the request still need this delivery?", and HOW to ask it
 * depends on which half of `RequestClaim` the caller named (#1230):
 *
 *   - `comment` — the request lives on a comment with an id, and the comparison is
 *     `askSuperseded` (`domain/work/thread.ts`): an answering `handed-off`/`waiting`
 *     ending (the ball moved to a run that delivers the answer), the dispatched agent's
 *     own verdict already on the thread (#282, `verdictPassed` deciding whether it
 *     stands), and a newer ask still open (someone else's live request). Unchanged, so
 *     #283/#285's reasoning holds character for character.
 *   - `body` — the request is the node's own `/<agent>` line, which is not a comment and
 *     answers nothing. The thread is re-read and asked whether that line is still the
 *     newest request and still names the agent being started, and whether the turn is
 *     one this dispatch may take: `free`, or the park that promised the machinery would
 *     collect it. A hand-off that already ran, a verdict already written, a run in
 *     flight or a turn handed to a person is the thread having decided, which is quiet.
 *
 * ## Quiet, and not quiet
 *
 * A resolved thread has the judgement this dispatch would produce — a reviewer has
 * reviewed, a run has handed the ball back — so a notice would restate what a person can
 * read above it and make the newest judgement harder to find: one log line is the whole
 * account. `superseded` is that answer, and it is not a failure anywhere.
 *
 * The request failing to IDENTIFY is a different sentence (#1230): the read would not
 * come back, the body no longer carries the line, the name it carries is no longer the
 * one being started, or the turn's hold could not be read at all. Nothing on the thread
 * holds the judgement then, and the old shape answered it by starting nobody and saying
 * nothing — a pull request whose body named a reviewer, a green check, and no comment
 * anywhere explaining the silence. `unidentified` posts a notice and is reported as a
 * failure of the promise by the caller that made it.
 *
 * A refused dispatch posts nothing on `superseded`. The exception is a person's command
 * that will never be run — the `newer-open-ask` refusal, and a closed target — where the
 * take-down notice (`adapters/github/removed-comment.ts`) is the one thing posted: what
 * the person holds is a command nobody will act on, and leaving it on the thread is what
 * made a `/reviewer` sit unanswerable after a newer `/engineer` took the turn (#822).
 *
 * ## Why the read is probed before it is trusted
 *
 * A caller that wrote to the thread moments before dispatching (`reload_environment`'s
 * handoff comment) passes its id as `freshnessProbeId`, and the read is retried until
 * that comment is visible — the same read-after-write instrument the ordering check
 * runs on its marker. Judging before the read catches up could refuse the reload over
 * a lag, and the reload is the path this check exists to keep open. A probe that never
 * becomes visible is a read that cannot be trusted, and the answer is the one this
 * module gives every untrusted read: stand down, quietly.
 *
 * Returns the refusal, or `undefined` when the dispatch may proceed.
 */
function verifyClaim(d: RunnerDispatch, claim: RequestClaim): "superseded" | "unidentified" | undefined {
  return claim.kind === "comment" ? verifyCommentClaim(d, claim.id) : verifyBodyClaim(d, claim);
}

/** The `comment` arm: the ask's own identity, asked the one question `askSuperseded` answers. */
function verifyCommentClaim(d: RunnerDispatch, askId: number): "superseded" | undefined {
  const log = d.log ?? ((message: string) => console.error(message));
  // The repository as a `gh` path segment, the same way `postDispatchMarker` writes
  // it. Only `gh api` reads this one, which fills the placeholder in from the checkout;
  // the run listing `refuseOutstandingRequest` reads is the one that needs a real slug.
  const repoPath = d.repo ?? "{owner}/{repo}";

  // Widening, like the marker check's: the point is to outlast a lag, not to sit out
  // an outage. A run holds a runner while this sleeps, so the total is bounded.
  const delays = [1_000, 2_000, 4_000];
  let read:
    | { superseded: ReturnType<typeof isAskSuperseded>["superseded"]; probeVisible: boolean | undefined }
    | undefined;
  for (let attempt = 0; attempt <= delays.length; attempt++) {
    try {
      read = isAskSuperseded(repoPath, d.number, {
        askId,
        agent: d.agent,
        verdictPassed: d.verdictPassed,
        probeId: d.freshnessProbeId,
      });
    } catch (e) {
      log(`${d.context}: could not read the thread on #${d.number}, so ${d.agent} was not started: ${e}`);
      return "superseded";
    }
    if (d.freshnessProbeId === undefined || read.probeVisible) break;
    const delay = delays[attempt];
    if (delay === undefined) break;
    log(
      `${d.context}: the comment this dispatch answers on #${d.number} is not visible yet; ` +
        `waiting ${delay}ms and reading again`,
    );
    Bun.sleepSync(delay);
  }

  if (read === undefined || (d.freshnessProbeId !== undefined && !read.probeVisible)) {
    log(
      `${d.context}: whether #${d.number} still waits for ${d.agent} could not be established ` +
        "(the thread would not confirm it had caught up), so nothing was started",
    );
    return "superseded";
  }

  const why = read.superseded;
  if (why === undefined) return undefined;
  log(
    `${d.context}: the ask this dispatch answers on #${d.number} is no longer waiting ` +
      `(${why}), so ${d.agent} was not started`,
  );
  // `newer-open-ask` is the one reason that settles the ask's own fate: a newer request
  // took the turn, so nothing will ever be dispatched for this one (#822), and it would
  // otherwise stay on the thread as a live-looking request. The other reasons are the
  // thread having done something WITH this ask — a hand-off, a `waiting` park, the
  // dispatched agent's own verdict — and there the comment is the record of work that
  // started, which stays.
  if (why === "newer-open-ask") takeDownAsk(d);
  return "superseded";
}

/**
 * The `body` arm: the node's own `/<agent>` line, re-read at the moment of dispatch.
 *
 * Three answers, and each is a different sentence:
 *
 *   - the newest request is a COMMENT now — a person said `/[someone]` while CI ran, or
 *     a hand-off named a successor. That comment is the live request and its own
 *     dispatch is what delivers it; this one would be answering a superseded ask. Quiet,
 *     like every other resolved thread.
 *   - the body no longer names this agent (rewritten, or the line removed) or nothing in
 *     the thread asks for one at all: the request this dispatch was told to fulfil is not
 *     on the thread any more, and nobody would ever hear about it. `unidentified`.
 *   - the hold is not one this dispatch may take (`free`, or the park the machinery
 *     promised to collect): a run is in flight, a chain is already started, or the turn
 *     was handed back to a person. The thread decided while CI ran. Quiet.
 *
 * A hold that could not be read is `unidentified` rather than quiet: the module's
 * standing asymmetry is that an answer nobody could determine must not be the one that
 * lets work through, and it must not be mistaken for a judgement either.
 */
function verifyBodyClaim(d: RunnerDispatch, claim: { kind: "body"; agent: string }): "superseded" | "unidentified" | undefined {
  const log = d.log ?? ((message: string) => console.error(message));
  // A real slug where the caller has one: the hold is judged by the run behind it and by
  // the work open under the node, and both are API reads `{owner}/{repo}` cannot answer.
  const repo = d.repo ?? resolveRepoSlug() ?? "{owner}/{repo}";
  let read: ReturnType<typeof readThreadRequest>;
  try {
    read = readThreadRequest(repo, d.number);
  } catch (e) {
    return refuseUnidentified(
      d,
      `the thread on #${d.number} could not be read, so whether its body still asks for \`${claim.agent}\` could not be established (${(e as Error).message})`,
    );
  }

  const newest = read.newest;
  if (newest !== undefined && newest.claim.kind === "comment") {
    log(
      `${d.context}: a newer request stands on #${d.number} (comment #${newest.claim.id} names \`${newest.agent}\`), ` +
        `so ${d.agent} was not started`,
    );
    return "superseded";
  }
  if (newest === undefined || newest.agent !== claim.agent) {
    return refuseUnidentified(
      d,
      newest === undefined
        ? `#${d.number} no longer asks for any agent, so the \`/${claim.agent}\` line this dispatch was answering is not on it`
        : `#${d.number}'s body asks for \`${newest.agent}\` now, not the \`${claim.agent}\` this dispatch was answering`,
    );
  }
  if (read.hold.kind === "free" || read.hold.kind === "parked") return undefined;
  if (read.hold.kind === "unreadable") {
    return refuseUnidentified(
      d,
      `where the turn on #${d.number} sits could not be read, so ${d.agent} was not started`,
    );
  }
  log(
    `${d.context}: the turn on #${d.number} is no longer waiting (${read.hold.kind}), ` +
      `so ${d.agent} was not started`,
  );
  return "superseded";
}

/**
 * Refuse to start an agent for a request that could not be identified, and say so (#1230).
 *
 * `superseded` is quiet because the thread's judgement is the answer; here nothing on the
 * thread answers anything, so silence is the defect this outcome exists to remove. The
 * notice is the only place a person can learn that the reviewer a pull request's body
 * named was never started.
 */
function refuseUnidentified(d: RunnerDispatch, why: string): "unidentified" {
  const log = d.log ?? ((message: string) => console.error(message));
  log(`${d.context}: ${why}; ${d.agent} was not started`);
  const body = [
    ...refusalEndingLines(d),
    dispatchUnidentifiedNotice({
      agent: d.agent,
      number: Number(d.number),
      context: d.context,
      notify: d.notify ?? "",
      why,
    }),
  ].join("\n");
  const { code, stderr, stdout } = gh(
    "issue", "comment", String(d.number), ...(d.repo ? ["--repo", d.repo] : []), "--body", body,
  );
  if (code !== 0) {
    log(`${d.context}: could not post the unidentified-request notice on #${d.number}: ${stderr || stdout}`);
  }
  return "unidentified";
}

/**
 * How long the dispatch waits before each further attempt, and so how many there are.
 *
 * Two waits, three attempts. Widening, like the marker check's, because the point is to
 * outlast a blip rather than to sit out an outage: a run holds a runner while this sleeps,
 * and the person waiting for the ball to move is on the same clock.
 *
 * #914 is the failure this is for: the dispatch after a green validation was refused, and
 * nothing tried again — #848's run watch picks up a dispatched run that died before it
 * claimed, but a call that was never accepted starts no run for any watch to see (#938).
 */
const DISPATCH_RETRY_DELAY_MS: readonly number[] = [1_000, 2_000];

/** What `startRun` has to say: whether a run was started, and when not, why and how often. */
type StartRun =
  | { readonly started: true }
  | { readonly started: false; readonly cause: string; readonly attempts: number };

/**
 * Start the runner workflow, retrying the refusals a second call can clear.
 *
 * The refusal is classified from the text `gh` printed (`classifyDispatchRejection`): a
 * rate limit, a 5xx or a transport failure is tried again within the bound above, and a
 * `403`, a `404`, a `422`, a bad token or anything unrecognised is not, because those are
 * the same on the next call and the person is better told sooner.
 *
 * ## Why a second attempt cannot start a second run
 *
 * A rejected call did not start anything, and the one shape that could — GitHub refusing
 * the RESPONSE after accepting the dispatch — is caught downstream: a second run on one
 * ask backs off at the claim, because the ask it would take is already claimed or being
 * claimed (`claim-turn.ts`). This module does not re-verify that between attempts: a run
 * dispatched a second ago has not claimed yet, so a claim check in that window would
 * answer "no" whatever the truth was.
 *
 * ## What is written, and what is not
 *
 * Every REFUSED attempt gets a `dispatch-attempt` entry, so a dispatch that took three
 * tries and one that took a single call are told apart in the ops log. The attempt that
 * was accepted writes no entry of its own: `dispatchRunner` writes the `dispatch` or
 * `dispatch-elsewhere` entry below for the dispatch as a whole, and one call producing two
 * entries meaning one thing is what that name's exact matching exists to avoid.
 */
function startRun(d: RunnerDispatch, args: string[]): StartRun {
  const log = d.log ?? ((message: string) => console.error(message));
  const attempts = DISPATCH_RETRY_DELAY_MS.length + 1;
  for (let attempt = 1; ; attempt++) {
    const call = dispatchWorkflowAttempt(d.context, runnerWorkflow(), args, d.log);
    if (call.ok) return { started: true };
    const rejection = classifyDispatchRejection(call.error);
    logOp("dispatch-attempt", {
      target: d.type,
      agent: d.agent,
      number: Number(d.number),
      attempt,
      rejection,
    });
    const delay = DISPATCH_RETRY_DELAY_MS[attempt - 1];
    if (rejection === "permanent" || delay === undefined) {
      log(
        `${d.context}: GitHub rejected the dispatch of ${d.agent} on #${d.number} ` +
          `(${rejection === "permanent" ? "permanently" : `still, after ${attempts} attempts`}), so nothing was started`,
      );
      return { started: false, cause: call.error, attempts: attempt };
    }
    log(
      `${d.context}: the dispatch of ${d.agent} on #${d.number} was refused transiently ` +
        `(attempt ${attempt} of ${attempts}), waiting ${delay}ms and trying again`,
    );
    Bun.sleepSync(delay);
  }
}

/**
 * Whether the thread owes a `wrapped-up` record for the handover this refusal broke (#847).
 *
 * The fact is a handover that did not complete: the machinery put an ask down, no run
 * claimed it, and the call that would have started one was refused. That is the state
 * `domain/work/handover.ts` names, so the record is decided by its one writer rather than
 * by an ending of this module's own — a turn ending says how a TURN ended, and no turn was
 * taken here.
 *
 * `taker` is `{read: true, finished: true}`, and neither half is a guess: the run that was
 * to claim this ask does not exist, because the call that would have started it was
 * refused, and the job that made the call is about to end. It is the fact
 * `report-pre-claim-failure.ts` states from inside the dying job, reached from the other
 * side — there the gate is the claim step not having run, here it is the refusal.
 *
 * `undefined` when the thread could not be read. `wrapUpHandover` will not declare a
 * handover dead on a read nobody could make, and a record written on this side of a failed
 * read could settle an ask a run did claim after all.
 */
function settleHandover(d: RunnerDispatch, ending: RefusalEnding): WrapUp | undefined {
  const log = d.log ?? ((message: string) => console.error(message));
  try {
    return wrapUpHandover({
      bodies: listComments(d.repo ?? "{owner}/{repo}", d.number).map((comment) => comment.body ?? ""),
      readers: endingWalkReaders,
      ask: ending.answers,
      run: ending.run,
      taker: { read: true, finished: true },
    });
  } catch (e) {
    log(`${d.context}: could not read the thread on #${d.number}, so the handover of #${ending.answers} was not recorded: ${e}`);
    return undefined;
  }
}

/**
 * The thread as it reads at the moment a failed dispatch writes its notice (#1052).
 *
 * The canonical read (`domain/work/thread-standing.ts`), made here rather than handed
 * over: the notice's first sentence and its advice depend on whether a run holds the
 * turn NOW, and a snapshot from the top of the dispatch — the settlement's own read is
 * one — is about a thread that has moved since. Only what the notice needs is kept: an
 * open claim, or the fact that there is none, or that nobody could read it.
 */
function dispatchStandingAt(d: RunnerDispatch, log: (message: string) => void): DispatchNoticeStanding {
  try {
    const standing = readThreadStanding({
      readers: threadReaders,
      thread: () => readRunWatchThread(d.repo ?? "{owner}/{repo}", d.number).entries,
    });
    if (!standing.readable) return { kind: "unreadable" };
    const claim = standing.openClaim;
    return claim === undefined ? { kind: "empty" } : { kind: "claimed", ask: claim.ask, run: claim.run };
  } catch (error) {
    // No thread read, no claim to report: "unreadable" is what the notice says, and it
    // says it instead of the "nothing is running" a failed read cannot support.
    log(`${d.context}: could not read the thread on #${d.number} while writing the dispatch notice: ${error}`);
    return { kind: "unreadable" };
  }
}

/**
 * Settle a hand-off whose dispatch GitHub refused, and put the cause on the thread.
 *
 * The third way a hand-off's promise breaks (#194), and the one where a person can do
 * something — but only if they are told what happened. Three things go on the thread, or
 * two:
 *
 *   - the marker this dispatch posted comes back down. It is a phantom ask: no run will
 *     ever claim it, and leaving it is the "a run is coming" that #194 is about.
 *   - the handover is settled through `settleHandover` — `wrapped-up`, decided by the one
 *     writer, which is also what stops a record being written beside a claim.
 *   - the notice, which quotes what `gh` printed. When the settlement could not be made —
 *     the thread would not read — the notice goes alone rather than being lost with it.
 *
 * A refusal GitHub reported while a run HAS the ask is not a failed handover at all: the
 * response was lost, the run went out, and it will speak for itself. Nothing is declared
 * and no notice is posted there, because "nothing will retry this, start it by hand" would
 * be false about a run that is working.
 *
 * The outcome stays `failed` in every case: nothing was dispatched by this call, and the
 * step that made it has to report that.
 */
function refuseRejectedDispatch(
  d: RunnerDispatch,
  markerId: string | undefined,
  failed: { readonly cause: string; readonly attempts: number },
): "failed" {
  const log = d.log ?? ((message: string) => console.error(message));
  const ending = d.refusalEnding;
  // No chain identity: the caller holds its own account of a dispatch that failed — the
  // aggregation answers `dispatch-failed`, takes its marker back itself, and writes the
  // notice through `onRejected` — so a notice here would be a second one about one event.
  //
  // `onRejected` is called HERE rather than anywhere below, and that is the boundary rather
  // than an accident: a hand-off's settlement can come back `taken`/`answered`, meaning a
  // run may be working after all, where "failed" would be false (see that check below). No
  // caller passes both today; this is where the two must not meet.
  if (ending === undefined) {
    d.onRejected?.(failed);
    return "failed";
  }
  if (markerId !== undefined) {
    gh("api", "--method", "DELETE", `repos/${d.repo ?? "{owner}/{repo}"}/issues/comments/${markerId}`);
  }

  const settlement = settleHandover(d, ending);
  if (settlement !== undefined && !settlement.write && (settlement.why === "taken" || settlement.why === "answered")) {
    log(
      `${d.context}: GitHub reported an error for the dispatch of ${d.agent} on #${d.number}, but the ask ` +
        `#${ending.answers} was ${settlement.why === "taken" ? "claimed" : "answered"} anyway, so nothing was declared failed`,
    );
    return "failed";
  }

  // The thread as it reads NOW (#1052). The settlement above reads it too, and the two are
  // not the same question: the settlement asks whether THIS handover completed — a claim
  // or an ending naming its ask — while the notice's first sentence is about whether a run
  // is on its way at all. A claim naming another ask is a parallel dispatch that took the
  // node; a lost answer's run may have written one seconds ago, and the notice must not
  // send a person to ask for work that is already in hand.
  const standing = dispatchOutcomeUnknown(failed.cause) ? dispatchStandingAt(d, log) : undefined;

  const notice = dispatchFailedNotice({
    agent: d.agent,
    number: Number(d.number),
    context: d.context,
    notify: d.notify ?? "",
    rejection: failed.cause,
    attempts: failed.attempts,
    standing,
  });
  // The record's writer is also the audience tag's, so the notice does not write a second
  // one over it: a comment carrying both would say whose words those are twice.
  const body = settlement?.write === true ? handoverRecordBody(settlement.record, notice) : withLLMContext("exclude", notice);
  gh("issue", "comment", String(d.number), ...(d.repo ? ["--repo", d.repo] : []), "--body", body);
  return "failed";
}

/**
 * Dispatch the runner, unless the target is not open, already has a turn, or — for a
 * dispatch that answers a request — the wait it answers has already resolved.
 *
 * Callers that have a fallback (closing an issue directly rather than asking an agent
 * to) branch on the outcome; callers that do not should at least not treat anything
 * but `"dispatched"` as success.
 */
export function dispatchRunner(d: RunnerDispatch): DispatchOutcome {
  // An empty agent is refused here rather than sent to GitHub, which rejects it with
  // `HTTP 422: Required input 'agent' not provided`. The doc comment on
  // `aggregation.ts`'s `parentAgent` has claimed this refusal for a while; it was not
  // there, and the 422 was the only thing that stopped a run for an agent called "".
  //
  // The caller that reaches this is the aggregation gate, when the parent's thread
  // names no agent -- see `mostRecentAgent`. `failed` is the honest answer: nothing is
  // running and nothing will retry, which is what the gate reports as
  // `dispatch-failed`.
  if (!d.agent.trim()) {
    const log = d.log ?? ((message: string) => console.error(message));
    log(`${d.context}: no agent was named, so nothing was dispatched (an empty agent is not a run).`);
    return "failed";
  }

  const state = readTargetState(d.number, d.repo);
  if (!mayStartWorkOn(state)) return refuseClosedTarget(d, state);

  // The marker goes out before the check, so the check has something to be ordered
  // against. A dispatch that answers a request posts no marker — the request it would
  // find is its own — so instead of the ordering check its claim is verified the
  // other way: the request it names must still be waiting (#285, #1230). A dispatch
  // whose caller already wrote the directive comment (`markerCommentId`) uses that
  // comment as the marker rather than posting a second one. Either way the run starts
  // with an `ask` to claim: the claim's own comment where the request lives on one,
  // the marker's id where the marker is the ask, and nothing for a request the node's
  // body carries — that run mints its marker at claim time (#636).
  let ask: number | string | undefined;
  let markerId: string | undefined;
  if (d.claim !== undefined) {
    const refusal = verifyClaim(d, d.claim);
    if (refusal !== undefined) return refusal;
    ask = d.claim.kind === "comment" ? d.claim.id : undefined;
  } else {
    const provided = d.markerCommentId === undefined ? "" : String(d.markerCommentId).trim();
    markerId = provided === "" ? postDispatchMarker(d) : provided;
    const refusal = refuseOutstandingRequest(d, markerId, provided === "");
    if (refusal !== undefined) return refusal;
    ask = d.ask ?? markerId;
  }

  const args = [
    ...(d.repo ? ["--repo", d.repo] : []),
    "--field", `agent=${d.agent}`,
    "--field", `number=${d.number}`,
    "--field", `type=${d.type}`,
    "--field", `notify=${d.notify ?? ""}`,
    // The ask this run claims at start (#285). Empty is the honest "no ask comment
    // yet" — a body-started run, which mints its own at claim time (#636) and
    // claims that.
    "--field", `ask=${ask ?? ""}`,
    // Always sent, so the input has a value on every path rather than defaulting in
    // one place and being absent in another.
    "--field", `reload_count=${d.reloadCount ?? 0}`,
    // Empty when a person or the machinery started the run -- see `dispatchedBy`.
    "--field", `dispatched_by=${d.dispatchedBy ?? ""}`,
  ];
  const start = startRun(d, args);
  if (!start.started) return refuseRejectedDispatch(d, markerId, start);
  // The default classification compares the target with this run's own node
  // (`run-node.ts`): onto it moves the turn on, under it starts work and leaves this
  // node waiting. `continuesChain` overrides it for the dispatch that is the run's
  // own conclusion landing on another node — neither on it nor under it — whose
  // caller passes the fact the comparison cannot recover. See `RunnerDispatch` and
  // `ops-log.ts` for what the two op names decide.
  const here = nodeNumber();
  const elsewhere = d.continuesChain !== true && here !== undefined && String(d.number) !== String(here);
  logDispatch(d.type, d.agent, { number: Number(d.number), ...(elsewhere ? { elsewhere: true } : {}) });
  return "dispatched";
}
