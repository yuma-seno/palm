/**
 * completion-mention.ts — decides whether a finished run should pull a person in.
 *
 * The mention on a result comment means one thing: nothing else is going to
 * happen unless you do something. It is the only signal a person gets that work
 * has stopped, so it has to fire whenever work really has stopped — and stay
 * quiet whenever it has not, or it trains people to ignore it.
 *
 * Pure: the caller reads the run's outcome and the issue's state, this decides.
 */
import type { TurnEnding } from "./turn.ts";

export interface CompletionSignals {
  /**
   * How this turn ended, and who it named.
   *
   * It was the raw directive plus `stopRequested` and `limitReached`, and this
   * function re-derived "will the hand-off actually run" from the three — the
   * fourth place in the system deriving a turn's ending for itself. It is read
   * from `domain/work/turn.ts` now, which is where the derivation lives.
   */
  ending: TurnEnding;
  /**
   * A tool call during this run already dispatched a follow-up run.
   *
   * Beside the ending rather than inside it, because it is a fact about what
   * already happened rather than about how this turn finished. A `create_pr` that
   * started the reviewer started it; a stop arriving afterwards does not unstart it.
   */
  chainContinues: boolean;
  /** The login to mention, empty when nobody is configured. */
  notify?: string;
  /**
   * The closing message called a person — one `@login` of somebody who can act.
   *
   * A call is the run naming who goes next, and one participant can be that: the
   * message's own text already notifies them. The machinery's sentence asks a person
   * to look at work nothing is waiting on, which is not what a hand-off to somebody
   * else says; adding it would ask a second person to take a turn that is not theirs.
   *
   * Exclusive with `ending.next` by rule — a message that names both is refused and
   * written again — so in practice the two are never both set. They are checked
   * together because they answer the same question.
   *
   * Only an ordinary finish counts. A run that was stopped or spent ended in the
   * middle of a sentence, so a name in what it had written so far is a name, not a
   * hand-off — and the machinery's sentence is the only thing that says it stopped.
   */
  agentCalledHuman: boolean;
  /** This issue was created by an agent as part of a larger one's plan. */
  isSubIssue: boolean;
  /** The issue is closed as of this comment. */
  issueClosed: boolean;
}

/**
 * Whether to append the "no agent will run next" mention.
 *
 * Three ways work continues without a person from what the run itself did, and each
 * silences the mention:
 *
 * - The agent handed off, naming the next agent in its directive.
 * - A tool call already dispatched the next run — `create_pr` starting the
 *   reviewer, `launch_sub_agent` starting the children.
 * - A closed sub-issue. Closing one is what wakes its parent: the aggregation
 *   gate re-invokes the parent's atomaton once the last sibling lands, and
 *   until then the parent is what is waiting, not a person. The dispatch happens
 *   in a later workflow run, so `chainContinues` — which only sees this run —
 *   cannot know about it.
 *
 * A sub-issue that is still OPEN is deliberately not in that list. Nothing wakes
 * a parent for a sub-issue that has not finished, so a run that ends there has
 * genuinely stopped, and that is exactly the case a person needs to hear about.
 *
 * A fourth is read from the ending itself: a turn that ended `awaiting-checks` left
 * a validation armed for the checks its merge was waiting on, and that verdict starts
 * this agent again (#937).
 *
 * A park (`ended === "parked"`) is the same fact from the other side and silences for
 * the same reason (#208): the children the run dispatched are running, and the last of
 * them re-invokes this node's aggregation. Saying "task completed. No agent runs
 * next" beside an ending tag that says `waiting` is the machinery
 * contradicting its own tag in the same comment — and it was doing exactly that as soon
 * as the park's signal reached the writer that puts the tag on. The sentence a person
 * needs about a park is on the child's thread, where the work went.
 *
 * The hand-off is the one of the three that can be contradicted, and the ending is
 * what already knows: a turn that was stopped, spent, or that failed outright
 * carries no `next` at all, so the plan it wrote silences nothing. The other two
 * are not contradictable — a tool that already dispatched has already dispatched,
 * and a closed sub-issue still wakes its parent, whether or not the run that closed
 * it was stopped afterwards.
 *
 * `chain-over` carries a `next` and silences, which looks like an exception and is
 * not: the chain's own limit posts a comment naming that agent and mentioning the
 * same person. Silencing here is what keeps one event to one notification.
 *
 * ## The one ending that outranks the silencers
 *
 * `no-report` — a run that ended of its own accord having said nothing — is told
 * about whatever else is true, and the silencers it can actually meet are the
 * closed sub-issue and the human call. (It cannot carry a `next: naming an agent
 * is a hand-off before it ever gets here — and a `chainContinues` run is silenced
 * ahead of this override, because the run it started is who collects what the
 * parent would otherwise be called about.)
 *
 * Overriding that one is the point rather than an oversight. The sub-issue rule says
 * the parent is what is waiting, not a person — and that holds because the parent's
 * atomaton is woken to aggregate what its children found. A child that wrote
 * nothing hands it nothing to aggregate, and the one thing the parent cannot do is
 * go and find out what happened: the work is in a saved session, where no agent
 * looks. So the premise of the silence fails exactly here, and the notification is
 * the only thing left that reaches somebody who can read the session.
 *
 * Measured: three of 396 sessions ended this way with the core recording
 * `completed`, after 313, 173 and 110 tool calls. Each was, until now, a success
 * nobody was told about.
 */
export function shouldMentionOnCompletion(signals: CompletionSignals): boolean {
  if (!signals.notify) return false;
  // Before the `no-report` override, because that override is about a silence nobody
  // will come and collect — and a run this one started is exactly who comes. This used
  // to be reached later only by accident: a chain-continuing run ended `handed-off`,
  // so it never fell as far as `no-report` (#449). `handed-off` no longer stands for
  // "a run started somewhere", so the ordering is now explicit.
  if (signals.chainContinues || signals.ending.continues === true) return false;
  if (signals.ending.ended === "no-report") return true;
  if (signals.ending.next) return false;
  // A turn waiting for the checks its merge needed (#937) is the fourth way work
  // continues without a person: the machinery armed a validation for this head when
  // the turn ended, and the verdict it brings back starts this agent again. The
  // sentence this silences — "no agent will be automatically executed next" — is the
  // false claim the ending exists to stop making.
  if (signals.ending.ended === "awaiting-checks") return false;
  // A park is work continuing under this node: its child is running and the aggregation
  // it triggers is what speaks for the parent, not the person this mention would fetch.
  if (signals.ending.ended === "parked") return false;
  if (signals.agentCalledHuman && signals.ending.ended === "finished") return false;
  if (signals.isSubIssue && signals.issueClosed) return false;
  return true;
}
