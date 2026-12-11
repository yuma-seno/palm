/**
 * closed-target.ts — what happens when work meets an issue or pull request that is closed.
 *
 * Three paths used to walk straight past a closed target, and all three did it
 * silently: a person closing an issue did not stop the run working on it, a slash
 * command on a closed issue started an agent, and the machinery's own handoff
 * dispatched onto a closed number. The last one is not hypothetical — #803 was closed
 * by hand and eighteen seconds later the aggregation gate re-invoked its atomaton,
 * which went on to open a pull request. See #827.
 *
 * The rule this module encodes is one sentence: **a closed target is an answer, not an
 * obstacle.** Nothing here reopens anything, because closing is a person's decision and
 * a machine that undoes it is arguing rather than reporting. What each path does
 * instead is refuse, and say what will not happen now — which is the part that was
 * missing, not the refusal.
 *
 * Pure: callers read the state from GitHub, these decide and write the words.
 */
import type { NodeType } from "./node-type.ts";
import type { NodeState, RunHolding } from "./work-tree.ts";

/**
 * A dispatch target's state as far as this is concerned.
 *
 * "Nobody could read it" is deliberately its own case rather than being folded into
 * `open`. A lookup that failed is not evidence that the issue is open, and treating
 * it as such would make every guard here fail in the direction that lets work
 * through — the failure this repository keeps finding.
 * `guard-comment-during-run.ts` already refuses the same way for the same reason.
 *
 * It is `known: false` rather than a third `kind`, because it answers a different
 * question. `kind` and `state` say what the target IS; this says whether anybody
 * found out. Putting them in one enum is what let `state.kind === "unknown"` sit in
 * the same expression as `state.kind === "closed"` as though they were alternatives
 * of one thing.
 *
 * `labels` is what the node is wearing, from the same response — present only
 * because the turn-label writer (#352) removes only what is on, and a second
 * request to fetch it would be the "three spellings of one `gh` call" this reader
 * exists to prevent. Optional, because every caller before that one reads the
 * state alone, and none of them should have to name a field it does not use.
 */
export type TargetState =
  | { known: true; kind: NodeType; state: NodeState; labels?: string[] }
  | { known: false; why: string };

/**
 * Whether work may be started on a target in this state. Only an open one qualifies.
 *
 * A target nobody could read does not qualify either, and that is what `known`
 * separates: the answer to "is it open" and the answer to "could anyone tell" are
 * different, and only one of them is safe to guess.
 */
export function mayStartWorkOn(target: TargetState): boolean {
  return target.known && target.state === "open";
}

/**
 * Whether this target is a pull request that landed.
 *
 * The one ending GitHub makes final, and the reason the notices below read the way they
 * do: a merged pull request cannot be reopened and nothing can be started on it, so
 * "resume it" is advice nobody can follow there.
 *
 * Derived rather than stored. This used to be a `merged: boolean` carried beside a
 * `closed` case, which was the third place in this repository spelling the same
 * fact its own way: `NodeState` says a pull request that is `done` is one that
 * merged, and `kind` is already here.
 */
export function isMerged(target: TargetState): boolean {
  return target.known && target.kind === "pr" && target.state === "done";
}

/**
 * Whether a person could put this target back where work can run.
 *
 * Everything that ended reopens except a merge.
 */
export function canBeReopened(target: TargetState): boolean {
  return target.known && !isMerged(target);
}

/**
 * What a pull request's own close leaves on its thread when a run was working there.
 *
 * The other node kind's receipt, beside `stopOnCloseNotice`. A pull request that merges
 * or closes out from under a run does not stop it by itself either, and the run's own
 * thread is where that has to be said — nothing else reaches a running job.
 *
 * Two outcomes, two sentences, because they leave the person in different places. A
 * merge is final: the work the pull request carried is in, so nothing here is resumable.
 * A close that merged nothing leaves a pull request that can be reopened and dispatched.
 * Neither offers the way back — the run's own report says what it managed and how to
 * continue, and this says only what is true when it is posted.
 */
export function stopOnPullRequestCloseNotice(number: number, merged: boolean): string {
  if (merged) {
    return [
      "Atomaton: this pull request was merged while an agent was working on it, so the run has been asked to stop.",
      "",
      "Merging does not reach a run by itself — it kept going until this request arrived. The run stops after its current step, so it may take a minute.",
      "",
      "The work this pull request carried is merged already, so there is nothing here to resume. The run will report on this thread when it has stopped.",
    ].join("\n");
  }
  return [
    `Atomaton: #${number} was closed while an agent was working on it, so the run has been asked to stop.`,
    "",
    "Closing does not reach a run by itself — it kept going until this request arrived. The run stops after its current step, so it may take a minute.",
    "",
    "The run will report on this thread when it has stopped.",
  ].join("\n");
}

/**
 * How a person gets this target back into a state where work can run.
 *
 * A merged pull request is the case worth spelling out: GitHub offers no way to reopen
 * one, so "reopen it" is advice that cannot be followed, and a notice that gave it
 * would read as the machinery not knowing what it was looking at.
 *
 * The advice names the step, not the outcome (#1054). "Reopen #N and comment `/x` to run
 * it" promised a run this path does not start: the command is read by the parse step once
 * the node is open, and can be refused there for reasons of its own — a second command in
 * the same comment, a person whose commands are never read at all.
 */
export function recoveryAdvice(state: TargetState, number: number, command: string): string {
  if (state.known && !canBeReopened(state)) {
    return (
      `#${number} is merged, and GitHub cannot reopen a merged pull request. ` +
      `Open an issue for the follow-up instead.`
    );
  }
  return `Reopen #${number}, then comment \`${command}\` on it.`;
}

/**
 * Several logins as one `@a @b ` prefix, or `""` when there are none.
 *
 * The plural of `mention.ts`'s `mentionPrefix`, which is the one-login case. Kept
 * here rather than there because only this module names more than one person at a
 * time, and the two are different enough (a list, not a name) that folding them
 * together would make the common case read as the rare one.
 */
function mentionList(logins: readonly string[]): string {
  return logins.length > 0 ? `${logins.map((l) => `@${l}`).join(" ")} ` : "";
}

/**
 * The receipt a person reads after closing an issue a run was working on.
 *
 * A receipt, and deliberately not a record. Two things speak about one close: this,
 * from the workflow the close triggered, and the run's own result comment ten to
 * thirty seconds later. They used to say the same thing twice, mention the same
 * person twice, and one of them was lying: this claimed "the session is saved" when
 * the run that saves it had not stopped yet.
 *
 * So each says only what it actually knows when it speaks. This one knows the close
 * happened, that a run holds the issue, and that a stop has been asked for. It does
 * not know whether the run stops, whether the session survives, or that `/resume`
 * will work — the run knows those, and says them.
 *
 * No mention, for the same reason. A mention means "your turn"; the person who just
 * closed the issue has taken theirs, and what they have to do now is wait. The turn
 * comes back to them when the run reports, and that comment mentions them.
 *
 * ## Whether the root itself was working (#449, #1051)
 *
 * The first sentence used to be unconditional, and that made it a claim about the root
 * that was often false: a parent issue is closed all the time with nothing running on
 * it and work going on under it — and, with the merged-pull-request defect, with nothing
 * running anywhere. A person was told a run was being stopped on the very issue they
 * closed, and then saw no such run report.
 *
 * `holding` is that fact, and it is read at the moment this is written rather than from
 * the walk that decided what to stop — the walk read the thread seconds earlier, and the
 * sentence is about now (#1051). Three answers, and the third is not folded into the
 * others: a thread nobody could read does not make a run absent, so it says so and the
 * stop goes out anyway.
 */
export function stopOnCloseNotice(number: number, holding: RunHolding): string {
  if (holding === "unknown") {
    return [
      "Atomaton: this issue was closed. Whether a run was working on it could not be read, so this receipt cannot say whether anything here had to stop.",
      "",
      "A stop request went out anyway, in case a run is there.",
      "",
      `#${number} stays closed.`,
    ].join("\n");
  }
  if (holding === "idle") {
    return [
      "Atomaton: this issue was closed. Nothing was running on it, so no run here had to be stopped.",
      "",
      `#${number} stays closed.`,
    ].join("\n");
  }
  return [
    "Atomaton: this issue was closed while an agent was working on it, so the run has been asked to stop.",
    "",
    "Closing does not stop a run by itself — it kept going until this request reached it. The run stops after its current step, so it may take a minute.",
    "",
    `#${number} stays closed, and the run will report here when it has stopped.`,
  ].join("\n");
}

/**
 * What a person reads after closing an issue that had work under it.
 *
 * Closing is the end of a line of work, not of one node — see `domain/work/work-tree.ts`.
 * So the sub-issues and pull requests below go with it, and this says which, because a
 * close that quietly reached further than the person looked is the kind they find out
 * about later.
 *
 * `closed` and `stopped` are listed apart because they are different claims. A node
 * was closed; a run on it was asked to stop, which takes a moment longer and is the
 * part that is not done yet when this is posted.
 *
 * Every list here is what the writes ANSWERED, not what they were about to attempt: the
 * receipt used to be composed from the open nodes under the root and posted before the
 * closes ran, so a node GitHub refused to close was named as closed and the only trace
 * was a warning in the job log. `unclosed` and `unreached` are that other half, said
 * rather than dropped.
 */
export function closedTheTreeNotice(args: {
  closed: readonly number[];
  unclosed: readonly number[];
  stopped: readonly number[];
  unreached: readonly number[];
}): string {
  const list = (nodes: readonly number[]) => nodes.map((n) => `#${n}`).join(", ");
  const lines: string[] = [];
  if (args.closed.length > 0) {
    lines.push("", `The work under it is closed too: ${list(args.closed)}.`);
  }
  if (args.unclosed.length > 0) {
    lines.push(
      "",
      `Atomaton could not close ${list(args.unclosed)}, which is still open. Closing it by hand does what this ` +
        "could not.",
    );
  }
  if (args.stopped.length > 0) {
    lines.push("", `Runs were going on ${list(args.stopped)}, and each has been asked to stop.`);
  }
  if (args.unreached.length > 0) {
    lines.push(
      "",
      `The stop could not reach ${list(args.unreached)}: nothing there was asked to stop, so whatever is running ` +
        "there is still going.",
    );
  }
  return lines.join("\n");
}

/**
 * Which ending the target's own read found, in the words that read supports (#1054).
 *
 * The notice used to say "#N is closed" of anything that was not open, which is one word
 * for three different endings: an issue closed finished or abandoned, a pull request
 * closed without merging, and a pull request that MERGED. The last one is the mistake that
 * matters — the read says `merged_at` and the reply said only "closed", beside advice that
 * then called it merged. Every sentence here is about what was read.
 */
function closedEnding(state: Extract<TargetState, { known: true }>, number: number): string {
  if (isMerged(state)) return `#${number} was merged`;
  if (state.kind === "pr") return `#${number} was closed without being merged`;
  return `#${number} is closed`;
}

/**
 * The reply to a slash command on a closed issue or pull request.
 *
 * The comment itself is left alone, unlike the in-progress guard, which deletes. That
 * guard deletes because the comment it caught would otherwise race a running agent and
 * end up in its context. Nothing is running here and nothing is racing, so removing
 * somebody's words would cost something and buy nothing.
 *
 * Only what the caller's read found is said, and nothing is promised about a later act
 * (#1054): an unreadable state is named as unreadable rather than folded into "closed",
 * and the advice that follows names the step rather than the run it would start.
 */
export function commandOnClosedNotice(
  commenter: string,
  command: string,
  state: TargetState,
  number: number,
): string {
  const what = !state.known
    ? `Atomaton: \`${command}\` was not run, because the state of #${number} could not be read (${state.why}), and a command is not started on a target that might be closed.`
    : `Atomaton: \`${command}\` was not run, because ${closedEnding(state, number)}.`;
  return [
    `${mentionList(commenter ? [commenter] : [])}${what}`,
    "",
    !state.known
      ? "Nothing was started, and this cannot say whether it is open. Comment again if it is."
      : recoveryAdvice(state, number, command),
  ].join("\n");
}

/** Everything the escalation below needs, gathered by the caller that was dispatching. */
export interface RefusedDispatch {
  agent: string;
  number: number;
  /** Why the dispatch was happening, in the words the dispatching caller used. */
  context: string;
  state: TargetState;
  /** Who asked for this run, resolved by the chain that carries the login onward. */
  notify: string;
}

/**
 * The escalation posted when the machinery declines to dispatch onto a closed target.
 *
 * Written for whoever gets the mention rather than for a log, because the person
 * reading it did not ask for a dispatch and does not care that one was refused. What
 * they need is the thing that is now not going to happen, and what to do about it —
 * "the dispatch was rejected" is the machine's account of the same event and tells
 * them neither.
 *
 * Nothing retries after this. That is stated outright: a notice that leaves it open
 * whether something else will pick the work up is one people wait on.
 */
export function dispatchRefusedNotice(refused: RefusedDispatch): string {
  const { agent, number, context, state, notify } = refused;
  const why = !state.known
    ? `the state of #${number} could not be read (${state.why})`
    : `#${number} is closed`;
  return [
    `${mentionList(notify ? [notify] : [])}Atomaton: \`${agent}\` was not started on #${number}, because ${why}.`,
    "",
    `What was about to happen: ${context}.`,
    "",
    "Nothing will retry this.",
    "",
    !state.known
      ? `Start it by hand once #${number} can be read: comment \`/${agent}\` on it.`
      : recoveryAdvice(state, number, `/${agent}`),
  ].join("\n");
}

/**
 * The notice for a dispatch whose request could not be identified (#1230).
 *
 * A verdict named the agent to start and the thread did not carry the request that
 * named it — the read failed, the pull request's body was rewritten while CI ran, or the
 * turn's hold could not be read. Nobody was started, and until this existed nobody was
 * told either: the refusal was one line in a workflow log, and the pull request went
 * green with the reviewer its body asked for never having run.
 *
 * `why` is the caller's sentence, quoting what the read could not establish. The advice
 * is the one that always works — a comment naming the agent — because the machinery's
 * own dispatch was refused and nothing retries it.
 */
export function dispatchUnidentifiedNotice(unidentified: {
  agent: string;
  number: number;
  context: string;
  notify: string;
  /** What could not be established, as the dispatch's own read reported it. */
  why: string;
}): string {
  const { agent, number, context, notify, why } = unidentified;
  return [
    `${mentionList(notify ? [notify] : [])}Atomaton: \`${agent}\` was not started on #${number}, because the request it was dispatched for could not be identified.`,
    "",
    `What was about to happen: ${context}.`,
    "",
    why + ".",
    "",
    `Nothing will retry this. Comment \`/${agent}\` on #${number} to start it.`,
  ].join("\n");
}

/**
 * Whether a dispatch GitHub refused is worth sending again, from what `gh` printed.
 *
 * Measured: PR #914's reviewer dispatch after a green validation was refused, the notice
 * said only "Nothing will retry this", and the person could not tell from it whether a
 * second attempt would have worked. This is the machine's half of that answer — the
 * notice's is the quoted text below.
 *
 * `transient` is the refusals a second call can clear, `permanent` the ones no number of
 * attempts will. Nothing else is passed here, and the default is `permanent`: a refusal
 * nobody recognised is not re-sent, because a retry that cannot help spends a runner's
 * minutes and delays the one thing the person needs — being told.
 *
 * Not `adapters/github/gh.ts`'s `looksTransient`, which answers the same question for
 * READS and stops at "is it worth trying again". Here the opposite answer is a verdict of
 * its own, and there is wording that only reaches this path.
 */
export type DispatchRejection = "transient" | "permanent";

/**
 * The refusals a second `gh workflow run` can clear.
 *
 * Each entry is a documented answer rather than a guess:
 *
 *   - `HTTP 429` is GitHub's rate limit, which is a request to wait.
 *   - `HTTP 5xx` is the far end failing — the absence of an answer, not an answer.
 *   - `rate limit` and `abuse detection` are tested by WORDING and not only by code
 *     because GitHub reports a secondary rate limit as `HTTP 403`, and 403 is otherwise
 *     permanent. A pattern that required a 429 would classify a throttled dispatch as
 *     permanent and never retry it — the exact failure a retry exists for.
 *   - the transport failures are `gh` losing the connection rather than GitHub refusing.
 *
 * Permitted and deliberately absent: `HTTP 401`/`403` (no permission on this token),
 * `HTTP 404` (no such workflow name), `HTTP 422` (an input the workflow does not take),
 * and everything unrecognised. Those are the same on the next call.
 *
 * Character classes rather than shorthand in the codes: this line has lost a backslash to
 * tooling before, and `5dd` compiles exactly as happily as the version that works.
 */
const TRANSIENT_REJECTION =
  /HTTP (?:429|5[0-9][0-9])(?![0-9])|rate limit|abuse detection|timeout|timed out|connection reset|unexpected EOF|TLS handshake|context deadline exceeded/i;

/** `classifyDispatchRejection`'s one question, over the text `gh` printed. */
export function classifyDispatchRejection(error: string): DispatchRejection {
  return TRANSIENT_REJECTION.test(error) ? "transient" : "permanent";
}

/**
 * The refusals that leave it unknown whether a run started (#1052).
 *
 * A `gh` that exits non-zero is two different facts. GitHub ANSWERING with `401`, `403`,
 * `404` or `422` means the call was refused and nothing was started — the same answer the
 * next call would get. GitHub's answer never arriving — a `5xx` from the far end, a
 * timeout, a reset connection, an unexpected EOF, a TLS handshake that never finished, a
 * deadline that expired client-side — means the call may well have been accepted, and the
 * run it started is on its way: its claim lands on the thread seconds later.
 *
 * That distinction is what the notice's first sentence is made of. "was not started" over
 * a run that is picking the turn up is a person writing a second request for work already
 * in hand.
 *
 * Deliberately absent: `429`, which is GitHub answering "not now" and starting nothing.
 * It retries, and a 429 that outlasts the bound is still a refusal.
 */
const LOST_RESPONSE =
  /HTTP 5[0-9][0-9](?![0-9])|timeout|timed out|connection reset|unexpected EOF|TLS handshake|context deadline exceeded/i;

/** Whether a rejected dispatch call's answer was lost, so a run may have started. */
export function dispatchOutcomeUnknown(rejection: string): boolean {
  return LOST_RESPONSE.test(rejection);
}

/**
 * What the thread says about the turn at the moment the failed dispatch writes (#1052).
 *
 * The canonical read's own answer, folded once at the write: `claimed` is a run that has
 * taken the ask already (so nothing here needs starting by hand), `empty` is a thread
 * that shows no claim (which is not the same as "no run", seconds after a lost answer),
 * and `unreadable` is nobody being able to tell.
 */
export type DispatchNoticeStanding =
  | { readonly kind: "claimed"; readonly ask: number; readonly run: number }
  | { readonly kind: "empty" }
  | { readonly kind: "unreadable" };

/**
 * The notice posted when GitHub itself rejects the dispatch call (#194).
 *
 * The third way a hand-off's promise breaks, after a closed target and an
 * unconfirmable marker: the call to start the run failed — a bad token, a renamed
 * workflow, a rate limit. Nothing is running and, without this notice, nothing on the
 * thread would say so: the last word there would stay "a hand-off", read by every
 * later reader as a run working or coming.
 *
 * ## Why it does not always say "was not started" (#1052)
 *
 * A refusal GitHub answered started nothing, and the notice says so. A call whose ANSWER
 * was lost did not: the dispatch may have been accepted, and the run it started claims
 * the turn seconds after this is written. Saying "was not started — start it by hand"
 * there sends a person to write a second request for work already in hand, so the notice
 * says what the thread says instead (`DispatchNoticeStanding`), read at the moment of the
 * write.
 *
 * ## Why it quotes `gh`
 *
 * The notice used to say only that GitHub had rejected the call. #914 is what that cost:
 * a `403` and a rate limit read the same way, so the person who recovered it by hand
 * could not tell whether waiting would have been enough, and the thread carries no other
 * record of the cause — the job's log is not on the issue. So the text `gh` printed is
 * quoted verbatim, and the notice does not paraphrase it: a summary of an error is the
 * summariser's reading, and the reader here is deciding whether a permission or a
 * throttle is what stopped the work.
 *
 * The advice names the command, because the state was checked open moments before the
 * call failed — there is no reopen step to describe, and the one thing a person can do
 * is start the run again by hand once the cause is gone.
 */
export function dispatchFailedNotice(failed: {
  agent: string;
  number: number;
  context: string;
  notify: string;
  /** What `gh workflow run` printed on the last attempt, verbatim. */
  rejection: string;
  /** How many times the call was made: 1 when the refusal was classified permanent. */
  attempts: number;
  /**
  /**
   * The thread as it reads at the moment this notice is written (#1052).
   *
   * Passed for a call whose answer was LOST — that is the only case where the thread can
   * say something the notice may not. A refusal GitHub answered started nothing, so its
   * notice needs no read and passes nothing. Omitted on a lost answer (a caller that could
   * not read the thread at all), the notice says so rather than asserting either way.
   */
  standing?: DispatchNoticeStanding;
  /**
   * What a person can do, when "nothing will retry this" is not true.
   *
   * The default ending is written for a hand-off, whose promise the refusal settles: no
   * later event brings that dispatch back, so a person has to start the run by hand. A
   * caller that undoes its own claim before posting — the aggregation gate deletes the
   * completion's marker, so any later close dispatches again (#1059) — must not say that,
   * because a reader told "nothing will retry" would do the one thing that does not help.
   * It passes the sentence that is true for it; the mention, the quoted cause and the
   * attempt count stay this writer's.
   */
  advice?: string;
}): string {
  const { agent, number, context, notify, rejection, attempts, standing, advice } = failed;
  const said = rejection.trim();
  const unknown = dispatchOutcomeUnknown(rejection);
  return [
    unknown
      ? `${mentionList(notify ? [notify] : [])}Atomaton: \`${agent}\` may have been started on #${number}: GitHub did not answer the dispatch call, so whether a run is on its way could not be told.`
      : `${mentionList(notify ? [notify] : [])}Atomaton: \`${agent}\` was not started on #${number}, because GitHub rejected the dispatch call.`,
    "",
    `What was about to happen: ${context}.`,
    "",
    ...(attempts > 1
      ? [
          unknown
            ? `It was tried ${attempts} times and no answer came back.`
            : `It was tried ${attempts} times without success. A rate limit or a 5xx is the kind of refusal that clears, and this one did not.`,
          "",
        ]
      : []),
    // `gh` exiting non-zero with nothing on either stream is possible, and a heading over
    // an empty quotation claims a verbatim copy of nothing.
    ...(said === ""
      ? ["`gh` exited non-zero without printing a reason, so there is nothing to quote here."]
      : ["What `gh workflow run` answered, verbatim:", "", ...said.split("\n").map((line) => `> ${line}`.trimEnd())]),
    "",
    // A lost answer's last paragraph is the standing's words — the thread at the write
    // is what the advice is made of, and `advice` (#1059) belongs to the answered case,
    // where the refusal settled the hand-over and the caller knows its own ending.
    ...(unknown
      ? standingLines(standing, agent)
      : [
          failed.advice ??
            "Nothing will retry this. Start it by hand: comment `/" + agent + "` on this issue.",
        ]),
  ].join("\n");
}

/**
 * The last paragraph of the failed dispatch's notice: where the turn stands NOW (#1052).
 *
 * The words are the standing's, not this module's guess. A lost answer over a thread that
 * shows no claim gets the one sentence that is true of it — nothing shows a claim YET, and
 * a claim arrives seconds later — and the advice is to read the thread before asking
 * again, because a second request would be a second run.
 */
function standingLines(standing: DispatchNoticeStanding | undefined, agent: string): string[] {
  if (standing === undefined || standing.kind === "unreadable") {
    return [
      "The thread could not be read, so whether a run is coming could not be told either: read it before asking again.",
    ];
  }
  if (standing.kind === "claimed") {
    return [
      `A run has taken the turn since (\`atomaton:took=${standing.ask}\`, run ${standing.run}), so nothing here needs starting by hand.`,
    ];
  }
  return [
    `Nothing on this issue shows a claim yet. A run that was started claims the turn within seconds, so read the thread before commenting \`/${agent}\` — a second request would be a second run.`,
  ];
}

/**
 * The notice posted when a dispatch has no marker to order against.
 *
 * A different failure from a closed target, and it says so: nothing is wrong with the
 * issue, and the person did not do anything wrong. What happened is that the marker the
 * dispatch is recorded by could not be posted, or was posted and never appeared in the
 * thread — so the machinery could not tell whether another run had already been asked
 * for, and a run started without it would be one the thread cannot account for. Starting
 * one anyway risks two runs on one node.
 *
 * The advice is to retry, because the condition is transient by nature: a rate limit
 * clears, the thread catches up, and the next attempt's marker goes out. It names the
 * command so the person does not have to work out how to start the run again.
 */
export function dispatchUnconfirmedNotice(unconfirmed: {
  agent: string;
  number: number;
  context: string;
  notify: string;
}): string {
  const { agent, number, context, notify } = unconfirmed;
  return [
    `${mentionList(notify ? [notify] : [])}Atomaton: \`${agent}\` was not started on #${number}, because the dispatch could not be confirmed.`,
    "",
    `What was about to happen: ${context}.`,
    "",
    "The comment that records a dispatch could not be posted or was not visible in the thread, so the machinery could not tell whether another run had already been asked for. Starting one anyway would leave a run nothing on this issue accounts for.",
    "",
    "This is usually transient. Retry shortly by commenting `/`" + agent + "` on this issue.",
  ].join("\n");
}
