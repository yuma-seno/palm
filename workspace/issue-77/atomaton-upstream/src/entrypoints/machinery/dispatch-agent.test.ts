import { describe, expect, test } from "bun:test";
import { rmSync } from "node:fs";
import { endingWalkReaders } from "../../adapters/github/thread.ts";
import { handoverOf } from "../../domain/work/handover.ts";
import { makeConfigDir, runWithFakeGh, scriptPath, threadReadPrecedes, type FakeGhRule } from "./testing/harness.ts";
import { addedLabels, isLabelAdd, removedLabels } from "./testing/label-writes.ts";

/** The target's state, which `dispatchRunner` reads before starting anything. */
// `labels` is answered because the label move reads the node back after its edit and
// judges it against what the node wears (#1125): a body with no `labels` array is one
// the fake cannot apply those edits to, so the read-back would show neither label and
// the move would fail.
const open = { match: ["api", "issues"], stdout: JSON.stringify({ state: "open", labels: [] }) };
/** Closed, and still wearing the label its last run claimed — the shape #348's merge left. */
const closed = {
  match: ["api", "issues"],
  stdout: JSON.stringify({ state: "closed", labels: [{ name: "atomaton/in-progress" }] }),
};

/**
 * The dispatch marker, and the thread read that follows it.
 *
 * `dispatchRunner` posts the marker first so the ordering check has something to be
 * ordered against, then reads the comments. The read must SHOW the marker (id 555):
 * that is the freshness probe -- if the dispatch's own write is visible, the read has
 * caught up, and the ordering check can be trusted. A read that omits it is retried
 * with backoff and then refused as `unconfirmed`.
 *
 * Listed BEFORE the state rule, because the fake takes the first match and the state
 * rule's `["api", "issues"]` is a substring of these paths too.
 */
const marker = { match: ["api", "issues/12/comments", "POST"], stdout: "555" };
const noRequest = { match: ["api", "issues/12/comments"], stdout: JSON.stringify([{ id: 555, body: "<!-- atomaton:dispatch=reviewer -->", user: { type: "Bot" } }]) };
const openTarget = [marker, noRequest, open];

function run(args: string[], rules: FakeGhRule[]) {
  const configDir = makeConfigDir({});
  try {
    return runWithFakeGh(scriptPath("dispatch-agent.ts"), args, { cwd: configDir, rules });
  } finally {
    rmSync(configDir, { recursive: true, force: true });
  }
}

const HANDOFF = ["--agent", "reviewer", "--number", "12", "--type", "pr", "--context", "the engineer handed off"];

/**
 * The two workflow steps this replaces wrote their own `gh workflow run
 * atomaton-runner.yml` in bash, so neither refused a closed target nor wrote an
 * ops-log entry — the guarantees `adapters/actions/dispatch.ts` exists to make unforgettable,
 * missing from the busiest hand-off in the system.
 */
describe("dispatch-agent.ts", () => {
  test("an open target is dispatched, with every field the runner takes", () => {
    const r = run(HANDOFF, [...openTarget, { match: ["workflow", "run"] }]);
    expect(r.status).toBe(0);

    const dispatch = r.ghCalls.find((call) => call[0] === "workflow") ?? [];
    expect(dispatch).toContain("atomaton-runner.yml");
    expect(dispatch.join(" ")).toContain("agent=reviewer");
    expect(dispatch.join(" ")).toContain("number=12");
    expect(dispatch.join(" ")).toContain("type=pr");
    // Sent on every path, so the input never defaults in one place and is absent in
    // another. The bash this replaces sent it on no path at all.
    expect(dispatch.join(" ")).toContain("reload_count=0");
  });

  /**
   * A dispatch with no `--repo` (the runner's own hand-off step passes none) must read
   * the thread through the `{owner}/{repo}` placeholder, the same way it POSTS the
   * marker. It used to read `repos//issues/12/comments` -- an empty segment -- and get
   * `404`, which `dispatchRunner` reported as `refused-outstanding`: a benign-looking
   * "the node already had an agent asked for it" while no run started. The two paths
   * must use one repository spelling.
   */
  test("reads the thread through the placeholder when no --repo is given", () => {
    const r = run(HANDOFF, [...openTarget, { match: ["workflow", "run"] }]);
    expect(r.status).toBe(0);

    const reads = r.ghCalls.filter((call) => call.join(" ").includes("issues/12/comments") && call.includes("--paginate"));
    expect(reads.length).toBeGreaterThan(0);
    for (const read of reads) {
      // `{owner}/{repo}`, not an empty segment. `gh` fills the placeholder from the
      // checkout; `//` is what `gh` answered 404 to.
      expect(read.join(" ")).toContain("repos/{owner}/{repo}/issues/12/comments");
      expect(read.join(" ")).not.toContain("repos//issues");
    }
  });

  /**
   * A node holds one turn. A request that came before this dispatch — a person's
   * command, or a marker from a dispatch that already went out — means nobody has
   * taken it up, so this would be a second run on a node that already has one.
   */
  test("a request already outstanding is refused, and the marker is removed", () => {
    const r = run(HANDOFF, [
      marker,
      { match: ["api", "issues/12/comments"], stdout: JSON.stringify([{ id: 555, body: "<!-- atomaton:dispatch=reviewer -->", user: { type: "Bot" } }, { id: 1, body: "/engineer" }]) },
      open,
      { match: ["api", "DELETE"] },
      { match: ["workflow", "run"] },
    ]);
    expect(r.status).toBe(0);
    expect(r.ghCalls.some((call) => call[0] === "workflow")).toBe(false);
    // The marker was the second one, so it is removed rather than left saying two
    // agents were asked for.
    expect(r.ghCalls.some((call) => call.includes("DELETE") && call.join(" ").includes("comments/555"))).toBe(true);
  });

  /**
   * #827: an atomaton was dispatched onto an issue closed eighteen seconds
   * earlier, ran for five minutes and opened a pull request nobody was waiting for.
   * The step this replaces would still do that.
   */
  test("a closed target is refused, and the refusal is not a failure", () => {
    const r = run(HANDOFF, [closed, { match: ["issue", "comment"] }, { match: ["workflow", "run"] }]);

    expect(r.ghCalls.some((call) => call[0] === "workflow")).toBe(false);
    // Zero, deliberately: nothing is running and a person has been told on the target
    // itself. Failing the step would report a refusal as a broken workflow.
    expect(r.status).toBe(0);
    const notice = r.ghCalls.find((call) => call[0] === "issue" && call[1] === "comment") ?? [];
    expect(notice.join(" ")).toContain("was not started");
    // No chain identity, no ending: this caller's thread is not held open by the
    // promise the refusal withdraws, so the notice stays the plain escalation.
    expect(notice.join(" ")).not.toContain("atomaton:ended=");
  });

  /**
   * #194: a hand-off is a PROMISE, and the refusal breaks it. The thread's newest word
   * would stay "a hand-off" — read by `runInFlight` as a run working or coming, forever
   * — so the refusal writes the ending itself, answering the ask the successor was to
   * claim with this run's id on it.
   */
  test("a refused hand-off writes the refused ending and releases the node", () => {
    const r = run(
      [...HANDOFF, "--ask", "900", "--run-id", "42"],
      [closed, { match: ["issue", "comment"] }, { match: ["api", "labels"] }, { match: ["label"] }, { match: ["workflow", "run"] }],
    );

    expect(r.status).toBe(0);
    const notice = r.ghCalls.find((call) => call[0] === "issue" && call[1] === "comment") ?? [];
    expect(notice.join(" ")).toContain("<!-- atomaton:ended=refused answers=900 run=42 -->");
    expect(notice.join(" ")).toContain("llm-context=exclude");
    expect(notice.join(" ")).toContain("was not started");
    // The turn came back to a person — but the target is CLOSED, so the labels
    // take the #352 branch: the in-progress the closed node still wore comes off,
    // and the waiting-for-person label does NOT go on. A closed node is not
    // waiting for anybody; stamping it was the defect #352 is about.
    expect(removedLabels(r.ghCalls)).toContain("atomaton/in-progress");
    expect(addedLabels(r.ghCalls)).not.toContain("atomaton/waiting-for-person");
  });

  /** Nothing is running and nothing will retry, which is what a failing step is for. */
  test("a dispatch GitHub rejects fails the step", () => {
    const r = run(HANDOFF, [...openTarget, { match: ["workflow", "run"], code: 1, stdout: "refused" }]);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("::error::");
  });

  /**
   * #194: GitHub rejecting the call is the third way the hand-off's promise breaks,
   * and the one that also leaves a phantom — the marker it posted, an ask nothing will
   * ever claim. The chain-over treatment takes the marker back down, settles the handover
   * and releases the node; the step still fails, because the fault is real.
   *
   * #938 changed the record, not the treatment: the settlement is the `wrapped-up`
   * handover record (#847) rather than an `ended=refused` ending, because no run took the
   * turn and the turn's vocabulary is for turns somebody took. It also put the cause on
   * the thread: #914's notice said only that GitHub had refused, and the person who
   * recovered it by hand could not tell a permission from a throttle.
   */
  test("a rejected dispatch takes its marker back and settles the handover with the cause", () => {
    const r = run([...HANDOFF, "--ask", "900", "--run-id", "42"], [
      marker,
      // The listing reads, in order: the marker's ordering check, then the handover
      // settlement's read — both before the record exists — then the label phase's
      // judgment (#998), which must see the record as the thread's newest event to let
      // the labels move.
      { match: ["api", "issues/12/comments", "--paginate"], attempt: 1, stdout: JSON.stringify([{ id: 555, body: "<!-- atomaton:dispatch=reviewer -->", user: { type: "Bot" } }]) },
      { match: ["api", "issues/12/comments", "--paginate"], attempt: 2, stdout: JSON.stringify([{ id: 555, body: "<!-- atomaton:dispatch=reviewer -->", user: { type: "Bot" } }]) },
      {
        match: ["api", "issues/12/comments", "--paginate"],
        attempt: 3,
        stdout: JSON.stringify([
          { id: 555, body: "<!-- atomaton:dispatch=reviewer -->", user: { type: "Bot" } },
          { id: 777, body: "<!-- atomaton:handover=wrapped-up ask=900 run=42 -->\nAtomaton: the handover never completed.", user: { type: "Bot" } },
        ]),
      },
      open,
      { match: ["label"] },
      { match: ["workflow", "run"], code: 1, stdout: "HTTP 403: Resource not accessible by integration" },
    ]);

    expect(r.status).toBe(1);
    expect(r.ghCalls.some((call) => call.includes("DELETE") && call.join(" ").includes("comments/555"))).toBe(true);
    const notice = r.ghCalls.find((call) => call[0] === "issue" && call[1] === "comment") ?? [];
    expect(notice.join(" ")).toContain("<!-- atomaton:handover=wrapped-up ask=900 run=42 -->");
    expect(notice.join(" ")).toContain("GitHub rejected the dispatch call");
    expect(notice.join(" ")).toContain("> HTTP 403: Resource not accessible by integration");
    // One attempt, so nothing tells the person it was retried — and no ending, because
    // no turn was taken.
    expect(notice.join(" ")).not.toContain("tried");
    expect(notice.join(" ")).not.toContain("atomaton:ended=");
    // The turn still moves back to a person: the labels are the one write the refused
    // dispatch does not take back.
    expect(addedLabels(r.ghCalls)).toContain("atomaton/waiting-for-person");
  });

  /**
   * The bound, and what happens at the end of it (#938).
   *
   * #914's failure: a dispatch after a green validation was refused, nothing retried it,
   * and the person recovered it by hand 80 minutes later. A refusal that clears — a rate
   * limit, a 5xx — is tried again within the bound, and only a dispatch that is STILL
   * refused after that settles the handover and tells somebody.
   */
  test("a rate limit is retried until the dispatch takes, and nothing is posted", () => {
    const r = run([...HANDOFF, "--ask", "900", "--run-id", "42"], [
      ...openTarget,
      { match: ["label"] },
      { match: ["workflow", "run"], attempt: 1, code: 1, stdout: "HTTP 429: Too Many Requests" },
      { match: ["workflow", "run"], stdout: "" },
    ]);

    expect(r.status).toBe(0);
    expect(r.ghCalls.filter((call) => call[0] === "workflow")).toHaveLength(2);
    expect(r.ghCalls.some((call) => call[0] === "issue" && call[1] === "comment")).toBe(false);
  });

  test("a refusal that outlasts the bound settles the handover and says how many tries", () => {
    const r = run([...HANDOFF, "--ask", "900", "--run-id", "42"], [
      marker,
      // The listing reads, as above: the ordering check and the settlement before the
      // record exists, then the judgment's read with the record newest.
      { match: ["api", "issues/12/comments", "--paginate"], attempt: 1, stdout: JSON.stringify([{ id: 555, body: "<!-- atomaton:dispatch=reviewer -->", user: { type: "Bot" } }]) },
      { match: ["api", "issues/12/comments", "--paginate"], attempt: 2, stdout: JSON.stringify([{ id: 555, body: "<!-- atomaton:dispatch=reviewer -->", user: { type: "Bot" } }]) },
      {
        match: ["api", "issues/12/comments", "--paginate"],
        attempt: 3,
        stdout: JSON.stringify([
          { id: 555, body: "<!-- atomaton:dispatch=reviewer -->", user: { type: "Bot" } },
          { id: 777, body: "<!-- atomaton:handover=wrapped-up ask=900 run=42 -->\nAtomaton: the handover never completed.", user: { type: "Bot" } },
        ]),
      },
      // And every read after it, which is what a 5xx costs: the notice reads the thread
      // itself (#1052 — a lost answer cannot say "nothing is running" without it), and the
      // label move judges the handover on its own read. The three above are the reads with
      // a pinned answer; this is the one every read after them needs.
      {
        match: ["api", "issues/12/comments", "--paginate"],
        stdout: JSON.stringify([
          { id: 555, body: "<!-- atomaton:dispatch=reviewer -->", user: { type: "Bot" } },
          { id: 777, body: "<!-- atomaton:handover=wrapped-up ask=900 run=42 -->\nAtomaton: the handover never completed.", user: { type: "Bot" } },
        ]),
      },
      open,
      { match: ["label"] },
      { match: ["workflow", "run"], code: 1, stdout: "HTTP 503: Service Unavailable" },
    ]);

    // The step still fails, and for the same reason as before: nothing was handed over.
    expect(r.status).toBe(1);
    expect(r.ghCalls.filter((call) => call[0] === "workflow")).toHaveLength(3);
    const notice = r.ghCalls.find((call) => call[0] === "issue" && call[1] === "comment") ?? [];
    expect(notice.join(" ")).toContain("<!-- atomaton:handover=wrapped-up ask=900 run=42 -->");
    expect(notice.join(" ")).toContain("tried 3 times");
    expect(notice.join(" ")).toContain("> HTTP 503: Service Unavailable");
    // And the thread's own reader agrees about whose the ball is: a handover that did not
    // complete, so a person's — not a turn a run finished (#847, #938).
    const body = notice[notice.indexOf("--body") + 1] ?? "";
    expect(handoverOf([body], endingWalkReaders, 900)).toEqual({ state: "wrapped-up", ask: 900, run: 42 });
  });

  /**
   * The name usually comes from another agent's output. The step this replaces
   * checked it against a copy of `AGENT_NAME_PATTERN` spliced into bash; the check
   * moved here so there is one of it.
   */
  describe("what it refuses to dispatch", () => {
    const cases: [string, string[]][] = [
      ["a name that is not an agent name", ["--agent", "Reviewer!", "--number", "1", "--type", "pr", "--context", "x"]],
      ["a type that is neither issue nor pr", ["--agent", "reviewer", "--number", "1", "--type", "branch", "--context", "x"]],
      ["a number that is not one", ["--agent", "reviewer", "--number", "zero", "--type", "pr", "--context", "x"]],
      ["no context for a person to read", ["--agent", "reviewer", "--number", "1", "--type", "pr"]],
    ];

    for (const [name, args] of cases) {
      test(name, () => {
        const r = run(args, [open, { match: ["workflow", "run"] }]);
        expect(r.status).toBe(1);
        expect(r.stderr).toContain("::error::");
        expect(r.ghCalls.some((call) => call[0] === "workflow")).toBe(false);
      });
    }
  });
});

/**
 * #1230: a verdict that named the next agent, and started nobody.
 *
 * The validation's dispatch used to reach `dispatchRunner` with an empty `ask` whenever
 * the request lived on the pull request's own body — which is every pull request
 * `create_pr` opens with a `/<agent>` line and no comment to name it. The answer was
 * `superseded`: one line in the workflow log, exit 0, and the machinery's hold left
 * standing on the pull request, so the guard went on removing every comment a person
 * wrote there for a run that was not coming. Both halves are asserted here — the red
 * step, and the hold coming down.
 */
describe("a verdict that started nobody (#1230)", () => {
  const HOLD = {
    id: 90,
    body: "<!-- atomaton:hold=validation -->\nAtomaton: CI is running on this pull request; the result routes what happens next.",
    user: { type: "Bot" },
  };
  const body = (text: string): FakeGhRule => ({ match: ["api", "repos/owner/repo/issues/12", "--jq"], stdout: text });
  const comments = (list: unknown[]): FakeGhRule => ({
    match: ["api", "repos/owner/repo/issues/12/comments"],
    stdout: JSON.stringify(list),
  });
  const removed = (calls: string[][]): boolean =>
    calls.some((call) => call.includes("DELETE") && call.join(" ").includes("issues/comments/90"));
  const VERDICT = [
    "--agent", "reviewer",
    "--number", "12",
    "--type", "pr",
    "--repo", "owner/repo",
    "--context", "validation of #12 finished: CI passed",
    "--verdict-passed", "true",
  ];

  test("a request the thread has moved past fails the step, and the hold comes down", () => {
    const r = run([...VERDICT, "--claim-kind", "body"], [
      // Before `open`: its `["api", "issues"]` is a substring of every path here.
      { match: ["api", "--method", "DELETE"], stdout: "" },
      body("/reviewer"),
      comments([{ id: 9, body: "/engineer", user: { type: "User" } }, HOLD]),
      open,
      { match: ["workflow", "run"] },
    ]);

    expect(r.status).toBe(1);
    expect(r.ghCalls.some((call) => call[0] === "workflow")).toBe(false);
    expect(removed(r.ghCalls)).toBe(true);
    expect(r.stderr).toContain("no run was started (superseded)");
  });

  test("a body that no longer asks for the agent posts the notice, fails the step, and drops the hold", () => {
    const r = run([...VERDICT, "--claim-kind", "body"], [
      { match: ["api", "--method", "DELETE"], stdout: "" },
      body("/engineer"),
      comments([HOLD]),
      open,
      { match: ["issue", "comment"], stdout: "" },
      { match: ["workflow", "run"] },
    ]);

    expect(r.status).toBe(1);
    expect(r.ghCalls.some((call) => call[0] === "workflow")).toBe(false);
    expect(removed(r.ghCalls)).toBe(true);
    const notice = r.ghCalls.find((call) => call[0] === "issue" && call[1] === "comment") ?? [];
    expect(notice.join(" ")).toContain("could not be identified");
  });

  test("the same dispatch goes out when the body still asks for that agent", () => {
    const r = run([...VERDICT, "--claim-kind", "body"], [
      body("/reviewer"),
      comments([HOLD]),
      open,
      { match: ["workflow", "run"] },
    ]);

    expect(r.status).toBe(0);
    const dispatch = r.ghCalls.find((call) => call[0] === "workflow") ?? [];
    expect(dispatch.join(" ")).toContain("agent=reviewer");
    // No id to claim: the run mints its own marker at claim time (#636).
    expect(dispatch.join(" ")).toContain("--field ask= ");
    expect(removed(r.ghCalls)).toBe(false);
  });

  test("a claim that names no request is refused as unusable arguments", () => {
    const r = run([...VERDICT, "--claim-kind", "comment", "--claim-id", "0"], [open, { match: ["workflow", "run"] }]);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("--claim-id must be the comment's id");
    expect(r.ghCalls.some((call) => call[0] === "workflow")).toBe(false);
  });
});

/**
 * #998: the refusal's LABEL move is a handover of its own — `unconfirmed` and
 * `failed` both say "nobody is coming" on a thread whose newest word may say
 * otherwise. Both pass `handbackStands` first, anchored on the refusal's own record
 * (`ended=refused`, or the `wrapped-up` settlement a rejected dispatch writes), and a
 * stand-down moves no labels. `refused-closed` is the documented exception: its label
 * move is the #352 bend (both labels off a closed target), not a handover to a person.
 */
describe("dispatch-agent.ts and the handover judgment (#998)", () => {
  /**
   * `judgmentListing` is what the thread reads answer AFTER the poll found the record —
   * the judgment's own read (#1066), which a test can give content the poll never saw.
   */
  function runWithRecordRules(
    args: string[],
    listingReads: number,
    recordListing: unknown[],
    extra: FakeGhRule[],
    preListing: unknown = [markerComment(555, "reviewer")],
    judgmentListing: unknown = recordListing,
  ) {
    const configDir = makeConfigDir({});
    try {
      return runWithFakeGh(scriptPath("dispatch-agent.ts"), args, {
        cwd: configDir,
        rules: [
          marker,
          // The dispatch's own listing reads (the marker's ordering check, the
          // settlement's read) never see the record; the label phase's judgment is
          // the `listingReads`-th read, and the ones after it answer the same.
          ...Array.from({ length: listingReads }, (_, i) => ({
            match: ["api", "issues/12/comments", "--paginate"],
            attempt: i + 1,
            stdout: JSON.stringify(preListing),
          })),
          {
            match: ["api", "issues/12/comments", "--paginate"],
            attempt: listingReads + 1,
            stdout: JSON.stringify(recordListing),
          },
          { match: ["api", "issues/12/comments", "--paginate"], stdout: JSON.stringify(judgmentListing) },
          // The guard is on: with `open` (which carries no labels), the label phase
          // would skip the removal instead of showing both halves of the move.
          { match: ["api", "issues"], stdout: '{"state":"open","labels":[{"name":"atomaton/in-progress"}]}' },
          ...extra,
        ],
      });
    } finally {
      rmSync(configDir, { recursive: true, force: true });
    }
  }

  const markerComment = (id: number, agent: string) => ({
    id,
    body: `<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:dispatch=${agent} -->\nAtomaton: \`${agent}\` starting on this issue.`,
    user: { type: "Bot" },
  });
  const record = { id: 777, body: "<!-- atomaton:handover=wrapped-up ask=900 run=42 -->\nAtomaton: the handover never completed.", user: { type: "Bot" } };
  const FAILED = { match: ["workflow", "run"], code: 1, stdout: "HTTP 403: Resource not accessible by integration" };

  test("a run that claimed the ask after the record stands the label move down (#1040's corner)", () => {
    const r = runWithRecordRules([...HANDOFF, "--ask", "900", "--run-id", "42"], 2, [
      markerComment(555, "reviewer"),
      record,
      // A separate claim beside the hand-off's ask (#285): another run took the turn
      // over while the dispatch was being refused. A claim is not a turn event, so the
      // newest-event rule cannot see it — the judgment's claim scan is what does.
      { id: 881, body: "<!-- atomaton:took=900 run=99 -->", user: { type: "Bot" } },
    ], [FAILED, { match: ["label"] }]);
    expect(r.status).toBe(1);
    expect(r.ghCalls.some((call) => call[0] === "issue" && call[1] === "edit")).toBe(false);
    expect(r.stderr).toContain("stands down");
    expect(r.stderr).toContain("a newer claim holds the turn");
  });

  test("a newer dispatch on the thread stands the label move down", () => {
    const r = runWithRecordRules([...HANDOFF, "--ask", "900", "--run-id", "42"], 2, [
      markerComment(555, "reviewer"),
      record,
      markerComment(880, "engineer"),
    ], [FAILED, { match: ["label"] }]);
    expect(r.status).toBe(1);
    expect(r.ghCalls.some((call) => call[0] === "issue" && call[1] === "edit")).toBe(false);
    expect(r.stderr).toContain("the thread's newest turn event is newer than this handover's own word");
  });

  /**
   * The ask was claimed before the dispatch failed, so the settlement records nothing
   * ("taken") and no notice goes out. No record on the thread means no anchor — and
   * the judgment's answer to an anchor that names nothing is the stand-down, which is
   * the correct one here: a run is working, and "the turn came back" would be false.
   */
  test("a refusal that wrote no record stands the label move down", () => {
    const r = runWithRecordRules([...HANDOFF, "--ask", "900", "--run-id", "42"], 2, [
      markerComment(555, "reviewer"),
      { id: 881, body: "<!-- atomaton:took=900 run=99 -->", user: { type: "Bot" } },
    ], [FAILED, { match: ["label"] }]);
    expect(r.status).toBe(1);
    expect(r.ghCalls.some((call) => call[0] === "issue" && call[1] === "edit")).toBe(false);
    expect(r.stderr).toContain("stands down");
  });

  /**
   * The marker never became visible, so the dispatch was never started and the
   * refusal is recorded with `ended=refused` — but the dispatch may still have
   * happened, which is the corner the judgment exists for: the labels move only when
   * the record is still the thread's newest word.
   */
  const UNCONFIRMED = [...HANDOFF, "--ask", "900", "--run-id", "42"];

  test(
    "an unconfirmed dispatch whose record is the newest word moves the labels",
    () => {
    const r = runWithRecordRules(UNCONFIRMED, 6, [
      markerComment(555, "reviewer"),
      {
        id: 777,
        body: "<!-- atomaton:ended=refused answers=900 run=42 -->\n<!-- atomaton:llm-context=exclude -->\nAtomaton: the dispatch marker never became visible, so reviewer was not started.",
        user: { type: "Bot" },
      },
    ], [{ match: ["label"] }], []);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("never became visible");
    // Read → judge → write (#1066): the poll's `listingReads` reads, the read that
    // confirms the record, and then the judgment's own — the label move follows the LAST
    // one. The count is what a reused listing cannot produce: judged on the poll's
    // listing, the newer word in the test below would never be seen.
    const threadReads = r.ghCalls.filter((call) => call.includes("--paginate") && call.join(" ").includes("/comments"));
    expect(threadReads).toHaveLength(8);
    expect(threadReadPrecedes(r.ghCalls, isLabelAdd)).toBe(true);
    expect(removedLabels(r.ghCalls)).toContain("atomaton/in-progress");
    expect(addedLabels(r.ghCalls)).toContain("atomaton/waiting-for-person");
    },
    20_000,
  );

  test(
    "a word that lands between the poll and the judgment stands the label move down",
    () => {
      // The poll reads until the record shows; the judgment reads the thread again
      // (#1066), and the SECOND read is the one it decides on. A newer dispatch landed
      // after the record: judged on the poll's listing the labels would move, and the
      // person would be handed a turn the newer dispatch already took.
      const r = runWithRecordRules(
        UNCONFIRMED,
        6,
        [markerComment(555, "reviewer"), record],
        [{ match: ["label"] }],
        undefined,
        [markerComment(555, "reviewer"), record, markerComment(881, "engineer")],
      );
      expect(r.status).toBe(1);
      expect(r.ghCalls.some((call) => call[0] === "issue" && call[1] === "edit")).toBe(false);
      expect(r.stderr).toContain("stands down");
    },
    20_000,
  );

  test(
    "an unconfirmed dispatch with a newer claim on the ask moves nothing",
    () => {
    const r = runWithRecordRules(UNCONFIRMED, 6, [
      markerComment(555, "reviewer"),
      {
        id: 777,
        body: "<!-- atomaton:ended=refused answers=900 run=42 -->\n<!-- atomaton:llm-context=exclude -->\nAtomaton: the dispatch marker never became visible, so reviewer was not started.",
        user: { type: "Bot" },
      },
      { id: 881, body: "<!-- atomaton:took=900 run=99 -->", user: { type: "Bot" } },
    ], [{ match: ["label"] }], []);
    expect(r.status).toBe(1);
    expect(r.ghCalls.some((call) => call[0] === "issue" && call[1] === "edit")).toBe(false);
    expect(r.stderr).toContain("stands down");
    },
    20_000,
  );
});
