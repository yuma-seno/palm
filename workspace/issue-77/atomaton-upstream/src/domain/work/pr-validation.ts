/**
 * pr-validation.ts — decides what a pull request's validation run means: whether
 * it passed, who works next, and what to say about it.
 *
 * The decision half of the pair whose I/O half is `scripts/validate-pull-request.ts`.
 * Everything here is a pure function of a conclusion string, the one thread fact
 * routing needs, and who the thread's calls name -- so the whole truth table is
 * testable without a `gh` in the loop. The same split
 * `domain/delivery/merge-readiness.ts` uses.
 *
 * ## The one rule the table serves
 *
 * Machinery starts an agent only where a CALL is waiting: a person's command, an
 * agent's hand-off, the `/<agent>` line the pull request was opened with. Where the
 * thread's ball is anywhere else -- a run in flight, a chain already started, a turn
 * a run handed back to a person -- nothing is dispatched, and nothing is posted on
 * the verdict either. The routing used to send a green verdict back to whoever made
 * the newest ask, and a red one to the engineer who opened the pull request, both
 * without a call: the asker was re-run to judge its own answer, and the opener was
 * re-run to fix a failure nobody asked it to fix, in both cases while its own report
 * was still being written.
 *
 * A red verdict meets the same gate as a green one. It used to dispatch on green
 * alone and leave red to a person, through a notice that ended up with nobody to
 * read it: on a release pull request it pinged the repository owner after every run,
 * and on an agent's pull request it repeated what the run that pushed had already
 * said. What tells a person what failed is the failure comment this domain's caller
 * posts; what continues the work is the call the thread carries, red or green.
 */
import { addresseeName, type Addressee } from "./addressee.ts";
import { handbackStands, type HandoverAnchor } from "./handback.ts";
import type { ThreadStanding } from "./thread-standing.ts";
import type { RequestClaim, ResolvedRequest, ThreadHold } from "./thread.ts";
import type { NextTurn } from "./turn.ts";

/** Conclusions GitHub reports for a completed run that should count as passing. */
const PASSING = new Set(["success", "skipped", "neutral"]);

/**
 * Whether a conclusion is a pass.
 *
 * Named rather than left as the set, because the same vocabulary answers three
 * questions: the verdict below, the standing verdict on a check run
 * (`domain/delivery/standing-verdict.ts`), and `validate-pull-request.ts` adopting an
 * existing CI run instead of asking CI again only where that run passed (#811). One set
 * of words, one place they are compared.
 *
 * It lives in this inner context because what a run's conclusion word MEANS is settled
 * here first, and a check run carries the same field and the same words. The arrow
 * therefore runs delivery → work, which is the allowed direction; a copy in delivery
 * would have had this module import outward to reach it.
 */
export function conclusionPassed(conclusion: string | null): boolean {
  return PASSING.has((conclusion ?? "").trim().toLowerCase());
}

/**
 * What this validation run concluded, as one of four distinguishable answers.
 *
 * `passed`               CI is green; the call the thread names works next, where the ball is with one.
 * `failed`               CI is red; the same call works next, where one is waiting, and
 *                        the failure comment tells a person what broke.
 * `no-conclusion`        the run timed out, was cancelled, or could not be found.
 * `deliverable-invalid`  the pull request would merge a `.github/atomaton/` that
 *                        cannot start a run, so CI was never dispatched.
 * `dispatch-refused`     no dispatch form was valid for this commit, so CI was never
 *                        started and there is no run to judge. Failing checks and a brief
 *                        like the one above, and the reason names what is wrong -- it is
 *                        not the pull request's `.github/atomaton/`.
 * `deliverable-unchecked` the rules the tree would be judged by could not be established,
 *                        so the deliverable check could not be performed and CI was never
 *                        dispatched. Nobody's defect, and nobody's pass either: a check
 *                        that did not happen must not read as one that found nothing.
 */
export type ValidationVerdict =
  | "passed"
  | "failed"
  | "no-conclusion"
  | "deliverable-invalid"
  | "dispatch-refused"
  | "deliverable-unchecked";

/**
 * The sentence a verdict that starts nobody hands the turn with, kept apart from
 * `summary` so its writer can judge it on a read taken at the moment it writes (#1041).
 *
 * `summary` is the verdict's words as of the read it decided on, and it stays that: it
 * is a step output, and the run log's account of what it concluded. The failure brief,
 * though, is posted seconds after that read — behind the check-run writes and the hold
 * markers' take-down — and a parallel validation can have dispatched a run and claimed
 * the turn in between. "Nobody was dispatched" written under that run is the stale
 * promise; the writer re-judges this clause on the canonical read and lets the thread
 * say what it says instead. See `failureBrief`.
 */
export interface ValidationHandOver {
  /** The factual half: what this validation concluded or could not conclude. */
  readonly lead: string;
  /** The person-ward half: nobody was dispatched, and who a person can ask. */
  readonly clause: string;
}

export interface ValidationOutcome {
  /**
   * What the run concluded.
   *
   * Returned rather than left for the caller to work out, because the caller
   * worked it out wrongly. It ran `checks.every((c) => c.conclusion === "success")`,
   * and `checks` holds one entry per required context — so on a base branch that
   * requires no status checks, `checks` is `[]`, `every()` is `true`, and a
   * failing CI run was read as a passing one.
   *
   * That case is not hypothetical: `validate-pull-request.ts` treats an empty
   * required list as legitimate and only warns. The consequences chained. The
   * failure comment was skipped while `nextAgent` still said `engineer`, so the
   * engineer was dispatched with no brief, no summary and no failing-run URL —
   * and the failure comment was the retry tally, so nothing bounded the loop the
   * verdict used to feed. This constant is the `[]-every()` lesson's other half:
   * we read the checks, and there were none.
   *
   * `adapters/github/branch-rules.ts` records the same `[].every()` defect being fixed once
   * already. It was fixed at the input — "we could not read the required checks"
   * — and this is the other half: we read them, and there are none.
   */
  verdict: ValidationVerdict;
  /**
   * Who runs next, when anybody does, and the request that asks for it. Absent hands
   * back to a person.
   *
   * It was `nextAgent: string`, where `""` meant nobody — the spelling of absence
   * this domain kept reaching for and the one that reads as a name until you
   * check. `NextTurn` is the same edge `domain/work/turn.ts` names when a run
   * hands off, which is what this is: the validation is a turn on the pull
   * request, and this is who it gives it to.
   *
   * The claim rides with the destination (#1230) because a dispatch that fulfils a
   * request has to be able to name it: the comment the request lives on, or — for a
   * pull request opened with its `/<agent>` line and nothing else — the body. It was a
   * separate `ask` input on the dispatch, and an empty one there was read as "no
   * request at all", which is how a named reviewer came to be silently skipped.
   */
  next?: ValidationNext;
  /** One line saying what the verdict concluded and who it went to. */
  summary: string;
  /**
   * What this verdict says to the person it hands the node to, when it starts nobody.
   * Absent on every verdict that dispatches a run or makes no absence claim — those
   * have nothing here to re-judge. See `ValidationHandOver`.
   */
  handOver?: ValidationHandOver;
}

/**
 * The run being judged, and what the thread says about who holds the ball.
 *
 * An object rather than positional parameters because `reviewerRequest` and
 * `engineerAgent` are adjacent, mean opposite things, and one of them carries the
 * request's own identity as well: swapping them type-checks, passes nothing, and
 * inverts every routing decision this function makes.
 *
 * ## Where the two names come from
 *
 * Neither is a setting and neither is a literal. `reviewerRequest` is what the pull
 * request asks for -- the `/<agent>` line in its own body, or the newer call a
 * comment made. `engineerAgent` is who opened it, from the `atomaton:origin-agent`
 * tag. Both are read from the pull request and its thread, so a project that
 * renames an agent gets the new name everywhere without touching this file.
 *
 * Neither dispatches on its own: `reviewerRequest` runs only where the hold says a
 * call is waiting (`free` or `parked`), and `engineerAgent` is never dispatched at
 * all -- it is the name the failure comment offers, the agent a person can ask for.
 *
 * Either may be absent, and absent is a real answer: nobody was named, or the name the
 * thread carried has no definition. The verdict then dispatches nobody, and the
 * failure comment is the only thing left that can say who a person could ask for the
 * work.
 *
 * Both are destinations rather than names, resolved where they were read -- the
 * `/<agent>` line and the `atomaton:origin-agent` tag are both strings out of a pull
 * request. Read as `string`, an unresolvable name arrived here indistinguishable from
 * a live one, and the routing below then decided whether to hand the turn to it.
 */
export interface ValidationInput {
  /** GitHub's own conclusion for the dispatched run. Empty means it never reached one. */
  conclusion: string;
  /**
   * The thread's newest call — the agent, and the request that carries it — from the
   * body's `/<agent>` line or a comment's. This is who works next, and the ask the run
   * that starts for it claims (#1230).
   */
  reviewerRequest?: ResolvedRequest;
  /** The agent that opened the pull request, from `atomaton:origin-agent` -- the name the failure comment offers. */
  engineerAgent?: Addressee;
  /**
   * Where the ball sits when the verdict lands, from `threadHold`.
   *
   * The gate on every verdict's dispatch. A call waiting for the work (`free`)
   * and the park that promised the machinery would collect it (`parked`) let the
   * standing request run; a run in flight, a chain already started, or a turn
   * handed back to a person start nothing. Absent reads as `with-person` -- the
   * direction that starts nothing, which is the side that cannot start a run
   * nobody asked for.
   */
  hold?: ThreadHold;
  /**
   * Ways the pull request's own `.github/atomaton/` is inconsistent, from
   * `validate-deliverable.ts`. Empty is the normal case.
   *
   * Non-empty means CI was never dispatched, and the `conclusion` field is
   * therefore empty for a reason that has nothing to do with a run timing out.
   * That is why this is judged before `conclusion` is looked at: read in the
   * other order, a broken deliverable would report as `no-conclusion` — a
   * verdict that deliberately dispatches nobody, because there is no defect to
   * hand anyone. Here there is one, and its author is the agent that just wrote it.
   */
  deliverableProblems?: readonly string[];
  /**
   * Why the check workflow could not be started, when `ciDispatchArgs` refused every
   * form. Absent is the normal case.
   *
   * Separate from `deliverableProblems` on purpose: both mean "CI was not run", and the
   * headline this domain renders for the other one is `.github/atomaton/ is not
   * internally consistent` -- which is false here. A refusal is about the DEFAULT
   * branch's copy of the workflow, or about a read that failed, and a brief claiming the
   * pull request's own tree is broken sends its reader to the wrong tree.
   */
  dispatchRefused?: string;
  /**
   * Why the deliverable check could not be performed at all, from
   * `validate-deliverable.ts`. Absent is the normal case.
   *
   * The third answer beside the two above, and separate for their reason: a broken
   * deliverable is the pull request's own defect, a refused dispatch is the default
   * branch's workflow, and this one is neither — a tree from a release whose rules cannot
   * be established (an asset published before the rules were version data at all), so
   * nothing about the tree was checked. It is nobody's defect and still nobody's pass, so
   * the verdict blocks the merge like the others and says why instead of reading as clean.
   */
  cannotCheck?: string;
  /**
   * GitHub's status word for the run the wait was on — `queued`, `in_progress`, or
   * `completed` for a run that ended without a conclusion. "" means no run of the check
   * workflow could be found for this commit at all.
   *
   * Only the `no-conclusion` verdict reads it, and it reads it for the one thing the
   * conclusion cannot say: whether the run never started, was still going, ended without
   * an answer, or was not there at all. See `noConclusionLead`.
   */
  ciRunStatus?: string;
}

/**
 * Whether the required contexts are written as passing.
 *
 * One rule, in one direction: a context passes when the verdict is `passed` and on
 * no other verdict. It used to be a list of check runs on the outcome, one per
 * context, each carrying this same answer — so the outcome restated the verdict
 * once per required context, and the caller could read either.
 *
 * It read the wrong one. `checks.every((c) => c.conclusion === "success")` is
 * `true` for the empty list a base branch with no required checks produces, so a
 * failing run was taken for a passing one: no comment was posted, the engineer was
 * dispatched with no brief, and the tally that bounds that loop never advanced.
 * See `ValidationOutcome.verdict` for what that cost.
 *
 * A field derivable from another field is a second answer to one question. This is
 * the derivation, named, and the caller writes the check runs from it.
 */
export function contextsPassed(verdict: ValidationVerdict): boolean {
  return verdict === "passed";
}

/**
 * Who this verdict hands the turn to, and the request that asks for it (#1230).
 *
 * `NextTurn` plus the claim, because the dispatch that fulfils the request has to name
 * it: a comment's id, or the node's body when that is what asked. The two travel
 * together so the second cannot be forgotten by a caller that kept only the first.
 */
export interface ValidationNext extends NextTurn {
  readonly claim: RequestClaim;
}

/**
 * The hand-off, or nothing when the caller has nobody configured for the role.
 *
 * An unset `reviewerRequest` or `engineerAgent` is a project that has not named one,
 * and a hand-off to the empty string is the bug that shape invites: it reads as a
 * dispatch right up to the moment something tries to run an agent called "". The
 * absent case is now absent all the way down — there is no name to spell "".
 */
function handTo(request: ResolvedRequest | undefined): { next?: ValidationNext } {
  return request === undefined ? {} : { next: { agent: request.agent, claim: request.claim } };
}

/**
 * The sentence fragment that says who can be asked for the fix, when a name exists.
 *
 * `engineerAgent` -- the pull request's origin agent -- is never dispatched by this
 * verdict; it is the name a person needs when the verdict dispatches nobody. Empty,
 * the whole clause goes: a person's own pull request has nobody to suggest.
 */
function askFor(engineerAgent: Addressee | undefined): string {
  return engineerAgent === undefined ? "" : ` Comment /${addresseeName(engineerAgent)} on this pull request to ask for it.`;
}

/**
 * Whether GitHub's status word means a run that was asked for and never began.
 *
 * `queued` is the ordinary one, and `requested`, `pending` and `waiting` are the same
 * fact in GitHub's other spellings (an approval, an environment, a concurrency group).
 * Both readers of an empty conclusion need it — the verdict's brief, and the expiry
 * notice that follows it seconds later — and every one of the words means the work had
 * not begun, which is the sentence #1158 is about: a run in that state is not "in
 * progress".
 */
export function runNeverStarted(status: string): boolean {
  return ["queued", "requested", "pending", "waiting"].includes(status.trim().toLowerCase());
}

/**
 * What a `no-conclusion` verdict says happened, in the words of what the wait saw.
 *
 * The wait knows MORE than "no conclusion": `runCiAndWait` holds the run's own status
 * from its last read, and a run GitHub still had queued is a different event from one
 * that was still going when the ceiling arrived, or from a search that found no run at
 * all. The old sentence asserted the first two at once ("a run that was still going when
 * the wait ran out, or one that never reported") and was therefore wrong about whichever
 * was true; this says the one that was.
 *
 * The second sentence is the machinery's own write and is not CI's answer: a verdict that
 * is not `passed` records one failing check run per required context, so the commit is
 * blocked from merging the moment this verdict lands, and nothing lifts that but a verdict
 * that passes. A person reading "no conclusion" has to know the machinery closed the check
 * rather than that the check is merely unanswered.
 *
 * `runStatus` is `ValidationInput.ciRunStatus`: GitHub's status word as the wait read it —
 * or "" when no run of the workflow could be found for the commit, which is the only arm
 * that may say anything about a run being absent.
 *
 * ## Why `completed` is its own sentence
 *
 * A run that finished without a conclusion and a search that found no run both arrive here
 * with an empty conclusion, and the comment carries a URL for the first of them. Calling
 * THAT one "could not be found" printed a denial and the run's own link in one comment —
 * the same class of contradiction #1158 is about, one arm further in. `completed` is
 * GitHub's one finished status, the same word `adapters/github/run-status.ts` compares.
 */
export function noConclusionLead(runStatus: string): string {
  const status = runStatus.trim().toLowerCase();
  const seen =
    status === ""
      ? "CI never reported a conclusion, and the run the wait was for could not be found."
      : status === "completed"
        ? "CI's run finished without recording a conclusion, so the check it was meant to decide was never answered."
        : runNeverStarted(status)
          ? `CI never started: the run was still \`${status}\` in GitHub's Actions queue when the wait for it ran out — a stall in the queue, not a verdict on the commit.`
          : status === "in_progress"
            ? "CI never reported a conclusion: the run was still going when the wait for it ran out."
            : `CI never reported a conclusion: the run was still \`${status}\` when the wait for it ran out.`;
  return `${seen} This validation recorded a failing check on this commit, so the pull request will not merge until a verdict that passes is written.`;
}

/**
 * Translate a completed CI run into a verdict, who works next, and one sentence.
 *
 * The same gate on every verdict that has work behind it: where the thread's ball is
 * a call waiting for this answer (`free`, or the `parked` whose collection this
 * validation is), the agent that call names works next. Everywhere else -- a run in
 * flight, a chain already carrying the call, a turn handed back to a person, a thread
 * that could not be read, or a call that names nobody -- nothing is dispatched.
 *
 * Red meets that gate like green, and did not always. It dispatched nobody on the
 * theory that the failure was a person's to route, and told them so through a notice
 * of its own; a person who had already asked for the fix got the notice instead of
 * the fix. What a red verdict owes a person is what broke, which is the failure
 * comment this domain's caller posts, and what it owes the work is the call the
 * thread is holding.
 *
 * An empty `conclusion` — the run timed out, was cancelled, or could not be
 * found — is deliberately NOT treated as a failure to hand to the engineer:
 * there is no defect to fix, and dispatching one would spend a model run
 * discovering that. It writes a failing check, which blocks the merge, and
 * stops — `contextsPassed` is what makes that check a failing one. A human reads
 * the pull request and decides.
 */
export function decideValidationOutcome(input: ValidationInput): ValidationOutcome {
  const { conclusion, reviewerRequest, engineerAgent } = input;

  // The one gate every verdict below reads. Absent is a caller that could not
  // answer, and it reads as `with-person` -- the direction that starts nothing,
  // which is the side that cannot start a run nobody asked for.
  const hold = input.hold ?? ({ kind: "with-person" } as const);
  const callWaiting = hold.kind === "free" || hold.kind === "parked";
  const next = callWaiting ? handTo(reviewerRequest) : {};
  // Whether the work was actually handed on. Not the same question as `callWaiting`:
  // a call that names nobody starts nothing either, and then the failure comment is
  // the only thing that can carry a name.
  const handedOn = next.next !== undefined;

  // First of all, because it is the one answer that was never about the work: the rules the
  // tree would be judged by could not be established, so there is no problem list and no
  // run, and a sentence saying either would send its reader to the wrong thing. Nothing is
  // dispatched on it -- there is no defect for an agent to fix, and the request the thread
  // carries cannot be answered by starting one of them -- so `next` is not spread and the
  // person-ward clause is always the summary's own.
  const cannotCheck = (input.cannotCheck ?? "").trim();
  if (cannotCheck) {
    return {
      verdict: "deliverable-unchecked",
      summary: `The deliverable could not be checked: ${cannotCheck}. CI was not run, and nothing was dispatched.${askFor(engineerAgent)}`,
    };
  }

  // No form was valid, so there is no run and no conclusion -- and the reason is the whole
  // of what this verdict knows. Judged like the broken deliverable below (failing checks,
  // a brief) but with its own name and its own sentence, because the two are different
  // faults: that one is the pull request's declared machinery, this one is the workflow
  // it would be checked by. The caller has already refused to dispatch; this is what the
  // pull request is told and what blocks its merge.
  const dispatchRefused = (input.dispatchRefused ?? "").trim();
  if (dispatchRefused) {
    return {
      verdict: "dispatch-refused",
      ...next,
      summary: handedOn ? dispatchRefused : `${dispatchRefused}${askFor(engineerAgent)}`,
    };
  }

  // Judged next, and treated as the red CI run it stands in for: failing checks so
  // the merge is blocked, a comment so whoever acts next has the problems at once.
  // Failing the workflow step instead would have written no check at all, which
  // leaves the required context pending forever — a pull request only a human can
  // rescue, for a mistake an agent makes in the ordinary course of editing its own
  // tool surface.
  const deliverableProblems = input.deliverableProblems ?? [];
  if (deliverableProblems.length > 0) {
    const count = `${deliverableProblems.length} problem${deliverableProblems.length === 1 ? "" : "s"}`;
    const headline = `.github/atomaton/ is not internally consistent (${count}), so CI was not run.`;
    return {
      verdict: "deliverable-invalid",
      ...next,
      summary: handedOn ? headline : `${headline}${askFor(engineerAgent)}`,
    };
  }

  const normalised = conclusion.trim().toLowerCase();
  const passed = conclusionPassed(conclusion);

  if (passed) {
    if (handedOn) {
      return { verdict: "passed", ...next, summary: `CI concluded ${normalised}.` };
    }
    // Every state that hands the turn elsewhere, named: the summary is a step output
    // and, for these verdicts, the whole of what this run says about itself.
    const because: Record<ThreadHold["kind"], string> = {
      free: "the thread names no agent to start",
      parked: "the thread names no agent to start",
      "in-flight": "a run already holds this pull request, and its own report is the thread's next word",
      chain: "the thread's newest word handed the work to another agent, and that call is the chain's to carry",
      "with-person": "the thread's newest word handed the turn back to a person",
      unreadable: "the thread could not be read to rule out a run in flight",
    };
    return {
      verdict: "passed",
      summary: `CI concluded ${normalised}, and nothing was dispatched: ${because[hold.kind]}.`,
    };
  }

  if (!normalised) {
    const lead = noConclusionLead(input.ciRunStatus ?? "");
    const clause = "No agent was started. Comment `/<agent>` here to have this commit checked again.";
    return {
      verdict: "no-conclusion",
      handOver: { lead, clause },
      summary: `${lead} ${clause}`,
    };
  }

  // Red. The failing-run URL and the checks ride on the comment this verdict's caller
  // posts, so a dispatched run gets the one line and reads the comment for the rest.
  // The automatic retry this replaced started the opener without a call, on a verdict
  // nobody had asked it to act on.
  if (handedOn) {
    return { verdict: "failed", ...next, summary: `CI concluded ${normalised}.` };
  }
  const lead = `CI concluded ${normalised}.`;
  const clause = `Nobody was dispatched to fix it.${askFor(engineerAgent)}`;
  return {
    verdict: "failed",
    handOver: { lead, clause },
    summary: `${lead} ${clause}`,
  };
}

/**
 * Whether a verdict leaves the pull request waiting for a person, with nobody to start.
 *
 * The case it names is exactly one: green, and nobody to dispatch. A pull request
 * opened with `reviewer: ""` -- the deliberate none (#821) -- carries no `/<agent>`
 * line, so `next` is absent however green CI is, and under `free` or `parked` that
 * absence is the whole story: the work is done and it waits for a person. That is a
 * fact the label `atomaton/waiting-for-person` can carry and the thread cannot show
 * at a glance; the label write lives in the validation workflow, this decides it.
 *
 * Every other hold is NOT this state, and says so: a run in flight, a chain already
 * carrying the call, a person who already holds the turn, or a thread that could not
 * be read. In all of those the labels record a turn some other actor took, and
 * writing this one would claim a hand-over the validation never made.
 *
 * Red is excluded for a second reason, and it is the reason nobody may relax this:
 * `applyTurnLabels("with-person", ...)` runs `ensureMergeableAtHandoff` (#632), which
 * dispatches a validation when a required check is missing from — or failing on — the
 * head commit. On a red verdict that is every time, so the label write would start a
 * validation whose verdict lands here again: a loop with CI at the bottom of it. Green
 * is different because the mirror this script just wrote for the head is passing, so
 * the hand-off check skips and the write is the last word.
 */
export function handsToPerson(outcome: ValidationOutcome, hold: ThreadHold): boolean {
  const mayStart = hold.kind === "free" || hold.kind === "parked";
  return outcome.verdict === "passed" && outcome.next === undefined && mayStart;
}

/**
 * The failure brief's opening sentence, judged on the thread as it reads at the post
 * (#1041).
 *
 * `ValidationHandOver` carries what the verdict decided to say; whether it may still be
 * said is a question about the thread NOW, and it is the shared handover judgment's
 * (`domain/work/handback.ts`) — the same rules every person-ward write passes. The
 * brief is a person-ward write: it tells a person the turn is theirs and offers the
 * agent to ask. Where a newer dispatch, a newer claim or a newer ending has taken the
 * turn since, the brief says what the thread says instead of the absence it decided on.
 *
 * `anchor` is how this validation names its own words: the ask it was started for. A
 * validation that carries no ask names nothing, and no check is skipped on its behalf —
 * the decision-time words are kept rather than judged against an identity that does not
 * exist, the same waiver `expire-checks-wait.ts` records for its ask-less arm.
 */
export function failureBrief(
  handOver: ValidationHandOver,
  standing: ThreadStanding,
  anchor: HandoverAnchor,
): string {
  const decided = `${handOver.lead} ${handOver.clause}`.trim();
  if (anchor.newest === undefined) return decided;
  const verdict = handbackStands({ standing, checksScope: "none", anchor });
  if (verdict.stands) return decided;
  if (!standing.readable) {
    return `${handOver.lead} Whether a run is on its way could not be read from the thread, so read it before asking for another.`;
  }
  const claim = standing.openClaim;
  return claim !== undefined
    ? `${handOver.lead} A run already holds the turn (\`atomaton:took=${claim.ask}\`, run ${claim.run}), so this validation started nobody.`
    : `${handOver.lead} A newer turn is on the thread since this verdict, so this validation started nobody.`;
}
