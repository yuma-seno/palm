/**
 * turn.ts — how one agent's attempt on one node ended, and what follows from it.
 *
 * A **turn** is one agent advancing one node: the unit the rest of this domain is
 * written in terms of, and until this module the one it could not name. Its ending
 * existed as six loose signals that three different places each derived their own
 * answer from — one of them in GitHub Actions expression syntax, where nothing
 * could test it.
 *
 * ## What this replaces
 *
 * `domain/work/serialization-guard.ts` held one of those answers, and its header
 * recorded the same defect one level down: before it existed, the rule was
 * "a string-concatenated GitHub Actions `if:` expression inside
 * atomaton-runner.wac.ts (`REMOVE_LABEL_GUARD`) -- untestable, unnamed, and only
 * readable by parsing bash-adjacent expression syntax."
 *
 * That was fixed for the guard and not for its neighbour. `DISPATCH_NEXT_GUARD`
 * stood thirty lines below the step that asked the domain, deciding *does the chain
 * continue* from four of the same six signals, as an expression — and
 * `docs/work/how-it-works/what-keeps-two-runs-off-one-issue.md` forbids exactly
 * that, in a paragraph the expression sat beside.
 *
 * So the signals are read once, into a name, and every question is asked of the
 * name.
 *
 * ## Why these eight endings
 *
 * Each is a different sentence a person says about a run that has stopped, and that
 * is the test applied: not "which flags were set" but "what would you tell somebody
 * who asked what happened".
 *
 * `control-commands.ts` argued the hard part already — a stop is not a state of its
 * own, because "a stopped run has ended and handed back to a person, which is the
 * same terminal state as an agent that finished its turn, ran out of time, or hit
 * the chain's limit". Same terminal state, different sentences; they are told apart
 * here and treated alike by the guard, which is what that argument asks for.
 */

import type { Addressee } from "./addressee.ts";

/** Who a turn named to run next. Always on the same node: a directive hands the node over, it does not move the work. */
export interface NextTurn {
  /**
   * The destination, already resolved against the roster.
   *
   * It was a bare `string`, which is how a name nobody can start reached the
   * dispatch step: `next` was built from whatever the closing line said, and the
   * reader that started the run was the first place the name was checked. The value
   * is now an `Addressee` — `domain/work/addressee.ts` — so a turn cannot name a
   * destination that does not exist.
   */
  readonly agent: Addressee;
}

/**
 * How a turn ended.
 *
 * `spent` and `chain-over` are two different ceilings and are named apart because a
 * person goes and looks at different things: the first is this run reaching the
 * limit set on it, the second is a chain of runs going on too long without getting
 * anywhere. They were one `if:` condition away from being reported as each other.
 *
 * `no-report` and `finished` are the same split one level further in. `finished` used
 * to be the bottom of this list in the sense of "none of the above", and was then read
 * as "completed" by everything downstream. It is not the same sentence: "it is done"
 * and "it ended and never said a word" are what a person would tell you about two very
 * different runs.
 */
export type Ending =
  /** The run itself did not complete. Nothing below it is known. */
  | "failed"
  /**
   * The repetition circuit breaker fired: the model got stuck repeating itself and
   * the completion was cut off.
   *
   * Named apart from `failed` because it is the one failure a person can act on. A
   * provider that hung up is nothing to look at; a run that looped is a run whose
   * turn can be asked again, and the person deciding whether to retry wants to know
   * which of the two they have.
   */
  | "looped"
  /** A person asked it to stop, and it did. */
  | "stopped"
  /** It reached the limit set on this run. */
  | "spent"
  /** The chain of runs reached ITS limit, so a named hand-off is refused rather than taken. */
  | "chain-over"
  /**
   * Work continues ON THIS NODE: it named the next agent, and that agent runs here.
   *
   * Deliberately not "a run started somewhere". A tool call that dispatches onto
   * ANOTHER node — a merged pull request re-invoking the issue it delivers — starts a
   * run that answers nothing on this node, and writing that as a hand-off leaves the
   * node permanently promising a successor nobody will send (#449). What that run did
   * is `TurnEnding.continues`.
   */
  | "handed-off"
  /**
   * Work is still open UNDER this node — a sub-issue, or a pull request — so the
   * node is held rather than handed back.
   *
   * Read off the thread's own links (`openUnderOf`), not off what the run did
   * (#1118). It used to mean "the run ended inside a child-starting call", derived
   * from the ops log's `dispatch-elsewhere`; that is a fact about the run's path
   * rather than about the node, and a run that starts something under its node and
   * then names its successor satisfies both. The log then said parked while the
   * thread said hand-off, and the dispatch the run asked for was dropped (#1105).
   * What makes a node wait is work still open under it — the same fact
   * `stale-lock.ts`'s `lockVerdict` reads for a thread that says it is waiting.
   *
   * Named apart from `handed-off` because the two hold the node differently: a
   * hand-off moves this node to the next agent, while a park leaves it held by
   * this run's own machinery until the children finish — the label stays on
   * (`shouldReleaseGuard`), and the aggregation re-invocation is the collection
   * of the parked turn, not a new one. See `domain/work/thread.ts`'s `waiting`.
   */
  | "parked"
  /**
   * The merge this turn was asked to make is held by required checks that have not
   * landed — or by an answer nobody could read — and the turn ended without delivering
   * a verdict.
   *
   * `parked`'s sibling (#937). A park waits on work UNDER the node; this waits on a
   * check run on the node's own head, which the machinery is holding the ticket to
   * collect: one Validate PR dispatch was armed when the turn ended, and the verdict
   * that comes back calls the same agent again.
   *
   * The two conditions are both required, and both are read rather than guessed. The
   * run's own `check_merge_readiness` answer named `checks-missing`/`checks-pending`
   * and nothing else (a check that will land, rather than a merge that is refused), or
   * the read itself failed and named nothing at all (`readinessUnread`, #947) — the same
   * "nobody knows yet" from the other side, and one an empty blocker list would have
   * written as "the merge is ready". And the run delivered no judgement of its own — no
   * directive (`next` below is what a hand-off is), no merge. A reviewer that returned
   * findings, merged, or handed the work on has answered; nothing here is waiting for a
   * check.
   *
   * The guard is held, exactly as for `parked` and `handed-off`: the node is still
   * somebody's, and `atomaton/waiting-for-person` would say the opposite.
   */
  | "awaiting-checks"
  /**
   * It ran to an ordinary end and left no report: a last turn of tool calls and no
   * words.
   *
   * Named so it cannot be read as a success, because it was being read as one.
   * Measured over 396 stored sessions: 39 ended without a line of closing text, and
   * three of those the core itself called `completed` — 313, 173 and 110 tool calls,
   * nothing said, recorded as work done. Nothing was wrong with the record; the
   * vocabulary had no word for it, so it fell into `finished` with the runs that
   * really had finished.
   */
  | "no-report"
  /** It is done, it said so, and nothing follows. */
  | "finished";

export interface TurnEnding {
  readonly ended: Ending;
  /**
   * Who it named, when it named anybody.
   *
   * Present on `handed-off`, where it is dispatched, and on `chain-over`, where it
   * is not — the name is what the notice tells a person was about to happen. Absent
   * on a hand-off that a tool call already started, which needs no dispatch because
   * the run is already going.
   */
  readonly next?: NextTurn;
  /**
   * A run this turn started has not been taken up yet, so "nothing runs next" is
   * not true even though this node has handed back.
   *
   * Its own signal rather than an ending (#449). The two facts are different
   * questions and one word for both wrote a lie onto the thread: a merged pull
   * request re-invokes the issue it delivers, and calling that a hand-off said
   * "the next agent runs HERE", which nothing was ever going to do — so every
   * reader of `atomaton:ended=handoff` treated the merged pull request as a node
   * with work in flight, forever.
   *
   * So `ended` says what became of THIS node (it handed back — `finished`, or a
   * person was fetched), and this says what happened elsewhere. Read by exactly the
   * two consumers that need it: `shouldReleaseGuard` (the dispatch's own label
   * behaviour is unchanged) and `completion-mention.ts` (a started run still
   * silences the "no agent will run next" sentence).
   *
   * Also set when the dispatch could not be READ (`TurnSignals.chainContinuesUnread`):
   * an unanswered question is not "nothing is coming", and the two readers above are
   * the ones that act, so both take the hold.
   */
  readonly continues?: true;
  /**
   * Work is open UNDER this node, whatever `ended` says (#1118).
   *
   * Usually the word says it too: work open under the node is what `parked` means.
   * This is for the endings decided ABOVE a park — a failure, a ceiling, the chain's
   * own limit — where the word is about what stopped the run or refused its hand-off
   * and says nothing about the subtree. The label still has to follow the work: a run
   * that hit the chain limit with a child running has not handed the node back, and
   * stamping `atomaton/waiting-for-person` says it has.
   *
   * Beside the word rather than a word of its own, for the reason `continues` is: the
   * two are different questions and one word for both is how a thread ends up
   * promising something nobody sends. Read by `shouldReleaseGuard` and by the step that
   * posts the chain limit's notice.
   */
  readonly openUnder?: true;
}

/** The raw signals a finished run leaves behind, as the workflow reads them. */
export interface TurnSignals {
  /** Did the agent step complete, as opposed to crashing or being skipped? */
  succeeded: boolean;
  /**
   * How the CORE says the run ended: `completed`, `iterations`, `runtime`,
   * `stopped`, `loop`, `context_limit`, or `failed`.
   *
   * Its word, not a translation of it. `atoma` classifies its own ending and
   * records it in the session; `read-run-ending.ts` reads that back. This was two
   * booleans, `limitReached` and `stopRequested`, inferred outside the run from an
   * exit code and whether a file existed — a guess that collapsed two different
   * ceilings into one and raced the watcher writing the file.
   *
   * An unrecognised word lands on `finished`, which is the same place `completed`
   * lands. A core that grows another ending should be read as having finished
   * rather than as having failed, until somebody here decides what it means.
   */
  endedBecause: string;
  /** The cross-run chain reached its own limit. */
  loopLimitReached: boolean;
  /**
   * A run this turn started is still on its way, as the thread says.
   *
   * Read by `read-chain-continues.ts` from asks nobody has taken up
   * (`stale-lock.ts`'s `StandingAsk`): the node's own newest request, and — for a
   * pull request this run merged — the issue it delivers to, whose marker
   * `dispatchPostMergeAgent` writes. It used to be the ops log's `"op":"dispatch"`
   * grepped out of the run's own artifacts, which was a fact about the run's path
   * rather than about the two threads that decide whether a run is coming (#1105).
   */
  chainContinues: boolean;
  /**
   * The dispatch check could not be made: the thread, or the run listing behind it,
   * could not be read.
   *
   * Its own signal for the reason `readinessUnread` is one — "a run is coming" and
   * "nobody could tell" must not arrive as the same `false` — and it holds: the
   * label stays and the person is told nothing about nothing running. The hold is
   * the label's only, and it lasts until the node is read again; the same grace that
   * decides a stranded ask (`ASK_RUN_GRACE_MINUTES`) decides that read, so a
   * dispatch that really died is released rather than held forever.
   */
  chainContinuesUnread?: boolean;
  /**
   * How many things are open UNDER this node: its sub-issues and its pull requests,
   * as `openUnderOf` counts them off the thread's own links.
   *
   * The park's whole signal (#1118). It is read rather than inferred, and read from
   * the same source the guard already asks about a `waiting` thread
   * (`stale-lock.ts`'s `lockVerdict`), so the two cannot describe one node
   * differently.
   *
   * Optional, and absent means "nothing known open" — which is the answer for every
   * caller that predates the park concept, and the same answer those runs deserve.
   * A read that FAILED is not this: it is `openUnderUnread` beside it.
   */
  openUnder?: number;
  /**
   * The links could not be read, so nobody knows whether work is open under this node.
   *
   * Its own signal for the reason `readinessUnread` is one: an empty count and a
   * count of zero would otherwise be the same number, and they are opposite answers.
   * The turn is parked on it — the node is held rather than released under work that
   * may be running, which is `lockVerdict`'s `undetermined` said the other way round
   * — and a park nothing collects is released by `PARK_COLLECTION_MINUTES`.
   */
  openUnderUnread?: boolean;
  /**
   * The blockers the turn's own merge-readiness answer reported, when it asked.
   *
   * Read from the ops log, where `check_merge_readiness` records its answer
   * (`entrypoints/tools/mcp/lib/github/pr-read.ts`): the kinds, and nothing a prose
   * scan would have to interpret. Absent when the run never asked, or asked and was
   * told the merge was ready — the same answer for both, because neither leaves a
   * check to wait for.
   */
  readinessBlockers?: readonly string[];
  /**
   * Whether the turn's own merge-readiness read failed rather than answering (#947).
   *
   * The other half of an answer that could not be given, and deliberately separate from
   * `readinessBlockers`: an empty blocker list is the answer "the merge is ready", while
   * a read that refused knows nothing at all. Read from the ops log's `read: "failed"`
   * entry, which `check_merge_readiness` writes before it raises.
   */
  readinessUnread?: boolean;
  /**
   * Whether the turn carried out a merge (`"op":"merge_pr"` in the ops log).
   *
   * Beside the blockers rather than derived from them: a reviewer that asked, was
   * told a check had not landed, and merged once it had, did deliver its judgement —
   * and its last readiness answer belongs to the state before it did.
   */
  merged?: boolean;
  /**
   * The agent the closing line named to go next, resolved against the roster — or
   * absent when it named nobody, which is the ordinary case.
   *
   * Resolved where the text became a value, not here: this module is pure, and a
   * name that had to be looked up (or silently dropped) after the fact is what
   * `domain/work/addressee.ts` exists to end.
   */
  directive?: Addressee;
  /**
   * Did the run leave a report — did the last thing it said have words in it?
   *
   * An observation, not a claim the agent makes about itself. The session records
   * every message; the last assistant message either carries text or carries only
   * tool calls, and nothing has to be asked or trusted to tell which.
   *
   * The last one rather than any one, because this repository has already measured
   * what an earlier message is worth: these agents write prose exactly once, in their
   * final turn (450 assistant turns with 1 carrying text; 204 with 1; 200 with 0).
   * A sentence from the middle of the work is not a report, and
   * `post-result-comment.ts` labels one as such when it shows it.
   *
   * Read by `read-run-ending.ts`, from the same session it reads `endedBecause` out
   * of, so the two facts about one run come from one file at one moment.
   */
  reported: boolean;
}

/**
 * Read the signals into the one name.
 *
 * The order is the precedence, and it reads downward from "we know least" to "we
 * know most": a run that did not complete tells us nothing about what it intended,
 * so nothing below it is consulted.
 *
 * `stopped` and `spent` are one field now and cannot both hold. They were two
 * booleans guessed from outside, where they could.
 *
 * `spent` covers the core's ceilings -- `iterations`, `runtime` and
 * `context_limit` -- because the decisions below turn on the same answer for any of
 * them: the turn ended without anybody choosing to end it, and nothing it planned
 * will run. Which ceiling is a sentence rather than a decision, so it stays on the
 * word and is read by whatever writes that sentence -- see the result comment.
 * `context_limit` is a ceiling on the model's input rather than on the run's own
 * time or churn, and it is the one a person can often clear by re-scoping or by
 * raising the window.
 *
 * `no-report` sits BELOW `handed-off` on purpose, and that placement is most of what
 * makes it usable. A run that ends by calling `create_pr`, `launch_sub_agent` or
 * `request_close_issue` gets no further turn — atoma's loop stops the moment the tool
 * returns — so "the last thing it said" is that tool call. Asked before the hand-off,
 * this would label every one of those as having reported nothing. Asked after, it is
 * left with exactly the runs where nothing continues AND nothing was said.
 */
export function endingOf(signals: TurnSignals): TurnEnding {
  const next = signals.directive === undefined ? undefined : { agent: signals.directive };
  // Asked once, because two things follow from it and they must not disagree: the park
  // is this fact, and the endings decided above a park carry it so the label can still
  // follow the work (#1118).
  const held = workOpenUnder(signals) ? ({ openUnder: true } as const) : {};
  // A run on its way, or nobody able to say whether one is. Both hold, for the same
  // reason `openUnderUnread` parks: an unanswered question is not the answer "nothing is
  // coming", and the cost of the two errors is not the same — holding a node nobody is
  // coming to costs a label, releasing the one a dispatch is about to take removes what
  // the run would have been handed.
  const stillComing = signals.chainContinues || signals.chainContinuesUnread === true;

  if (!signals.succeeded || signals.endedBecause === "failed") return { ended: "failed", ...held };
  if (signals.endedBecause === "loop") return { ended: "looped", ...held };
  if (signals.endedBecause === "stopped") return { ended: "stopped", ...held };
  if (
    signals.endedBecause === "iterations" ||
    signals.endedBecause === "runtime" ||
    signals.endedBecause === "context_limit"
  )
    return { ended: "spent", ...held };
  // The chain's own ceiling is decided before the hand-off because it is about the
  // hand-off: the limit is what refuses the name below, and a turn reported as
  // `handed-off` would dispatch past it.
  if (signals.loopLimitReached)
    return { ended: "chain-over", ...(next ? { next } : {}), ...held };
  // A directive is a hand-off: the agent it names runs on THIS node, so the node is
  // still somebody's and the thread must say so.
  //
  // It outranks a park (#1118). A park's premise is that the children are already
  // running and nothing on this node is going to speak for it; a directive is the
  // run's last word on this node, written after those children were started, and it
  // says somebody is coming here next. The successor collects what the children
  // report, so the node is that successor's and not the machinery's — which is what
  // makes the dispatch below it the right thing to send rather than a second run
  // stacked on a held node.
  if (next) return { ended: "handed-off", next, ...(stillComing ? { continues: true as const } : {}) };
  // A park is read from the thread, not from this run's path (#1118): work is open
  // under this node. It beats every ordinary ending below, because that work is
  // running under the node and the aggregation re-invocation is what collects the
  // turn. An unreadable read is parked too, deliberately: releasing a node whose
  // subtree may be working is the one error nothing recovers from, while a park
  // nothing collects is released by `PARK_COLLECTION_MINUTES` (`stale-lock.ts`).
  if (workOpenUnder(signals)) return { ended: "parked" };
  // A dispatch somewhere else is not a hand-off either (#449). The two were one
  // branch: a merged pull request re-invokes the issue it delivers, a run there is on
  // its way, and filing it as `handed-off` wrote "the next agent runs here" onto a
  // thread where nothing ever would. `finished` is what happened to THIS node — it
  // handed back — and `continues` carries the other fact to the two readers of it.
  const continues = stillComing ? ({ continues: true } as const) : {};
  // Below the hand-off, deliberately: a directive IS a judgement delivered, so a turn
  // that named somebody has answered and is not waiting on a check. Below the chain
  // limit too — that refusal is a sentence a person reads, and the check it might also
  // have been waiting for is no longer what holds the node.
  //
  // `readinessUnread` is the same sentence from the other side (#947): the readiness read
  // refused, so there is no blocker kind to compare, and an empty list there would read
  // as "the merge is ready" — the opposite of what happened. The ball goes to the
  // validation the machinery arms, which reads it again.
  if (!signals.merged && (signals.readinessUnread === true || waitingOnChecks(signals.readinessBlockers)))
    return { ended: "awaiting-checks", ...continues };
  if (!signals.reported) return { ended: "no-report", ...continues };
  return { ended: "finished", ...continues };
}

/**
 * The blocker kinds that mean "not yet" rather than "no".
 *
 * `checks-missing` is a required check that has not run on the head; `checks-pending`
 * is one that is running, or that a run in flight has not registered yet;
 * `checks-stale` is one whose mirror holds an older verdict than CI's own run of the
 * same name. All three are answered by another validation of the same head — the
 * stale one is exactly what a re-validation rewrites (`merge-readiness.ts`'s
 * `needsValidationDispatch`, which stacks the blocker independently of the others).
 * Every other kind is a decision — a red check, a conflict, a branch policy, a
 * person's merge — that waiting cannot change.
 */
export const CHECKS_NOT_YET_LANDED: readonly string[] = ["checks-missing", "checks-pending", "checks-stale"];

/**
 * Whether a merge-readiness answer is waiting for checks rather than refusing a merge.
 *
 * Empty is not waiting: an answer with no blockers says the merge is ready, which is
 * the opposite of this. Only a list made ENTIRELY of landing kinds counts —
 * one `checks-failing` beside them and the turn has a real defect to report, which is
 * a judgement rather than a wait.
 */
export function waitingOnChecks(blockers: readonly string[] | undefined): boolean {  if (blockers === undefined || blockers.length === 0) return false;
  return blockers.every((kind) => CHECKS_NOT_YET_LANDED.includes(kind));
}

/**
 * Whether the at-most-one-turn-per-node guard should be released.
 *
 * Three endings hold it. `handed-off` is work actively going on THIS node, possibly
 * after the run that held it stopped. `parked` is work going on UNDER this node —
 * something is still open under it, and the aggregation re-invocation is what
 * continues the turn (#208). `awaiting-checks` is the machinery holding the node
 * for a check it armed a validation for — or for a readiness answer nobody could read,
 * which the same validation reads again (#947): the turn is not over, and a person is
 * not the one who will take it next. Every other ending has handed back — to a person,
 * or to nobody — and a node nothing is working on must not stay locked.
 *
 * `continues` holds it too, and that arm is deliberately the same answer as before
 * #449 rather than a new opinion: a run this one started is a run somebody has to
 * account for, and the label's own moving is not what that issue was about. What
 * changed is only what the THREAD says — the ending is `finished`, so a merged pull
 * request stops promising a successor — while the label behaviour the aggregation
 * and the release rule already depend on is untouched.
 *
 * The mechanism that enacts this is the `atomaton/in-progress` label, in
 * `entrypoints/machinery/manage-turn-labels.ts`. It is deliberately not named
 * here: the rule is about turns and the label is one way to persist it.
 */
export function shouldReleaseGuard(ending: TurnEnding): boolean {
  // Work open under the node comes first, whatever the word says (#1118). It is the
  // whole answer for a park, and for the endings decided above one — the chain's limit,
  // a failure, a spent ceiling — the word is about what stopped the run and the label
  // is about what is still going on under it. A person is told about those endings by
  // the mention, which this does not silence; what it withholds is the claim that the
  // node is free.
  if (ending.openUnder === true) return false;
  if (ending.continues === true) return false;
  return ending.ended !== "handed-off" && ending.ended !== "parked" && ending.ended !== "awaiting-checks";
}

/**
 * Whether work is open UNDER this node, as the thread's links answered it.
 *
 * One derivation, because three readers need the same answer: the park (`endingOf`),
 * the label (`shouldReleaseGuard`, through the ending's `openUnder`), and the chain
 * limit's notice, which must not tell a person to start what a running child will
 * collect (`entrypoints/machinery/decide-turn-ending.ts`). An unreadable read is held
 * too — see `TurnSignals.openUnderUnread` for why that direction and not the other.
 */
export function workOpenUnder(signals: Pick<TurnSignals, "openUnder" | "openUnderUnread">): boolean {
  return signals.openUnderUnread === true || (signals.openUnder ?? 0) > 0;
}

/**
 * Whether the machinery still has to arm the wait for this turn.
 *
 * The ending does not dispatch the recovery itself: the runner's release step
 * dispatches one Validate PR for it, and the wait lives in that run. One arm per
 * ending, which is this predicate's whole content — a step runs once per run, so
 * "armed once" is a property of the shape rather than of a flag.
 *
 * The ending covers both shapes of "not known yet": a check that has not landed, and a
 * readiness read that failed (#947). Both are settled by one validation of the same
 * head — a check that lands, and a re-read of the answer nobody could read.
 *
 * It is deliberately NOT suppressed by an earlier dispatch. `check_merge_readiness`
 * starts a validation itself for a required check that has never run
 * (`needsCiDispatch`), and that dispatch carries no ask of its own — so the verdict's
 * dispatch answers whatever the pull request's thread asks for (#1230), which on a
 * reviewed pull request is the reviewer again: a fresh judgement of a head no verdict
 * has been written for. Two runs in `atomaton-validate-<number>` cancel each other on
 * that group, so arming over the earlier one costs a cancelled start and is the only
 * way the wait ends with a dispatch that can actually deliver (#937 review).
 */
export function armsChecksWait(ending: TurnEnding): boolean {
  return ending.ended === "awaiting-checks";
}

/** Who to start now, when this turn handed off to somebody and the chain may continue. */
export function nextToDispatch(ending: TurnEnding): NextTurn | undefined {
  return ending.ended === "handed-off" ? ending.next : undefined;
}

/**
 * Who this turn named, when the chain's own limit is what stops them running.
 *
 * Separate from `nextToDispatch` because the two are what a person reads the
 * difference between: one is a hand-off that happened, the other is a hand-off that
 * was refused and is now somebody's to take by hand.
 */
export function refusedByChainLimit(ending: TurnEnding): NextTurn | undefined {
  return ending.ended === "chain-over" ? ending.next : undefined;
}
