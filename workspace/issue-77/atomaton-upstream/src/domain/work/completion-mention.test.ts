import { describe, expect, test } from "bun:test";
import { shouldMentionOnCompletion, type CompletionSignals } from "./completion-mention.ts";
import { addressed } from "./testing/addressee.ts";
import { endingOf, type TurnSignals } from "./turn.ts";

/** An ending built the way a run builds it, so these exercise the real derivation. */
const ended = (overrides: Partial<TurnSignals> = {}) =>
  endingOf({
    succeeded: true,
    endedBecause: "completed",
    loopLimitReached: false,
    chainContinues: false,
    directive: undefined,
    reported: true,
    ...overrides,
  });

const base: CompletionSignals = {
  ending: ended(),
  chainContinues: false,
  notify: "someone",
  agentCalledHuman: false,
  isSubIssue: false,
  issueClosed: false,
};

describe("shouldMentionOnCompletion", () => {
  test("mentions when a run ends with nothing following it", () => {
    expect(shouldMentionOnCompletion(base)).toBe(true);
  });

  test("says nothing when there is nobody to mention", () => {
    expect(shouldMentionOnCompletion({ ...base, notify: "" })).toBe(false);
  });

  test("says nothing when the agent handed off to another agent", () => {
    expect(shouldMentionOnCompletion({ ...base, ending: ended({ directive: addressed("reviewer") }) })).toBe(false);
  });

  test("says nothing when a tool call already dispatched the next run", () => {
    expect(shouldMentionOnCompletion({ ...base, chainContinues: true })).toBe(false);
  });

  /**
   * #937: a turn waiting for the checks its merge needed is not a stopped run. The
   * machinery armed a validation when it ended, and the verdict that comes back starts
   * this agent again — so "no agent will be automatically executed next" would be a
   * false promise made to the person the work belongs to.
   */
  test("says nothing when the turn ended waiting for checks", () => {
    expect(shouldMentionOnCompletion({ ...base, ending: ended({ readinessBlockers: ["checks-pending"] }) })).toBe(false);
    // Whether or not the run left a report: a quiet run waiting on a check is still a
    // check that is coming, and the `no-report` override does not reach past it.
    expect(shouldMentionOnCompletion({ ...base, ending: ended({ readinessBlockers: ["checks-missing"], reported: false }) })).toBe(false);
  });

  /**
   * #208: a park is a turn whose work is running UNDER the node. The children it
   * dispatched are going, and the last of them re-invokes this node's aggregation —
   * so the sentence "no agent will be automatically executed next" is false, and it
   * would sit in the same comment as an ending tag that already says `waiting`. The
   * machinery contradicting its own tag is what this holds shut.
   */
  test("says nothing when the run parked its turn on work underneath it", () => {
    const parked = ended({ openUnder: 1 });
    expect(parked.ended, "the ending a park derives").toBe("parked");
    expect(shouldMentionOnCompletion({ ...base, ending: parked })).toBe(false);
    // A park beats a directive too, and the silence holds either way: whichever shape
    // the thread took, the ball is a child's and nobody is being asked for a turn.
    expect(shouldMentionOnCompletion({ ...base, ending: ended({ openUnder: 1, directive: addressed("engineer") }) })).toBe(false);
  });

  /**
   * The other way a turn is handed on: the closing message named a person, and that
   * mention is the call. Appending "no agent will run next, please review" would ask
   * whoever the work belongs to for a turn that is somebody else's.
   */
  test("says nothing when the run called a person itself", () => {
    expect(shouldMentionOnCompletion({ ...base, agentCalledHuman: true })).toBe(false);
  });

  /**
   * A run that was cut short made no call: its last message is where the stop landed,
   * not a hand-off, even when a name happens to be in it. The machinery's sentence is
   * the only thing that says the run stopped, so nothing in the fragment can silence
   * it -- the fragment's own mentions are escaped for the same reason.
   */
  test("a name in a stopped run's fragment is not a call, and does not silence the notice", () => {
    expect(
      shouldMentionOnCompletion({
        ...base,
        agentCalledHuman: true,
        ending: ended({ endedBecause: "stopped" }),
      }),
    ).toBe(true);
  });

  /** A run that said nothing calls nobody, whatever else it was; silence still speaks. */
  test("naming nobody is what leaves the mention to the machinery", () => {
    expect(shouldMentionOnCompletion({ ...base, agentCalledHuman: false })).toBe(true);
  });

  // The case this module exists for: closing a sub-issue is what wakes its
  // parent, and that dispatch happens in a later workflow run, so the run that
  // closed it sees no chain of its own.
  test("says nothing when a closed sub-issue hands back to its parent", () => {
    expect(shouldMentionOnCompletion({ ...base, isSubIssue: true, issueClosed: true })).toBe(false);
  });

  // Nothing wakes a parent for an unfinished sub-task, so this really has
  // stopped -- the one sub-issue case a person must hear about.
  test("still mentions when a sub-issue run ends with the sub-issue open", () => {
    expect(shouldMentionOnCompletion({ ...base, isSubIssue: true, issueClosed: false })).toBe(true);
  });

  // A root issue is nobody's sub-task; closing it ends the work rather than
  // handing it on.
  test("still mentions when a closed issue has no parent", () => {
    expect(shouldMentionOnCompletion({ ...base, issueClosed: true })).toBe(true);
  });

  /**
   * The case that went silent twice. A stopped turn carries no `next`, so the
   * successor it named never runs -- and the directive then silenced
   * the mention as well, leaving nothing running and nobody told.
   */
  test("still mentions when a stop cancelled the handoff the agent named", () => {
    expect(shouldMentionOnCompletion({ ...base, ending: ended({ directive: addressed("reviewer"), endedBecause: "stopped" }) })).toBe(true);
  });

  /** A spent budget is the same: the turn ended, and what it planned did not happen. */
  test("still mentions when a spent budget cancelled the handoff", () => {
    expect(shouldMentionOnCompletion({ ...base, ending: ended({ directive: addressed("reviewer"), endedBecause: "runtime" }) })).toBe(true);
  });

  /**
   * Only the directive is contradicted by a stop. A tool that already dispatched has
   * already dispatched -- that run is going whatever happened to this one -- so the
   * mention would be claiming a halt that did not happen.
   */
  test("a stop does not un-silence a dispatch that already went out", () => {
    expect(shouldMentionOnCompletion({ ...base, chainContinues: true, ending: ended({ endedBecause: "stopped" }) })).toBe(false);
  });

  /** Nor the parent hand-back: the sub-issue is closed, and closing it is the signal. */
  test("a stop does not un-silence a closed sub-issue's hand-back", () => {
    expect(
      shouldMentionOnCompletion({ ...base, isSubIssue: true, issueClosed: true, ending: ended({ endedBecause: "stopped" }) }),
    ).toBe(false);
  });

  /**
   * The one that silence DOES un-silence, and the reason this function changed.
   *
   * The sub-issue rule holds because the parent's atomaton is woken to aggregate
   * what its children found. A child that wrote nothing gives it nothing to aggregate,
   * and the parent cannot go and read the saved session. So the premise fails here,
   * and the mention is the only thing left that reaches somebody who can.
   */
  test("a run that reported nothing is told about even when a closed sub-issue would hush it", () => {
    expect(
      shouldMentionOnCompletion({ ...base, isSubIssue: true, issueClosed: true, ending: ended({ reported: false }) }),
    ).toBe(true);
  });

  test("and on an ordinary issue, where it was already the sentence nobody could trust", () => {
    expect(shouldMentionOnCompletion({ ...base, ending: ended({ reported: false }) })).toBe(true);
  });

  /** Nobody to mention is still nobody to mention: this changes which runs speak, not to whom. */
  test("a run that reported nothing says nothing when no login is configured", () => {
    expect(shouldMentionOnCompletion({ ...base, notify: "", ending: ended({ reported: false }) })).toBe(false);
  });

  /**
   * A run that started elsewhere still silences the mention, and since #449 that had
   * to be said explicitly rather than falling out of the ending.
   *
   * It used to hold because `endingOf` answered `handed-off` for a chain-continuing
   * run, so the `no-report` override below could never be reached. That was the same
   * conflation the ticket is about — and with the ending now reporting what happened
   * to THIS node, a run that dispatched elsewhere and wrote nothing arrives as
   * `no-report`. It must still be silent: the run it started is who collects the
   * result, so fetching a person would ask them about work somebody is doing.
   */
  test("silence does not wake anybody when a tool call already dispatched the next run", () => {
    expect(
      shouldMentionOnCompletion({ ...base, chainContinues: true, ending: ended({ reported: false, chainContinues: true }) }),
    ).toBe(false);
    // The ending is `no-report` here, which is what makes the ordering load-bearing.
    expect(ended({ reported: false, chainContinues: true }).ended).toBe("no-report");
    expect(ended({ reported: false, chainContinues: true }).continues).toBe(true);
  });

  /**
   * And the ending carries the same fact, so a caller that builds a `TurnEnding` and
   * forgets the raw signal beside it is still right. The two cannot disagree: both are
   * read from the one signal that produced the ending.
   */
  test("the ending's own `continues` silences it too", () => {
    expect(
      shouldMentionOnCompletion({ ...base, ending: ended({ reported: false, chainContinues: true }) }),
    ).toBe(false);
  });
});
