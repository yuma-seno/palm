import { describe, expect, test } from "bun:test";
import { addresseeName } from "./addressee.ts";
import { addressed } from "./testing/addressee.ts";
import {
  armsChecksWait,
  endingOf,
  nextToDispatch,
  refusedByChainLimit,
  shouldReleaseGuard,
  waitingOnChecks,
  type TurnSignals,
} from "./turn.ts";

function signals(overrides: Partial<TurnSignals> = {}): TurnSignals {
  return {
    succeeded: true,
    endedBecause: "completed",
    loopLimitReached: false,
    chainContinues: false,
    directive: undefined,
    reported: true,
    ...overrides,
  };
}

const endingFor = (overrides: Partial<TurnSignals> = {}) => endingOf(signals(overrides));

describe("endingOf", () => {
  test("a run that did not complete failed, whatever else it said", () => {
    expect(endingFor({ succeeded: false }).ended).toBe("failed");
    // A directive from a run that crashed is not a hand-off. Nothing below the
    // failure is known to have been meant.
    expect(endingFor({ succeeded: false, directive: addressed("engineer") }).ended).toBe("failed");
  });

  test("a person stopping it is its own ending, not a limit", () => {
    expect(endingFor({ endedBecause: "stopped" }).ended).toBe("stopped");
  });

  /**
   * The repetition circuit breaker is named apart from a plain failure, because it is
   * the one failure a person can act on: the same turn asked again is often all it
   * takes, where a provider hanging up is nothing to look at.
   */
  test("a run cut off for repeating itself is its own ending, not a failure", () => {
    expect(endingFor({ endedBecause: "loop" }).ended).toBe("looped");
    expect(endingFor({ endedBecause: "loop" }).ended).not.toBe("failed");
  });

  test("this run's own ceiling spends it", () => {
    expect(endingFor({ endedBecause: "runtime" }).ended).toBe("spent");
    expect(endingFor({ endedBecause: "iterations" }).ended).toBe("spent");
    // The model's window is a ceiling too: nobody chose to end the turn, and
    // nothing it planned will run.
    expect(endingFor({ endedBecause: "context_limit" }).ended).toBe("spent");
  });

  /**
   * #208: work still open UNDER this node parks the turn — the aggregation
   * re-invocation collects it, and the label stays on. Named apart from `handed-off`
   * (the next agent takes THIS node) and from `no-report` (the same silence, without
   * the park), because the label rule reads the difference.
   *
   * Read from the thread's links (#1118), not from what the run did: a run that left
   * a sub-issue or a pull request open under its node parks however it ended, and
   * one that left nothing open hands back however many dispatches it made.
   */
  test("work still open under the node parks the turn", () => {
    expect(endingFor({ openUnder: 1, reported: false }).ended).toBe("parked");
    expect(endingFor({ openUnder: 2 }).ended).toBe("parked");
    expect(shouldReleaseGuard(endingFor({ openUnder: 1 }))).toBe(false);
    // Nothing open under it is the ordinary ending: the node handed back.
    expect(endingFor({ openUnder: 0 }).ended).toBe("finished");
  });

  /**
   * The regression #1105 fixed, in the shape palm PR #16 had: the run dispatched onto
   * ANOTHER node mid-work (which the ops log records as `dispatch-elsewhere`) and
   * then wrote a hand-off. The hand-off is the later word about THIS node — the
   * successor runs here and collects what the children report — so the dispatch the
   * run asked for must be sent rather than dropped as a park's.
   */
  test("a hand-off outranks a park", () => {
    for (const shape of [
      // The dispatch that started the child, and nothing else.
      { openUnder: 1, directive: addressed("reviewer") },
      // The same run also having started a run on this node's own chain: a second
      // signal about what happened, and not a reason to drop the hand-off either.
      { openUnder: 1, chainContinues: true, directive: addressed("reviewer") },
    ]) {
      const ending = endingFor(shape);
      expect(ending.ended).toBe("handed-off");
      expect(nextToDispatch(ending)).toEqual({ agent: addressed("reviewer") });
    }
  });

  /** The third acceptance shape: every child closed, then a hand-off written. */
  test("a hand-off after the last child closed is a hand-off", () => {
    expect(endingFor({ openUnder: 0, directive: addressed("engineer") }).ended).toBe("handed-off");
  });

  /**
   * The chain's own ceiling is about the hand-off itself, so it is decided before
   * both: a turn reported as `handed-off` would dispatch past the limit, and the
   * notice naming who would have run is a sentence a person reads.
   *
   * It wins the WORD and not the node. Work open under it is still running, so the
   * label stays where a park would leave it — `openUnder` rides on the ending, and
   * `shouldReleaseGuard` reads it first — and the limit's notice withholds its
   * "post /X to resume" while it is set (#1118).
   */
  test("the chain limit outranks a park's word but not the work open under the node", () => {
    const refused = endingFor({ openUnder: 1, loopLimitReached: true });
    expect(refused.ended).toBe("chain-over");
    expect(refused.openUnder).toBe(true);
    expect(shouldReleaseGuard(refused), "the node is not a person's while a child is working").toBe(false);

    const named = endingFor({ openUnder: 1, loopLimitReached: true, directive: addressed("reviewer") });
    expect(named.ended).toBe("chain-over");
    expect(named.next).toEqual({ agent: addressed("reviewer") });
    expect(refusedByChainLimit(named)).toEqual({ agent: addressed("reviewer") });
    expect(shouldReleaseGuard(named)).toBe(false);

    // Nothing open under it: the refusal is the whole ending, and the label is moved.
    expect(shouldReleaseGuard(endingFor({ openUnder: 0, loopLimitReached: true }))).toBe(true);
  });

  /**
   * #937: a merge that cannot be decided yet, and a turn that delivered no judgement,
   * is a wait the machinery holds — not a finished run.
   *
   * Both conditions, and each one alone is tested below, because the shape this
   * replaces was "the reviewer ends and the node goes back to a person" for every
   * blocker the merge had.
   */
  test("a merge held by checks that have not landed ends the turn waiting for them", () => {
    const ending = endingFor({ readinessBlockers: ["checks-missing"], reported: false });
    expect(ending.ended).toBe("awaiting-checks");
    expect(ending.next, "nothing is dispatched by the ending itself").toBeUndefined();
    expect(endingFor({ readinessBlockers: ["checks-pending"] }).ended).toBe("awaiting-checks");
    expect(endingFor({ readinessBlockers: ["checks-pending", "checks-missing"] }).ended).toBe("awaiting-checks");
    // A stale mirror is the third not-yet: the re-validation is what rewrites it
    // (#933 review — a reviewer told only `checks-stale` was handed to a person,
    // with nobody to re-judge once the mirror moved).
    expect(endingFor({ readinessBlockers: ["checks-stale"] }).ended).toBe("awaiting-checks");
  });

  /**
   * #947: a readiness read that failed is the same "nobody knows yet" from the other
   * side. It leaves no blocker kind — an empty list, which the merge-ready answer also
   * leaves — so it travels as its own signal and holds the turn for the validation that
   * reads the answer again.
   */
  test("a readiness read that failed holds the turn for the validation that reads it again", () => {
    const unread = endingFor({ readinessUnread: true, readinessBlockers: [], reported: false });
    expect(unread.ended, "the silence is the wait's, not `no-report`'s").toBe("awaiting-checks");
    expect(shouldReleaseGuard(unread)).toBe(false);
    expect(armsChecksWait(unread)).toBe(true);

    // A judgement delivered still outranks it: a run that merged or handed off has
    // answered, whatever it could not read on the way there.
    expect(endingFor({ readinessUnread: true, merged: true }).ended).toBe("finished");
    expect(endingFor({ readinessUnread: true, directive: addressed("engineer") }).ended).toBe("handed-off");
    // And the signal is not "waiting" when it is absent or false: a run that asked
    // nothing, or was answered, is where it was.
    expect(endingFor({ readinessUnread: false, reported: false }).ended).toBe("no-report");
    expect(endingFor({}).ended).toBe("finished");
  });

  /** A judgement delivered is not a wait, whatever the readiness answer said. */
  test("a directive, a merge, or a blocker that is a decision all finish the turn", () => {
    expect(endingFor({ readinessBlockers: ["checks-pending"], directive: addressed("engineer") }).ended).toBe("handed-off");
    expect(endingFor({ readinessBlockers: ["checks-pending"], merged: true }).ended).toBe("finished");
    // Red, conflicting, a policy or a person's review: waiting changes none of them,
    // and the turn has something to report rather than something to wait for.
    expect(endingFor({ readinessBlockers: ["checks-failing"] }).ended).toBe("finished");
    expect(endingFor({ readinessBlockers: ["checks-failing", "checks-pending"] }).ended).toBe("finished");
    // Stale beside red is a defect to return, and the stale half alone is the wait.
    expect(endingFor({ readinessBlockers: ["checks-stale", "checks-failing"] }).ended).toBe("finished");
    expect(endingFor({ readinessBlockers: [] }).ended).toBe("finished");
    expect(endingFor({}).ended).toBe("finished");
  });

  /**
   * The chain's own ceiling is a sentence a person reads, naming who would have run.
   * Filing that as a wait would also hold the guard past the notice that says the
   * chain stopped.
   */
  test("a ceiling outranks a wait for checks", () => {
    expect(endingFor({ readinessBlockers: ["checks-pending"], loopLimitReached: true }).ended).toBe("chain-over");
  });

  /** Two different ceilings. A person goes and looks at different things. */
  test("the chain's ceiling is a different ending from this run's", () => {
    expect(endingFor({ loopLimitReached: true }).ended).toBe("chain-over");
    expect(endingFor({ endedBecause: "runtime" }).ended).not.toBe("chain-over");
  });

  test("naming the next agent is a hand-off", () => {
    const ending = endingFor({ directive: addressed("reviewer") });
    expect(ending.ended).toBe("handed-off");
    expect(ending.next).toEqual({ agent: addressed("reviewer") });
  });

  /**
   * A tool call already started a run — ON ANOTHER NODE — so the guard stays held and
   * the mention stays silent, but this node has handed back (#449).
   *
   * This test used to assert `ended: "handed-off"`, and that is what wrote a promise
   * onto merged pull requests that nothing could ever keep: a merged pull request
   * re-invokes the issue it delivers, and every reader of `atomaton:ended=handoff`
   * took it as "the next agent runs HERE". The node's own conclusion is what the
   * ending now says; whether a run started is `continues`.
   */
  test("a tool call having already dispatched does not make this node a hand-off", () => {
    const ending = endingFor({ chainContinues: true });
    expect(ending.ended).toBe("finished");
    expect(ending.next).toBeUndefined();
    expect(ending.continues).toBe(true);
  });

  /** A directive still is: the agent it names runs on THIS node. */
  test("and a directive beside it is still a hand-off", () => {
    const ending = endingFor({ chainContinues: true, directive: addressed("reviewer") });
    expect(ending.ended).toBe("handed-off");
    expect(ending.next).toEqual({ agent: addressed("reviewer") });
  });

  /**
   * The read behind `chainContinues` can fail, and "nobody could tell" is not "nothing
   * is coming" (#1105). It holds — the same direction `openUnderUnread` parks in — so a
   * node whose dispatch is in flight is not handed to a person while a run may be on its
   * way to it.
   */
  test("a dispatch check that could not be made holds instead of handing back", () => {
    const ending = endingFor({ chainContinuesUnread: true });
    expect(ending.ended).toBe("finished");
    expect(ending.continues).toBe(true);
    expect(shouldReleaseGuard(ending)).toBe(false);
    // And a hand-off written beside it is still the hand-off.
    expect(endingFor({ chainContinuesUnread: true, directive: addressed("reviewer") }).ended).toBe("handed-off");
  });

  test("nothing continuing at all is finished", () => {
    expect(endingFor().ended).toBe("finished");
  });

  /**
   * Whitespace is not a name, and it no longer reaches here to be trimmed: it is
   * `nobody` at the resolution (`domain/work/addressee.test.ts`), so a turn either
   * names a destination or names none. What this pins is the absence.
   */
  test("a turn that named nobody is finished", () => {
    expect(endingFor({ directive: undefined }).ended).toBe("finished");
  });

  /**
   * The case `finished` used to swallow. Measured over 396 sessions: 39 left no
   * closing text, and three of those the core called `completed` -- 313, 173 and 110
   * tool calls each, recorded as work done.
   */
  test("a run that ended having said nothing is not finished", () => {
    expect(endingFor({ reported: false }).ended).toBe("no-report");
    expect(endingFor({ reported: false }).ended).not.toBe("finished");
  });

  /**
   * The placement that makes the ending usable. A session-ending tool call -- create_pr,
   * launch_sub_agent -- gives the model no further turn, so its last word is that tool
   * call and nothing else. Asked before the hand-off, every one of those would read as
   * a run that reported nothing.
   */
  test("a hand-off is a hand-off whether or not the agent wrote a closing line", () => {
    expect(endingFor({ reported: false, directive: addressed("reviewer") }).ended).toBe("handed-off");
    // And a dispatch elsewhere is still silence — `no-report` with the run it started
    // recorded beside it, rather than a hand-off nobody on this node can answer.
    expect(endingFor({ reported: false, chainContinues: true }).ended).toBe("no-report");
    expect(endingFor({ reported: false, chainContinues: true }).continues).toBe(true);
  });

  /** Every ending above it is a different sentence, and each still wins. */
  test("silence does not rename an ending that already has a name", () => {
    expect(endingFor({ reported: false, succeeded: false }).ended).toBe("failed");
    expect(endingFor({ reported: false, endedBecause: "stopped" }).ended).toBe("stopped");
    expect(endingFor({ reported: false, endedBecause: "runtime" }).ended).toBe("spent");
    expect(endingFor({ reported: false, loopLimitReached: true }).ended).toBe("chain-over");
  });

  /** It ended on its own and named nobody, so there is nobody to start. */
  test("a run that said nothing hands off to nobody", () => {
    expect(endingFor({ reported: false }).next).toBeUndefined();
  });
});

/**
 * One ending holds the guard. Every case below was a separate rule in
 * `serialization-guard.ts`, and each is now the same sentence asked of a name.
 */
describe("shouldReleaseGuard", () => {
  test("releases on every ending that handed back", () => {
    for (const overrides of [
      { succeeded: false },
      { succeeded: false, directive: addressed("engineer") },
      { endedBecause: "stopped" },
      { endedBecause: "runtime" },
      { endedBecause: "loop" },
      { endedBecause: "context_limit" },
      { loopLimitReached: true },
      // Nothing is working on a node whose agent went quiet, so the node must not
      // stay locked against the person the mention is about to fetch.
      { reported: false },
      {},
    ]) {
      expect(shouldReleaseGuard(endingFor(overrides)), JSON.stringify(overrides)).toBe(true);
    }
  });

  test("stays held only while work is still going", () => {
    expect(shouldReleaseGuard(endingFor({ chainContinues: true }))).toBe(false);
    expect(shouldReleaseGuard(endingFor({ directive: addressed("reviewer") }))).toBe(false);
    expect(shouldReleaseGuard(endingFor({ chainContinues: true, directive: addressed("reviewer") }))).toBe(false);
    // A park is the second holder (#208): work is open under this node, and the
    // aggregation re-invocation is the collection of the turn, not a new one.
    expect(shouldReleaseGuard(endingFor({ openUnder: 1 }))).toBe(false);
    // And it holds whatever the word says (#1118): the endings decided above a park
    // are about what stopped THIS run or refused its hand-off, not about the subtree
    // that is still working.
    for (const overrides of [
      { loopLimitReached: true },
      { succeeded: false },
      { endedBecause: "runtime" },
      { endedBecause: "stopped" },
      { reported: false },
    ]) {
      expect(shouldReleaseGuard(endingFor({ openUnder: 1, ...overrides })), JSON.stringify(overrides)).toBe(false);
    }
    // The third (#937): the machinery armed a validation for this head and calls the
    // agent back when it lands. Releasing here would write `waiting-for-person` while
    // a run is on its way, which is the outcome the ending exists to prevent.
    expect(shouldReleaseGuard(endingFor({ readinessBlockers: ["checks-pending"] }))).toBe(false);
  });

  /**
   * The arm #449 added, and the reason it is an arm rather than a consequence: the
   * ending became `finished` so the THREAD stops promising a successor, while the
   * label behaviour every existing consumer relies on is deliberately unchanged.
   * Removing this would make a merged pull request release a guard the aggregation
   * and the release rule were written against.
   */
  test("a run started elsewhere still holds the guard, though the ending handed back", () => {
    const ending = endingFor({ chainContinues: true });
    expect(ending.ended).toBe("finished");
    expect(shouldReleaseGuard(ending)).toBe(false);
  });

  /** And `nextToDispatch` reads the ending, so nothing is started twice. */
  test("nothing to dispatch for a run that is already going elsewhere", () => {
    expect(nextToDispatch(endingFor({ chainContinues: true }))).toBeUndefined();
  });

  /** A ceiling reached mid-chain ends the turn even though something was in flight. */
  test("a ceiling beats work in flight", () => {
    expect(shouldReleaseGuard(endingFor({ endedBecause: "runtime", chainContinues: true }))).toBe(true);
    expect(shouldReleaseGuard(endingFor({ loopLimitReached: true, directive: addressed("reviewer") }))).toBe(true);
  });
});

/**
 * The two questions that used to be one four-term Actions expression thirty lines
 * from the step that asked the domain the other one.
 */
describe("who runs next", () => {
  test("a hand-off names who to start", () => {
    expect(nextToDispatch(endingFor({ directive: addressed("reviewer") }))?.agent).toEqual(addressed("reviewer"));
  });

  test("nothing is started on any other ending", () => {
    for (const overrides of [
      { succeeded: false, directive: addressed("reviewer") },
      { endedBecause: "stopped", directive: addressed("reviewer") },
      { endedBecause: "runtime", directive: addressed("reviewer") },
      { endedBecause: "loop", directive: addressed("reviewer") },
      { endedBecause: "context_limit", directive: addressed("reviewer") },
      { loopLimitReached: true, directive: addressed("reviewer") },
      { chainContinues: true },
      { reported: false },
      {},
    ]) {
      expect(nextToDispatch(endingFor(overrides)), JSON.stringify(overrides)).toBeUndefined();
    }
  });

  /**
   * The chain's limit is the one refusal a person is told about by name: somebody
   * was named, and this is where the chain stops rather than taking them.
   */
  test("the chain's limit names who would have run", () => {
    expect(refusedByChainLimit(endingFor({ loopLimitReached: true, directive: addressed("reviewer") }))).toEqual({
      agent: addressed("reviewer"),
    });
  });

  test("this run's own ceiling is not that refusal", () => {
    expect(refusedByChainLimit(endingFor({ endedBecause: "runtime", directive: addressed("reviewer") }))).toBeUndefined();
  });

  test("a hand-off that happened is not a refusal", () => {
    expect(refusedByChainLimit(endingFor({ directive: addressed("reviewer") }))).toBeUndefined();
  });

  /** Exactly one of the two can ever be answered, or a step would both run and be explained away. */
  test("no ending both dispatches and refuses", () => {
    for (const overrides of [
      { directive: addressed("reviewer") },
      { loopLimitReached: true, directive: addressed("reviewer") },
      { chainContinues: true },
      { succeeded: false },
      {},
    ]) {
      const ending = endingFor(overrides);
      expect(
        Boolean(nextToDispatch(ending)) && Boolean(refusedByChainLimit(ending)),
        JSON.stringify(overrides),
      ).toBe(false);
    }
  });
});

/**
 * When the machinery has to arm the wait (#937).
 *
 * One arm per ending, and it is not suppressed by a dispatch that already happened:
 * the readiness call's own dispatch names no ask of its own, and its verdict takes the
 * request it answers from the pull request's thread (#1230) — the wait has to end in a
 * dispatch that can deliver, and the two runs cancel each other on
 * `atomaton-validate-<number>`.
 */
describe("armsChecksWait", () => {
  test("arms the wait for a turn that ended needing checks, all landing kinds", () => {
    expect(armsChecksWait(endingFor({ readinessBlockers: ["checks-pending"] }))).toBe(true);
    expect(armsChecksWait(endingFor({ readinessBlockers: ["checks-missing"] }))).toBe(true);
    expect(armsChecksWait(endingFor({ readinessBlockers: ["checks-stale"] }))).toBe(true);
    // And for the same wait with no blocker to name: the read itself failed (#947), so
    // the validation is what reads the answer again.
    expect(armsChecksWait(endingFor({ readinessUnread: true }))).toBe(true);
  });

  test("arms nothing for any turn that delivered something", () => {
    expect(armsChecksWait(endingFor({}))).toBe(false);
    expect(armsChecksWait(endingFor({ readinessBlockers: ["checks-pending"], merged: true }))).toBe(false);
    expect(armsChecksWait(endingFor({ readinessBlockers: ["checks-pending"], directive: addressed("engineer") }))).toBe(false);
    expect(armsChecksWait(endingFor({ readinessBlockers: ["checks-failing"] }))).toBe(false);
  });
});

/** What counts as a wait: the kinds another validation can answer. */
describe("waitingOnChecks", () => {
  test("is the landing kinds and nothing else", () => {
    expect(waitingOnChecks(undefined)).toBe(false);
    expect(waitingOnChecks([])).toBe(false);
    expect(waitingOnChecks(["checks-missing"])).toBe(true);
    expect(waitingOnChecks(["checks-pending"])).toBe(true);
    // The stale mirror is the third kind a re-validation answers — it is what the
    // re-validation is FOR (#933 review): the blocker arrives with
    // `needsValidationDispatch`, and the dispatch rewrites the mirror.
    expect(waitingOnChecks(["checks-stale"])).toBe(true);
    for (const kind of ["checks-failing", "conflicting", "behind", "draft", "blocked", "not-open", "human-authored"]) {
      expect(waitingOnChecks([kind]), kind).toBe(false);
    }
    // A stale mirror beside a red check is a defect to return, not a wait.
    expect(waitingOnChecks(["checks-stale", "checks-failing"])).toBe(false);
  });
});
