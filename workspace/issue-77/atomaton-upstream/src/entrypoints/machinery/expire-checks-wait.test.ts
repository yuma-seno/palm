/**
 * expire-checks-wait.test.ts — the hand-back a wait that never concluded owes (#937).
 *
 * Two outcomes can leave an `awaiting-checks` turn held with nothing running: the wait
 * could not be armed at all, and the validation that carried it came back without a
 * conclusion from CI. Either way the node must become a person's — the guard released,
 * `waiting-for-person` written, somebody named — and the hand-off check must NOT run:
 * the verdict that gets here already wrote the head's required check as failing, so the
 * check would dispatch a validation of the same wait and hand back again.
 *
 * The expiry is also the one writer that can be right about a state that has already
 * moved (#961): a wait's ceiling can arrive after a newer dispatch, a newer claim, a
 * newer turn that also ended `awaiting-checks`, or after the required checks themselves
 * concluded. Observed on hisho PR #45 — three expiry notices on one pull request, the
 * last of them with the required checks already green, each followed within seconds by
 * a new turn claiming. The cases below pin that timeline: a wait that is no longer the
 * thread's newest word, or whose question a verdict has already answered, stands down
 * instead of telling a person the turn is theirs.
 */
import { describe, expect, test } from "bun:test";
import { checksWaitExpiredNotice, checksWaitReturnRecord, checksWaitWrite } from "./expire-checks-wait.ts";
import { runWithFakeGh, scriptPath, threadReadPrecedes, type FakeGhRule } from "./testing/harness.ts";
import { addedLabels, removedLabels } from "./testing/label-writes.ts";
import { readers } from "../../adapters/github/thread.ts";
import { readThreadStanding } from "../../domain/work/thread-standing.ts";

/**
 * A pull request that is open and wearing the running label, so the label phase takes
 * its state from the read and both halves of the move have something to do.
 */
const OPEN_PR: FakeGhRule = {
  match: ["api", "/issues/7"],
  stdout: '{"state":"open","pull_request":{},"labels":[{"name":"atomaton/in-progress"}]}',
};

/** The pull request this expiry runs on: open, head `abc123`, based on `main`. */
const PR_VIEW: FakeGhRule = {
  match: ["pr", "view", "7"],
  stdout: '{"state":"open","headRefOid":"abc1234","baseRefName":"main"}',
};

const CLOSED_PR_VIEW: FakeGhRule = {
  match: ["pr", "view", "7"],
  stdout: '{"state":"closed","headRefOid":"abc1234","baseRefName":"main"}',
};

/** The base branch requires one status check, `check` — the mirror's own context here. */
const BRANCH_RULES: FakeGhRule = {
  match: ["rules/branches/main"],
  stdout: '[{"type":"required_status_checks","parameters":{"required_status_checks":[{"context":"check"}]}}]',
};

/** What CI concluded on the head commit — one run of the required context. */
function checkRuns(conclusion: string): FakeGhRule {
  return {
    match: ["commits/abc1234/check-runs"],
    stdout: JSON.stringify({ check_runs: [{ name: "check", status: "completed", conclusion }] }),
  };
}

/**
 * The node's thread, oldest first. Every comment is the machinery's (`type: "Bot"`),
 * because the comments this script reads are: its own wait's ending, and anything the
 * machinery wrote after it.
 */
function thread(comments: { id: number; body: string }[]): FakeGhRule {
  return {
    match: ["api", "repos/o/r/issues/7/comments"],
    stdout: JSON.stringify(
      comments.map((comment, index) => ({
        id: comment.id,
        body: comment.body,
        user: { type: "Bot" },
        created_at: `2024-01-01T00:00:${String(index).padStart(2, "0")}Z`,
      })),
    ),
  };
}

/**
 * The wait's own ending: the result comment the turn ended on, carrying `waiting` —
 * the comment id the expiry is given as `--ask`, and the event the staleness rule
 * (#961) requires to still be the thread's newest.
 */
const WAIT_ENDING = {
  id: 900,
  body: "<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:ended=waiting answers=800 run=42 -->\nthe turn is parked on the required checks",
};

/** A newer turn dispatched: the marker the dispatch posts before a run claims. */
const NEWER_DISPATCH = {
  id: 901,
  body: "<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:dispatch=reviewer -->\n/reviewer — the checks need another look",
};

/** A newer turn that also ended `awaiting-checks`: its own `waiting` ending, later. */
const NEWER_WAITING = {
  id: 901,
  body: "<!-- atomaton:ended=waiting answers=902 run=43 -->\nthe newer turn parked on its own wait",
};

/**
 * The label move's own writes (#1125): the edit has to be answered, and the read-back
 * that follows it is the node again (`OPEN_PR` / `closedIssue`), which the fake adjusts
 * by the edits it was shown.
 */
const LABEL_WRITES: FakeGhRule[] = [{ match: ["label"] }, { match: ["api", "labels"] }];

/** The reads every standing hand-back makes, in the order the script makes them. */
function standingRules(threadRule: FakeGhRule): FakeGhRule[] {
  // The comments rule precedes `OPEN_PR`, whose `"/issues/7"` match would otherwise
  // take the comments call and answer it with an issue object.
  return [threadRule, PR_VIEW, BRANCH_RULES, checkRuns("failure"), ...LABEL_WRITES, OPEN_PR];
}

describe("checksWaitExpiredNotice", () => {
  test("names the person, says why the wait ended, and that nothing is coming", () => {
    const notArmed = checksWaitExpiredNotice({ notify: "octocat", why: "not-armed", number: 7, repo: "o/r" });
    // The tags come first: the mention is the first thing a reader sees in the prose.
    expect(notArmed).toContain("<!-- atomaton:ended=done");
    expect(notArmed).toContain("\n@octocat — a turn on #7");
    expect(notArmed).toContain("could not be started");
    expect(notArmed).toContain("Nothing is running now and nothing is queued to start");

    const noConclusion = checksWaitExpiredNotice({ notify: "octocat", why: "no-conclusion", number: 7, repo: "o/r" });
    expect(noConclusion).toContain("came back without a conclusion from CI");
    expect(noConclusion).toContain("#7");
  });

  /**
   * The thread's own vocabulary. `ended=done` and no `atomaton:agent` tag is the shape
   * `reconcile-run-ending.ts` settles a dead run with: the turn closes as a returned
   * one — which is the label this script writes — and it is not filed as an agent's
   * result comment, because no agent reported.
   */
  test("closes the turn as returned, and is not an agent's result", () => {
    const body = checksWaitExpiredNotice({ notify: "", why: "no-conclusion", number: 7, repo: "o/r" });
    expect(body).toContain("<!-- atomaton:ended=done");
    expect(body).not.toContain("atomaton:agent");
    // A person's notice, kept out of a later run's context.
    expect(body).toContain("<!-- atomaton:llm-context=exclude -->");
    // Nobody to address is not an invented login.
    expect(body).not.toContain("@");
  });
});

/**
 * #1158: the notice is written at the moment a wait expires, and until now it described
 * what waits usually do — "a run that was still going when the wait ran out, or one that
 * never reported" — instead of what this wait's run was doing. On hisho PR #116 that run
 * was still in Actions' queue, so the notice called it "still going" and then said
 * "nothing is queued to start" in the next paragraph.
 *
 * The run is read once, as the notice is written, and every arm below says what that read
 * answered — including the arm where it answered nothing.
 */
describe("the run's own state in a no-conclusion notice (#1158)", () => {
  const notice = (ciRun?: Parameters<typeof checksWaitExpiredNotice>[0]["ciRun"]) =>
    checksWaitExpiredNotice({ notify: "octocat", why: "no-conclusion", number: 7, repo: "o/r", ciRun });

  const QUEUED = { id: "4242", read: true, status: "queued", conclusion: "", why: "" };

  test("a run still in the queue is called queued, and never in progress", () => {
    const body = notice(QUEUED);
    expect(body).toContain("`queued`");
    expect(body).toContain("never started");
    expect(body).toContain("https://github.com/o/r/actions/runs/4242");
    expect(body).not.toContain("in progress");
    expect(body).not.toContain("still going");
    // And it does not deny the run it just named: the old text claimed both at once.
    expect(body).not.toContain("Nothing is running now and nothing is queued to start");
  });

  test("a run that was still going says so", () => {
    const body = notice({ id: "4242", read: true, status: "in_progress", conclusion: "", why: "" });
    expect(body).toContain("still going");
    expect(body).not.toContain("never started");
  });

  // The gap between the verdict that armed the wait and this write: the run can finish in
  // it, and a notice that described the wait's last read would be wrong by then.
  test("a run that has finished is reported with what it concluded", () => {
    const body = notice({ id: "4242", read: true, status: "completed", conclusion: "success", why: "" });
    expect(body).toContain("GitHub now reports that run as finished");
    expect(body).toContain("`success`");
    expect(body).toContain("nothing read that answer");
  });

  // A run that ended with no conclusion is the state #1158's own fix introduced: the
  // verdict carries `completed` for it now, and the notice says what the read answered
  // rather than when the run got there — this one may have finished before the wait did.
  test("a run that finished with no conclusion is reported as such", () => {
    const body = notice({ id: "4242", read: true, status: "completed", conclusion: "", why: "" });
    expect(body).toContain("with no conclusion recorded");
    expect(body).toContain("https://github.com/o/r/actions/runs/4242");
    // Nothing about when it finished: the read cannot say that, and the old wording did.
    expect(body).not.toContain("since that wait ended");
  });

  // A read that did not answer is not an absent run: the two are different facts and the
  // notice says which one it has.
  test("a run that could not be read is reported as unread, not as missing", () => {
    const body = notice({ id: "4242", read: false, status: "", conclusion: "", why: "HTTP 403: Resource not accessible by integration" });
    expect(body).toContain("could not be read");
    expect(body).toContain("HTTP 403");
    expect(body).toContain("https://github.com/o/r/actions/runs/4242");
  });

  test("a validation that named no run says that, rather than guessing one", () => {
    const body = notice(undefined);
    expect(body).toContain("named no CI run");
    expect(body).not.toContain("actions/runs/");
  });

  // What the expiry is: the machinery closed the check, and the notice has to say so —
  // the check is a failure on the head while the notice talks about a missing conclusion.
  test("every arm says the wait's own verdict closed the check", () => {
    for (const ciRun of [QUEUED, undefined]) {
      const body = notice(ciRun);
      expect(body).toContain("wrote a failing check on the head commit");
      expect(body).toContain("nothing lifts that but a verdict that passes");
      // No agent run is going — scoped to the runs the expiry's own judgment read, so the
      // sentence cannot contradict the CI run named above it.
      expect(body).toContain("no agent run is going or queued to start");
    }
  });

  // `not-armed` is the other arm and it is unchanged: there is no run to describe, and
  // the claim it makes is true there.
  test("a not-armed notice keeps its own words and describes no run", () => {
    const body = checksWaitExpiredNotice({ notify: "octocat", why: "not-armed", number: 7, repo: "o/r" });
    expect(body).toContain("Nothing is running now and nothing is queued to start");
    expect(body).not.toContain("wrote a failing check");
    expect(body).not.toContain("actions/runs/");
  });
});

describe("checksWaitWrite", () => {
  test("a thread that could not be read writes nothing", () => {
    const verdict = checksWaitWrite({
      standing: readThreadStanding({ thread: () => undefined, readers }),
      ask: 900,
      head: "abc1234",
      why: "not-armed",
    });
    expect(verdict.write).toBe("none");
    expect(verdict.write === "none" && verdict.why).toContain("could not be read");
  });
});

describe("checksWaitReturnRecord", () => {
  /**
   * The record a later expiry for the same head posts: the same tags the notice
   * carries — the head, so a third expiry finds it too; the `ended=done` that lifts
   * the park — and none of the notice's prose repeated.
   */
  test("carries the head and the returned ending, and repeats no prose", () => {
    const body = checksWaitReturnRecord("abc1234");
    expect(body).toContain("<!-- atomaton:expiry-head=abc1234 -->");
    expect(body).toContain("<!-- atomaton:ended=done");
    expect(body).toContain("<!-- atomaton:llm-context=exclude -->");
    expect(body).not.toContain("the turn is yours");
    expect(body).not.toContain("@");
  });
});

describe("expire-checks-wait.ts", () => {
  const RUN = ["--repo", "o/r", "--number", "7"] as const;
  const postedComments = (r: { ghCalls: string[][] }) => r.ghCalls.filter((call) => call.includes("comment"));
  /** The labels the run put on and took off, read out of its `gh` calls. */
  const added = (r: { ghCalls: string[][] }) => addedLabels(r.ghCalls);
  const removed = (r: { ghCalls: string[][] }) => removedLabels(r.ghCalls);

  test("hands the node to a person: the two labels move together", () => {
    const r = runWithFakeGh(scriptPath("expire-checks-wait.ts"), [...RUN, "--why", "no-conclusion", "--ask", "900"], {
      rules: standingRules(thread([WAIT_ENDING])),
    });
    expect(r.status, r.stderr).toBe(0);
    expect(removed(r)).toContain("atomaton/in-progress");
    expect(added(r)).toContain("atomaton/waiting-for-person");
  });

  test("posts the notice, in words a person can act on", () => {
    const r = runWithFakeGh(scriptPath("expire-checks-wait.ts"), [...RUN, "--why", "not-armed", "--ask", "900"], {
      rules: standingRules(thread([WAIT_ENDING])),
    });
    expect(r.status, r.stderr).toBe(0);
    const call = postedComments(r)[0] ?? [];
    const text = call[call.indexOf("--body") + 1] ?? "";
    expect(text).toContain("could not be started");
    expect(text).toContain("the turn is yours");
    // The one identity the notice carries (#961): the head it was posted for, which
    // is what a later expiry of a different wait on the same head reads.
    expect(text).toContain("<!-- atomaton:expiry-head=abc1234 -->");
  });

  /**
   * The check that must not run: `ensureMergeableAtHandoff` would dispatch a validation
   * of the same wait whose verdict wrote the head's check as failing. The expiry now
   * reads the pull request and the checks itself (#961), so an absent `pr view` no
   * longer proves anything — what proves it is the dispatch the check would have made
   * on this fixture's failing check never happening.
   */
  test("does not run the hand-off check over the check its own verdict wrote as failing", () => {
    const expiring = runWithFakeGh(scriptPath("expire-checks-wait.ts"), [...RUN, "--why", "no-conclusion", "--ask", "900"], {
      rules: standingRules(thread([WAIT_ENDING])),
    });
    expect(expiring.ghCalls.some((call) => call.includes("workflow") && call.some((arg) => arg.includes("atomaton-validate-pr")))).toBe(false);
    expect(added(expiring)).toContain("atomaton/waiting-for-person");
  });

  /**
   * End to end, the way the workflow calls it: the validation reported run 4242, and the
   * expiry reads that run as it writes. The read happens here and not at the decision,
   * because what the notice may say depends on the run's state at the WRITE.
   */
  test("reads the run it was told about, and reports what that read said", () => {
    const r = runWithFakeGh(
      scriptPath("expire-checks-wait.ts"),
      [...RUN, "--why", "no-conclusion", "--ask", "900", "--ci-run", "4242"],
      {
        rules: [
          { match: ["actions/runs/4242"], stdout: JSON.stringify({ status: "queued", conclusion: null }) },
          ...standingRules(thread([WAIT_ENDING])),
        ],
      },
    );
    expect(r.status, r.stderr).toBe(0);
    const text = postedComments(r)[0]?.[postedComments(r)[0]!.indexOf("--body") + 1] ?? "";
    expect(text).toContain("`queued`");
    expect(text).toContain("https://github.com/o/r/actions/runs/4242");
    expect(text).not.toContain("in progress");
    const reads = r.ghCalls.filter((call) => call[0] === "api" && call.join(" ").includes("actions/runs/4242"));
    expect(reads.length, "one read, at the write").toBe(1);
  });

  test("refuses an unknown reason rather than guessing one", () => {
    const r = runWithFakeGh(scriptPath("expire-checks-wait.ts"), [...RUN, "--why", "later"], { rules: [OPEN_PR] });
    expect(r.status).toBe(2);
    expect(r.ghCalls).toEqual([]);
  });

  /**
   * #961, criterion 1: a newer dispatch after the wait was armed. The expiry's ceiling
   * arrived while the thread had already moved on — the marker a new dispatch posts is
   * newer than the wait's ending — so nothing is written: no notice, and no label move
   * that would stamp `waiting-for-person` under a run about to claim.
   */
  test("a newer dispatch stands the expiry down", () => {
    const r = runWithFakeGh(scriptPath("expire-checks-wait.ts"), [...RUN, "--why", "no-conclusion", "--ask", "900"], {
      rules: standingRules(thread([WAIT_ENDING, NEWER_DISPATCH])),
    });
    expect(r.status, r.stderr).toBe(0);
    expect(postedComments(r)).toEqual([]);
    expect([...added(r), ...removed(r)]).toEqual([]);
    expect(r.stderr).toContain("stands down");
  });

  /**
   * The same rule for a newer turn that also ended `awaiting-checks`: its own
   * `waiting` ending is newer than this wait's, so the hand-back would answer for a
   * wait that is not the one holding the node.
   */
  test("a newer turn's own wait stands the expiry down", () => {
    const r = runWithFakeGh(scriptPath("expire-checks-wait.ts"), [...RUN, "--why", "no-conclusion", "--ask", "900"], {
      rules: standingRules(thread([WAIT_ENDING, NEWER_WAITING])),
    });
    expect(r.status, r.stderr).toBe(0);
    expect(postedComments(r)).toEqual([]);
    expect([...added(r), ...removed(r)]).toEqual([]);
  });

  /**
   * #1040: the live ask. The wait's own run is claimed by a newer run — the same ask,
   * another run id — and that run is working on the node. The hand-back would tell a
   * person "nothing is running now" over a run that is, so it stands down: no notice,
   * no label move. #961's recurrence is exactly this case, read off the thread at the
   * moment the expiry decides.
   */
  test("a live claim on the wait's ask stands the expiry down before it says nothing is running", () => {
    const liveClaim = {
      id: 902,
      body: "<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:took=800 run=77 -->\nAtomaton: claimed this turn.",
    };
    const r = runWithFakeGh(scriptPath("expire-checks-wait.ts"), [...RUN, "--why", "no-conclusion", "--ask", "900"], {
      rules: standingRules(thread([WAIT_ENDING, liveClaim])),
    });
    expect(r.status, r.stderr).toBe(0);
    expect(postedComments(r)).toEqual([]);
    expect([...added(r), ...removed(r)]).toEqual([]);
    expect(r.stderr).toContain("newer claim");
  });

  /**
   * #961, hisho PR #45's third expiry: the required checks had already concluded
   * green when the notice posted. A verdict wrote them, and that verdict's flow owns
   * the hand-off — the notice would tell a person to look at checks that already have
   * their answer.
   */
  test("required checks already green stand the expiry down", () => {
    const r = runWithFakeGh(scriptPath("expire-checks-wait.ts"), [...RUN, "--why", "no-conclusion", "--ask", "900"], {
      rules: [thread([WAIT_ENDING]), PR_VIEW, BRANCH_RULES, checkRuns("success"), OPEN_PR],
    });
    expect(r.status, r.stderr).toBe(0);
    expect(postedComments(r)).toEqual([]);
    expect([...added(r), ...removed(r)]).toEqual([]);
    expect(r.stderr).toContain("concluded passing");
  });

  /**
   * The failing mirror this expiry's own `no-conclusion` verdict writes is NOT a
   * conclusion that stands it down: it is the state the expiry exists to follow up on,
   * and the hand-back proceeds over it.
   */
  test("the failing mirror its own verdict wrote does not stand the expiry down", () => {
    const r = runWithFakeGh(scriptPath("expire-checks-wait.ts"), [...RUN, "--why", "no-conclusion", "--ask", "900"], {
      rules: standingRules(thread([WAIT_ENDING])),
    });
    expect(r.status, r.stderr).toBe(0);
    expect(postedComments(r)).toHaveLength(1);
  });

  /**
   * A node that closed while the wait ran is nobody's turn to take: no notice — but
   * the turn labels still come off (#352), which is what the old behavior did with its
   * notice beside it.
   */
  test("a closed node takes the labels off and posts no notice", () => {
    // The state the label phase reads says closed too, so the release bends to the
    // strip and neither label goes on.
    const closedIssue: FakeGhRule = {
      match: ["api", "/issues/7"],
      stdout: '{"state":"closed","labels":[{"name":"atomaton/in-progress"}]}',
    };
    const r = runWithFakeGh(scriptPath("expire-checks-wait.ts"), [...RUN, "--why", "no-conclusion", "--ask", "900"], {
      rules: [thread([WAIT_ENDING]), CLOSED_PR_VIEW, ...LABEL_WRITES, closedIssue],
    });
    expect(r.status, r.stderr).toBe(0);
    expect(postedComments(r)).toEqual([]);
    expect(added(r)).toEqual([]);
    expect(removed(r)).toContain("atomaton/in-progress");
  });

  /**
   * The read-lag fallback: the `not-armed` expiry runs seconds after its own ending
   * was written, so an ask missing from the listing is the read being behind, not the
   * thread having moved — and the hand-back stands, the way it always did.
   */
  test("an ask the listing does not show yet leaves the hand-back standing", () => {
    const r = runWithFakeGh(scriptPath("expire-checks-wait.ts"), [...RUN, "--why", "not-armed", "--ask", "900"], {
      rules: standingRules(thread([])),
    });
    expect(r.status, r.stderr).toBe(0);
    expect(postedComments(r)).toHaveLength(1);
  });

  /**
   * A wait with no ask cannot be identified as the thread's newest word. A
   * `no-conclusion` expiry belongs to a validation whose dispatch carried none, and
   * nothing on the node says that wait is the outstanding one — so it stands down
   * rather than guessing.
   */
  test("an ask-less no-conclusion expiry stands down", () => {
    const r = runWithFakeGh(scriptPath("expire-checks-wait.ts"), [...RUN, "--why", "no-conclusion"], {
      rules: standingRules(thread([WAIT_ENDING])),
    });
    expect(r.status, r.stderr).toBe(0);
    expect(postedComments(r)).toEqual([]);
    expect([...added(r), ...removed(r)]).toEqual([]);
  });

  /**
   * The other ask-less corner is the runner's own `not-armed` path seconds after its
   * result comment was written: the absence there is read lag, and the hand-back
   * stands the way it did before #961.
   */
  test("an ask-less not-armed expiry hands back as before", () => {
    const r = runWithFakeGh(scriptPath("expire-checks-wait.ts"), [...RUN, "--why", "not-armed"], {
      rules: standingRules(thread([WAIT_ENDING])),
    });
    expect(r.status, r.stderr).toBe(0);
    expect(postedComments(r)).toHaveLength(1);
    // Read → judge → write (#1066): the head read is the notice's own and comes first,
    // and the thread read comes AFTER it — a thread read hoisted to the top of the script
    // would sit in front of the head, which is the one position this script can observe
    // (it makes one thread read). The notice follows the read it was decided on.
    const headRead = r.ghCalls.findIndex((call) => call[0] === "pr" && call[1] === "view");
    const threadRead = r.ghCalls.findIndex((call) => call.includes("--paginate") && call.join(" ").includes("/comments"));
    expect(headRead).toBeGreaterThanOrEqual(0);
    expect(threadRead).toBeGreaterThan(headRead);
    expect(threadReadPrecedes(r.ghCalls, (call) => call[0] === "issue" && call[1] === "comment")).toBe(true);
  });

  /**
   * #961 review, fix 1: the green-checks rule is a `no-conclusion` fact only. A
   * `not-armed` expiry belongs to a wait no validation ever ran for, so nothing
   * machinery-side stands behind a passing check — CI concluded on its own between
   * the readiness read and the expiry, which is the rest of that run — and the
   * hand-back is the state #937 exists to produce, not a state to strand.
   */
  test("a not-armed expiry hands back over green checks", () => {
    const r = runWithFakeGh(scriptPath("expire-checks-wait.ts"), [...RUN, "--why", "not-armed", "--ask", "900"], {
      rules: [thread([WAIT_ENDING]), PR_VIEW, BRANCH_RULES, checkRuns("success"), ...LABEL_WRITES, OPEN_PR],
    });
    expect(r.status, r.stderr).toBe(0);
    expect(postedComments(r)).toHaveLength(1);
    expect(added(r)).toContain("atomaton/waiting-for-person");
  });

  /**
   * #961, hisho PR #52's five notices: successive waits on one head each saw only
   * their own ask, so each expiry posted. A newer turn also ended `awaiting-checks`,
   * and when ITS wait expires the thread already carries the notice the first expiry
   * posted — for the same head. The notice now carries that head, and this expiry
   * stands down instead of posting again; the person was told.
   */
  test("a second expiry for a head the thread already has a notice for hands back without repeating the notice", () => {
    const firstNotice = {
      id: 950,
      body:
        "<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:expiry-head=abc1234 -->\n<!-- atomaton:ended=done answers=0 run=0 -->\nthe turn is yours",
    };
    const secondWait = { id: 960, body: "<!-- atomaton:ended=waiting answers=961 run=44 -->\nthe newer turn parked on its own wait" };
    const r = runWithFakeGh(scriptPath("expire-checks-wait.ts"), [...RUN, "--why", "no-conclusion", "--ask", "960"], {
      rules: standingRules(thread([WAIT_ENDING, firstNotice, secondWait])),
    });
    expect(r.status, r.stderr).toBe(0);
    // The hand-back still happens — the turn cannot stay parked on a `waiting`
    // ending nothing will answer — but what posts is the record, not the notice.
    const record = postedComments(r);
    expect(record).toHaveLength(1);
    const text = record[0]![record[0]!.indexOf("--body") + 1] ?? "";
    expect(text).toContain("<!-- atomaton:expiry-head=abc1234 -->");
    expect(text).toContain("<!-- atomaton:ended=done");
    expect(text).not.toContain("the turn is yours");
    expect(added(r)).toContain("atomaton/waiting-for-person");
    expect(r.stderr).toContain("already has its expiry notice");
  });

  /**
   * The record keeps the dedupe alive: it carries the head, so a THIRD expiry for the
   * same head finds a notice-or-record again and repeats none of the prose — the full
   * notice never comes back.
   */
  test("a third expiry for the same head repeats no prose either", () => {
    const notice = {
      id: 950,
      body:
        "<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:expiry-head=abc1234 -->\n<!-- atomaton:ended=done answers=0 run=0 -->\nthe turn is yours",
    };
    const record = {
      id: 960,
      body:
        "<!-- atomaton:expiry-head=abc1234 -->\n<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:ended=done answers=0 run=0 -->\nclosing record",
    };
    const thirdWait = { id: 970, body: "<!-- atomaton:ended=waiting answers=971 run=45 -->\nthe third turn parked on its own wait" };
    const r = runWithFakeGh(scriptPath("expire-checks-wait.ts"), [...RUN, "--why", "no-conclusion", "--ask", "970"], {
      rules: standingRules(thread([WAIT_ENDING, notice, record, thirdWait])),
    });
    expect(r.status, r.stderr).toBe(0);
    const posted = postedComments(r);
    expect(posted).toHaveLength(1);
    const text = posted[0]![posted[0]!.indexOf("--body") + 1] ?? "";
    expect(text).not.toContain("the turn is yours");
    expect(added(r)).toContain("atomaton/waiting-for-person");
  });

  /**
   * The ask-less `not-armed` corner of the same hole: it has no ask to judge the
   * thread's newest word by, so only the head's notice can bound it — and the head is
   * on the thread regardless of the ask. The hand-back itself still happens.
   */
  test("an ask-less not-armed expiry hands back without repeating the notice", () => {
    const firstNotice = {
      id: 950,
      body:
        "<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:expiry-head=abc1234 -->\n<!-- atomaton:ended=done answers=0 run=0 -->\nthe turn is yours",
    };
    const r = runWithFakeGh(scriptPath("expire-checks-wait.ts"), [...RUN, "--why", "not-armed"], {
      rules: standingRules(thread([WAIT_ENDING, firstNotice])),
    });
    expect(r.status, r.stderr).toBe(0);
    const record = postedComments(r);
    expect(record).toHaveLength(1);
    const text = record[0]![record[0]!.indexOf("--body") + 1] ?? "";
    expect(text).toContain("<!-- atomaton:expiry-head=abc1234 -->");
    expect(text).not.toContain("the turn is yours");
    expect(added(r)).toContain("atomaton/waiting-for-person");
  });

  /**
   * The contrast that keeps the dedupe from silencing a question the person has not
   * been asked: the head on the thread's notice is an OLDER commit's, a push changed
   * the head since, and this wait is about the new one. The SHA is what the rule
   * compares, so the notice for the older commit never stands this one down.
   */
  test("a notice for an older head does not stand a new head's expiry down", () => {
    const olderNotice = {
      id: 950,
      body:
        "<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:expiry-head=0001111 -->\n<!-- atomaton:ended=done answers=0 run=0 -->\nthe turn is yours",
    };
    const r = runWithFakeGh(scriptPath("expire-checks-wait.ts"), [...RUN, "--why", "no-conclusion", "--ask", "900"], {
      rules: standingRules(thread([olderNotice, WAIT_ENDING])),
    });
    expect(r.status, r.stderr).toBe(0);
    expect(postedComments(r)).toHaveLength(1);
  });
});

/**
 * #967: a person's command taken down while the node was parked is gone from the
 * thread, and the hand-back that ends the park is the moment to say so. Without the
 * sentence the author reads "the turn is yours" over a command they believe is queued
 * and waiting — the chain hisho PR #52 ran on, a guard notice saying wait and a later
 * notice saying the turn was theirs with the command between the two already deleted.
 */
describe("the hand-back's acknowledgment of a take-down during the wait (#967)", () => {
  test("says the removed command is not queued: it was taken down, and re-posting is the way", () => {
    const body = checksWaitExpiredNotice({
      notify: "octocat",
      why: "not-armed",
      number: 7,
      repo: "o/r",
      takenDown: { author: "octocat" },
    });
    expect(body).toContain("Your comment written during the wait was taken down");
    expect(body).toContain("Comment again if you still want that run");
  });

  test("addresses the removed command's author when the hand-back went to somebody else", () => {
    const body = checksWaitExpiredNotice({ notify: "octocat", why: "not-armed", number: 7, repo: "o/r", takenDown: { author: "mocha" } });
    expect(body).toContain("@mocha — the comment you wrote during the wait was taken down");
  });

  test("nothing taken down, nothing said", () => {
    expect(checksWaitExpiredNotice({ notify: "octocat", why: "not-armed", number: 7, repo: "o/r" })).not.toContain("taken down");
  });

  /**
   * End to end, through the thread read: a guard notice quoting the removed command,
   * written after the `waiting` ending the expiry ends, with nothing from the person
   * after it. The comments rule is listed first because `/issues/7` matches it too.
   */
  test("acknowledges a command the guard took down during the park the expiry ends", () => {
    const comments = [
      { id: 3, body: "<!-- atomaton:ended=waiting answers=2 run=1 -->", user: { type: "Bot" }, created_at: "2026-01-01T00:00:00Z" },
      {
        id: 4,
        body: [
          "<!-- atomaton:llm-context=exclude -->",
          "<!-- atomaton:quotes=2 -->",
          "@mocha Your comment was removed because this node's agent parked the turn on the agents working under it, and the ball comes back when they finish and the parent resumes. Nothing here reaches anyone before then, so please comment again once the parent has picked the work back up.",
        ].join("\n"),
        user: { type: "Bot" },
        created_at: "2026-01-01T00:01:00Z",
      },
    ];
    const r = runWithFakeGh(scriptPath("expire-checks-wait.ts"), ["--repo", "o/r", "--number", "7", "--why", "not-armed"], {
      rules: [{ match: ["api", "repos/o/r/issues/7/comments"], stdout: JSON.stringify(comments) }, ...LABEL_WRITES, OPEN_PR],
    });
    expect(r.status, r.stderr).toBe(0);
    const call = r.ghCalls.find((c) => c.includes("comment")) ?? [];
    const text = call[call.indexOf("--body") + 1] ?? "";
    expect(text).toContain("@mocha — the comment you wrote during the wait was taken down");
    expect(text).toContain("Comment again if you still want that run");
  });
});
