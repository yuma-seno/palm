import { describe, expect, test } from "bun:test";
import {
  canBeReopened,
  classifyDispatchRejection,
  closedTheTreeNotice,
  commandOnClosedNotice,
  dispatchFailedNotice,
  dispatchRefusedNotice,
  mayStartWorkOn,
  recoveryAdvice,
  stopOnCloseNotice,
  type TargetState,
} from "./closed-target.ts";

const OPEN: TargetState = { known: true, kind: "issue", state: "open" };
const CLOSED: TargetState = { known: true, kind: "issue", state: "done" };
/** Dropped rather than finished, and still reopenable — which is what separates it from `MERGED`. */
const DROPPED: TargetState = { known: true, kind: "issue", state: "abandoned" };
/** A pull request that landed. The one ending GitHub makes final. */
const MERGED: TargetState = { known: true, kind: "pr", state: "done" };
/** A pull request closed without merging: an ending, and a reopenable one. */
const PR_DROPPED: TargetState = { known: true, kind: "pr", state: "abandoned" };
const UNKNOWN: TargetState = { known: false, why: "gh exited 1" };

describe("mayStartWorkOn", () => {
  test("only an open target takes work", () => {
    expect(mayStartWorkOn(OPEN)).toBe(true);
    expect(mayStartWorkOn(CLOSED)).toBe(false);
    expect(mayStartWorkOn(MERGED)).toBe(false);
  });

  /**
   * The whole point of keeping "nobody could read it" apart from a state. A lookup that failed is not evidence that
   * the target is open, and every guard in this repository that has gone wrong went
   * wrong by answering an unanswerable question with the permissive value.
   */
  test("a state that could not be read does not take work either", () => {
    expect(mayStartWorkOn(UNKNOWN)).toBe(false);
  });
});

describe("recoveryAdvice", () => {
  test("a closed issue is reopened", () => {
    expect(recoveryAdvice(CLOSED, 803, "/atomaton")).toContain("Reopen #803");
  });

  /**
   * GitHub offers no way to reopen a merged pull request, so advice to reopen one is
   * advice that cannot be followed.
   */
  test("a merged pull request is never told to reopen", () => {
    const advice = recoveryAdvice(MERGED, 826, "/engineer");
    expect(advice).not.toContain("Reopen");
    expect(advice).toContain("Open an issue");
  });

  /**
   * The distinction the old shape could not draw. `{ kind: "closed", merged }` made
   * "merged" the only thing that separated one ending from another, so a pull
   * request closed WITHOUT merging looked like a merged one to anything that read
   * `kind` alone. It reopens like any other close, and the advice says so.
   */
  test("a pull request closed without merging is reopened like anything else", () => {
    expect(recoveryAdvice(PR_DROPPED, 826, "/engineer")).toContain("Reopen #826");
  });

  test("an issue dropped rather than finished is reopened too", () => {
    expect(recoveryAdvice(DROPPED, 803, "/atomaton")).toContain("Reopen #803");
  });
});

describe("canBeReopened", () => {
  /** Merging is the one ending GitHub makes final. */
  test("everything that ended reopens, except a merged pull request", () => {
    expect(canBeReopened(CLOSED)).toBe(true);
    expect(canBeReopened(DROPPED)).toBe(true);
    expect(canBeReopened(PR_DROPPED)).toBe(true);
    expect(canBeReopened(MERGED)).toBe(false);
  });

  /**
   * Not "yes" and not "no": nobody read it. Every guard in this module fails in the
   * direction that refuses, and this is the same rule applied to the advice.
   */
  test("a target nobody could read is not promised a way back", () => {
    expect(canBeReopened(UNKNOWN)).toBe(false);
  });
});

/**
 * A receipt, and everything it says is something the workflow posting it knows.
 *
 * The run's own result comment follows ten to thirty seconds later. The two used to
 * overlap on every line and mention the same person twice, and this half was the one
 * saying things it could not know yet.
 */
describe("stopOnCloseNotice", () => {
  /** A root that a run was holding when the person closed it: the running case. */
  const notice = stopOnCloseNotice(803, "run");

  /**
   * Two facts the person cannot get from what they can see: the run did not stop
   * when they closed it, and it is not stopping instantly either.
   */
  test("says the close did not stop the run", () => {
    expect(notice).toContain("Closing does not stop a run by itself");
  });

  test("says the stop is not instant", () => {
    expect(notice).toContain("after its current step");
  });

  test("says the issue stays closed, and that the run will report", () => {
    expect(notice).toContain("#803 stays closed");
    expect(notice).toContain("report here");
  });

  /**
   * The run saves the session, and it has not stopped yet. Claiming otherwise here
   * was a sentence about something that had not happened.
   */
  test("does not claim what only the run can know", () => {
    expect(notice).not.toContain("session is saved");
    expect(notice).not.toContain("/resume");
  });

  /**
   * A mention means "your turn". The person who just closed the issue has taken
   * theirs and has nothing to do but wait; the turn comes back when the run reports,
   * and that comment mentions them. One event, one notification.
   */
  test("notifies nobody", () => {
    expect(notice).not.toContain("@");
  });

  /**
   * The other receipt, and the defect it closes (#449). A parent issue is closed all
   * the time with nothing running on it — its work is under it, or it is simply over —
   * and this used to say "an agent was working on it" regardless, then nothing reported
   * because nothing had been running. A receipt that names a run the person can go and
   * look for has to be about a run that exists.
   */
  describe("when nothing was running on the root itself", () => {
    const idle = stopOnCloseNotice(803, "idle");

    test("does not claim an agent was working on it", () => {
      expect(idle).not.toContain("an agent was working on it");
      expect(idle).not.toContain("asked to stop");
    });

    /** Still a receipt: the person did something, and this answers it. */
    test("still says the issue stays closed", () => {
      expect(idle).toContain("#803 stays closed");
    });

    /** Nothing is coming, so the advice about a run reporting would be a second lie. */
    test("does not promise a run will report", () => {
      expect(idle).not.toContain("report here");
    });
  });

  /**
   * The third answer (#1051). A thread nobody could read at the moment of the write is
   * not a node with nothing on it: folding it into the idle receipt is the one direction
   * that leaves a person believing no run was disturbed, and nothing would ever correct
   * it. So it says the read failed, and that the stop went out anyway.
   */
  describe("when the thread could not be read", () => {
    const unknown = stopOnCloseNotice(803, "unknown");

    test("says the read failed instead of answering either way", () => {
      expect(unknown).toContain("could not be read");
      expect(unknown).not.toContain("an agent was working on it");
      expect(unknown).not.toContain("Nothing was running on it");
    });

    test("says the stop went out anyway", () => {
      expect(unknown).toContain("went out anyway");
    });

    test("still says the issue stays closed", () => {
      expect(unknown).toContain("#803 stays closed");
    });
  });
});

/**
 * The line that says what the close reached (#1044).
 *
 * Every list in it is the answer to a close that has already been attempted — the
 * caller writes this after the closes — so a node nobody could close is named as still
 * open rather than dropped from it, and a run is only ever named as asked to stop.
 */
describe("closedTheTreeNotice", () => {
  test("names the nodes that were closed, and the runs that were asked to stop", () => {
    const notice = closedTheTreeNotice({ closed: [807, 826], unclosed: [], stopped: [807], unreached: [] });
    expect(notice).toContain("#807, #826");
    expect(notice).toContain("closed too");
    expect(notice).toContain("Runs were going on #807");
  });

  test("a node nobody could close is named as still open, not left out", () => {
    const notice = closedTheTreeNotice({ closed: [807], unclosed: [826], stopped: [], unreached: [] });
    expect(notice).toContain("#807");
    expect(notice).toContain("Atomaton could not close #826, which is still open");
  });

  test("a stop that could not reach a node is said, not dropped", () => {
    const notice = closedTheTreeNotice({ closed: [], unclosed: [], stopped: [807], unreached: [826] });
    expect(notice).toContain("Runs were going on #807");
    expect(notice).toContain("The stop could not reach #826");
  });

  test("says nothing at all when the close reached nothing", () => {
    expect(closedTheTreeNotice({ closed: [], unclosed: [], stopped: [], unreached: [] })).toBe("");
  });
});

describe("commandOnClosedNotice", () => {
  test("names the command that did not run, and why", () => {
    const notice = commandOnClosedNotice("alice", "/engineer", CLOSED, 803);
    expect(notice).toContain("@alice");
    expect(notice).toContain("`/engineer` was not run");
    expect(notice).toContain("#803 is closed");
    expect(notice).toContain("Reopen #803");
  });

  test("a merged pull request gets advice it can act on", () => {
    const notice = commandOnClosedNotice("alice", "/engineer", MERGED, 826);
    expect(notice).toContain("Open an issue");
    expect(notice).not.toContain("Reopen");
  });

  test("an unreadable state says so rather than naming a state it does not know", () => {
    const notice = commandOnClosedNotice("alice", "/engineer", UNKNOWN, 803);
    expect(notice).toContain("could not be read");
    expect(notice).not.toContain("is closed");
  });
});

describe("dispatchRefusedNotice", () => {
  const notice = dispatchRefusedNotice({
    agent: "atomaton",
    number: 803,
    context: "all sub-issues of #803 are complete, so its atomaton was to be re-invoked",
    state: CLOSED,
    notify: "alice",
  });

  test("mentions whoever asked for the run", () => {
    expect(notice).toContain("@alice");
  });

  /**
   * The difference between this notice and a log line. A person who did not ask for a
   * dispatch does not care that one was refused; they care what is now not going to
   * happen.
   */
  test("says what was about to happen, not just that a dispatch was refused", () => {
    expect(notice).toContain("all sub-issues of #803 are complete");
  });

  test("says nothing will retry", () => {
    expect(notice).toContain("Nothing will retry");
  });

  test("says how to start it by hand", () => {
    expect(notice).toContain("Reopen #803");
    expect(notice).toContain("/atomaton");
  });

  test("an unreadable state does not claim the target is closed", () => {
    const unknown = dispatchRefusedNotice({
      agent: "atomaton",
      number: 803,
      context: "x",
      state: UNKNOWN,
      notify: "",
    });
    expect(unknown).toContain("could not be read");
    expect(unknown).not.toContain("is closed");
    // Nobody to mention is normal, and must not produce a stray "@".
    expect(unknown).not.toContain("@");
  });
});

describe("dispatchFailedNotice", () => {
  const notice = dispatchFailedNotice({
    agent: "reviewer",
    number: 12,
    context: "the engineer handed off",
    notify: "alice",
    rejection: "HTTP 403: Resource not accessible by integration (createWorkflowDispatch)",
    attempts: 1,
    standing: { kind: "empty" },
  });

  // The third way a hand-off's promise breaks, and the one where the target is fine:
  // the state was checked open moments before GitHub rejected the call. What the
  // person needs is that nothing is coming and what to do about it.
  test("says GitHub rejected the call, and what was about to happen", () => {
    expect(notice).toContain("@alice");
    expect(notice).toContain("GitHub rejected the dispatch call");
    expect(notice).toContain("the engineer handed off");
  });

  test("says nothing will retry, and names the command that starts it again", () => {
    expect(notice).toContain("Nothing will retry");
    expect(notice).toContain("/reviewer");
    // The target was open when it was checked, so there is no reopen step.
    expect(notice).not.toContain("Reopen");
  });

  /**
   * #914: the notice said only that GitHub had refused, so a person could not tell a
   * permission from a throttle — the cause was in the job's log and nowhere a reader of
   * the issue would find it. The body is quoted rather than summarised for the same
   * reason: the summary would be this module's reading of an error it did not write.
   */
  test("quotes what gh printed, verbatim, so the cause is on the thread", () => {
    expect(notice).toContain("> HTTP 403: Resource not accessible by integration (createWorkflowDispatch)");
    // Every line, not just the first: a second line of gh's answer is the half that says
    // which input or which scope, and it is the half a summary loses. This is a rendering
    // guarantee, not a comprehension one — `proseOnly` blanks fenced code and leaves
    // blockquotes alone (`adapters/github/tags.ts:603`), so a quoted line beginning like a
    // command would still be read as one. Nothing in gh's own error text does that, and
    // the notice carries `llm-context=exclude` besides.
    const multi = dispatchFailedNotice({
      agent: "reviewer",
      number: 12,
      context: "x",
      notify: "",
      rejection: "failed to run workflow: HTTP 422\nRequired input 'agent' not provided",
      attempts: 1,
      standing: { kind: "empty" },
    });
    expect(multi).toContain("> failed to run workflow: HTTP 422\n> Required input 'agent' not provided");
  });

  test("says so when gh printed nothing to quote", () => {
    // A `gh` that exited non-zero with nothing on either stream: a heading over an empty
    // quotation would claim a verbatim copy of nothing.
    const empty = dispatchFailedNotice({
      agent: "reviewer",
      number: 12,
      context: "x",
      notify: "",
      rejection: "  ",
      attempts: 1,
      standing: { kind: "empty" },
    });
    expect(empty).not.toContain("verbatim:");
    expect(empty).toContain("nothing to quote");
  });

  test("says one attempt when it was not retried, and how many when it was", () => {
    expect(notice).not.toContain("tried");
    // A 429 is GitHub ANSWERING "not now": it started nothing, so the retry tally and
    // the "nothing will retry" advice are both true of it (#938).
    const retried = dispatchFailedNotice({
      agent: "reviewer",
      number: 12,
      context: "x",
      notify: "",
      rejection: "HTTP 429: Too Many Requests",
      attempts: 3,
      standing: { kind: "empty" },
    });
    expect(retried).toContain("tried 3 times");
    expect(retried).toContain("Nothing will retry");
  });

  /**
   * #1052: a call whose ANSWER was lost started nothing that this process knows of, and
   * may have started a run all the same. The settlement reads the thread, but a run that
   * was accepted has not claimed yet — the claim lands seconds later — so the notice used
   * to say "was not started, start it by hand" under a run that was picking the turn up,
   * and the person reading it wrote a second request for work already in hand.
   *
   * The answer is not another guess but the standing: a lost answer says only what could
   * not be told, and the advice is to read the thread before asking again.
   */
  test("a lost answer does not say the run was not started", () => {
    const lost = dispatchFailedNotice({
      agent: "reviewer",
      number: 12,
      context: "the engineer handed off",
      notify: "alice",
      rejection: "HTTP 502: Bad Gateway",
      attempts: 3,
      standing: { kind: "empty" },
    });
    expect(lost).toContain("may have been started");
    expect(lost).not.toContain("was not started");
    expect(lost).not.toContain("Nothing will retry");
    // What the thread shows is the advice: no claim YET, so read it rather than re-ask.
    expect(lost).toContain("shows a claim yet");
    expect(lost).toContain("a second request would be a second run");
    expect(lost).toContain("tried 3 times and no answer came back");
  });

  test("a lost answer over a thread that already holds a claim says so instead of asking", () => {
    const claimed = dispatchFailedNotice({
      agent: "reviewer",
      number: 12,
      context: "x",
      notify: "",
      rejection: "Post \"https://api.github.com/\": connection reset by peer",
      attempts: 2,
      standing: { kind: "claimed", ask: 900, run: 77 },
    });
    expect(claimed).toContain("A run has taken the turn since");
    expect(claimed).toContain("atomaton:took=900");
    expect(claimed).toContain("run 77");
    expect(claimed).not.toContain("was not started");
    expect(claimed).not.toContain("Nothing will retry");
  });

  test("a lost answer over a thread nobody could read claims even less", () => {
    const blind = dispatchFailedNotice({
      agent: "reviewer",
      number: 12,
      context: "x",
      notify: "",
      rejection: "timeout",
      attempts: 1,
      standing: { kind: "unreadable" },
    });
    expect(blind).toContain("could not be read");
    expect(blind).not.toContain("was not started");
    expect(blind).not.toContain("Nothing will retry");
  });

  test("a refusal GitHub answered keeps saying nothing was started", () => {
    // The distinction the whole notice turns on: a 403 is an answer, so "nothing will
    // retry" is a fact and the person is told to start it by hand.
    expect(notice).toContain("was not started");
    expect(notice).toContain("Nothing will retry");
    expect(notice).not.toContain("may have been started");
  });

  /**
   * The default ending is a claim about the refusal it was written for: a hand-off's
   * promise is settled, so nothing later brings that dispatch back. A caller that undoes
   * its own claim first — the aggregation gate deletes the completion's marker, so any
   * later close dispatches again (#1059) — would be saying something false, and a reader
   * told "nothing will retry" does not close a sub-issue again. It passes its own sentence;
   * the mention, the quotation and the attempt count stay this writer's.
   */
  test("a caller whose failure can be retried passes the advice instead of the default", () => {
    const retryable = dispatchFailedNotice({
      agent: "atomaton",
      number: 12,
      context: "all sub-issues of #12 are complete",
      notify: "alice",
      rejection: "HTTP 403: Resource not accessible by integration",
      attempts: 1,
      advice: "The marker was removed, so closing a sub-issue again retries this.",
    });
    expect(retryable).toContain("@alice");
    expect(retryable).toContain("> HTTP 403: Resource not accessible by integration");
    expect(retryable).toContain("closing a sub-issue again retries this");
    expect(retryable, "the default ending would be false here").not.toContain("Nothing will retry");
  });
});

/**
 * Which refusals are worth a second call (#938).
 *
 * The one that matters is the `403` in both lists: GitHub reports a secondary rate limit
 * as `403`, and a classifier that read 403 as permanent would never retry the throttle a
 * retry exists for. The wording is tested before the code for exactly that reason.
 */
describe("classifyDispatchRejection", () => {
  const cases: [string, string, "transient" | "permanent"][] = [
    ["the rate limit", "HTTP 429: Too Many Requests (https://api.github.com/…)", "transient"],
    ["a secondary rate limit, which arrives as a 403", "HTTP 403: You have exceeded a secondary rate limit. Please wait a few minutes before you try again.", "transient"],
    ["a 5xx", "HTTP 503: Service Unavailable", "transient"],
    ["a gateway timeout", "HTTP 504: Gateway Timeout", "transient"],
    ["a dropped connection", "Post \"https://api.github.com/…\": connection reset by peer", "transient"],
    ["a missing permission", "HTTP 403: Resource not accessible by integration", "permanent"],
    ["a workflow name that does not exist", "HTTP 404: Not Found (https://api.github.com/repos/o/r/actions/workflows/x.yml/dispatches)", "permanent"],
    ["an input the workflow does not take", "HTTP 422: Validation Failed", "permanent"],
    ["a token that cannot act", "HTTP 401: Bad credentials", "permanent"],
    // Unrecognised is not retried: an attempt that cannot help spends a runner's minutes
    // and delays the one thing the person needs, which is being told.
    ["something nobody classified", "error: unknown flag: --nonsense", "permanent"],
  ];

  for (const [what, text, expected] of cases) {
    test(`${what} is ${expected}`, () => {
      expect(classifyDispatchRejection(text)).toBe(expected);
    });
  }

  // A code embedded in a longer number is not a 5xx: `HTTP` and the code are matched with
  // a trailing boundary, the same guard `looksTransient` carries.
  test("a status code is not read out of a longer number", () => {
    expect(classifyDispatchRejection("HTTP 5000 whatever")).toBe("permanent");
  });
});
