import { describe, expect, test } from "bun:test";
import { rmSync } from "node:fs";
import { addedLabels, isLabelAdd, removedLabels } from "./testing/label-writes.ts";
import { makeConfigDir, runWithFakeGh, scriptPath, threadReadPrecedes, type FakeGhRule } from "./testing/harness.ts";

/**
 * The two labels are complements, and every call moves BOTH (#223): a run takes the
 * turn (`running`), the turn hands back (`with-person`), or the node closed and
 * neither is true any more (`closed`, #352). A caller that moved one without the
 * other would leave a node wearing both or neither, and neither state is readable
 * on the page.
 *
 * The state read (#352) is answered by the first rule in each set; a set without
 * one reads nothing, and `applyTurnLabels` keeps the phase it was given — the
 * pre-#352 behavior — which is its own test further down.
 */

/** The state read `applyTurnLabels` makes, answered open with both labels on. */
const stateOpen = {
  match: ["repos/{owner}/{repo}/issues/42"],
  notMatch: ["labels"],
  stdout: JSON.stringify({
    state: "open",
    labels: [{ name: "atomaton/in-progress" }, { name: "atomaton/waiting-for-person" }],
  }),
};
/** The same read, answered closed; the node wears in-progress and not the person's label. */
const stateClosed = {
  match: ["repos/{owner}/{repo}/issues/42"],
  notMatch: ["labels"],
  stdout: JSON.stringify({ state: "closed", labels: [{ name: "atomaton/in-progress" }] }),
};
/** The read answered open with nothing on — a node whose labels already went somewhere. */
const stateOpenBare = {
  match: ["repos/{owner}/{repo}/issues/42"],
  notMatch: ["labels"],
  stdout: JSON.stringify({ state: "open", labels: [] }),
};

type FakeGhOpts = NonNullable<Parameters<typeof runWithFakeGh>[2]>;

function run(phase: string, rules: FakeGhOpts["rules"], env: Record<string, string> = {}) {
  const configDir = makeConfigDir({});
  try {
    return runWithFakeGh(scriptPath("manage-turn-labels.ts"), ["--phase", phase, "--number", "42"], {
      cwd: configDir,
      rules,
      env,
    });
  } finally {
    rmSync(configDir, { recursive: true, force: true });
  }
}

/** The labels each run put on and took off, in order — read out of its `gh` calls. */
const addsOf = (r: ReturnType<typeof run>) => addedLabels(r.ghCalls);
const removesOf = (r: ReturnType<typeof run>) => removedLabels(r.ghCalls);
const createsOf = (r: ReturnType<typeof run>) => r.ghCalls.filter((c) => c[0] === "label").map((c) => c.join(" "));

/** The same harness as `run`, with the caller's own argv — the anchor tests pass `--ask` and friends. */
function runArgs(args: string[], rules: FakeGhOpts["rules"], env: Record<string, string> = {}) {
  const configDir = makeConfigDir({});
  try {
    return runWithFakeGh(scriptPath("manage-turn-labels.ts"), args, {
      cwd: configDir,
      rules,
      env,
    });
  } finally {
    rmSync(configDir, { recursive: true, force: true });
  }
}

/**
 * The #632 shape: an open pull request handed to a person, whose head commit carries no
 * `atomaton-check` — no mirror, so the ruleset blocks the merge. See
 * `lib/handoff-validation.ts`.
 *
 * The state read keeps the `{owner}/{repo}` placeholder, because the runner's release
 * step names no repository; the reads below name `o/r`, which is what
 * `GITHUB_REPOSITORY` answers when the caller passes none.
 */
const prOpenNoMirror = {
  match: ["repos/{owner}/{repo}/issues/42"],
  notMatch: ["labels"],
  stdout: JSON.stringify({
    state: "open",
    pull_request: { merged_at: null },
    labels: [{ name: "atomaton/in-progress" }],
  }),
};

const HEAD = "dddae0c";

const prView = (overrides: Record<string, unknown> = {}) => ({
  match: ["pr", "view", "42"],
  stdout: JSON.stringify({
    headRefOid: HEAD,
    headRefName: "atomaton/issue-634",
    isCrossRepository: false,
    baseRefName: "main",
    isDraft: false,
    state: "OPEN",
    mergeStateStatus: "BLOCKED",
    ...overrides,
  }),
});

const requiresAtomatonCheck = {
  match: ["rules/branches/main"],
  stdout: JSON.stringify([
    { type: "required_status_checks", parameters: { required_status_checks: [{ context: "atomaton-check" }] } },
  ]),
};

const checksOnHead = (runs: Record<string, unknown>[]) => ({
  match: ["commits/", "check-runs"],
  stdout: JSON.stringify({ total_count: runs.length, check_runs: runs }),
});

/** Only the turn labels: no rule answers a pull request read. */
const labelRulesOnly = [{ match: ["label"] }, { match: ["api", "labels"] }];

describe("manage-turn-labels.ts", () => {
  test("running: the in-progress label goes on, the person's comes off", () => {
    const r = run("running", [stateOpen, { match: ["label"] }, { match: ["api", "labels"] }]);
    expect(r.status).toBe(0);
    expect(addsOf(r)).toContain("atomaton/in-progress");
    expect(removesOf(r)).toContain("atomaton/waiting-for-person");
    expect(addsOf(r)).not.toContain("atomaton/waiting-for-person");
  });

  test("with-person: the person's label goes on, the in-progress comes off", () => {
    const r = run("with-person", [stateOpen, { match: ["label"] }, { match: ["api", "labels"] }]);
    expect(r.status).toBe(0);
    expect(addsOf(r)).toContain("atomaton/waiting-for-person");
    expect(removesOf(r)).toContain("atomaton/in-progress");
    expect(addsOf(r)).not.toContain("atomaton/in-progress");
  });

  test("a removal is attempted only for a label the read says is on (#352)", () => {
    const r = run("with-person", [stateOpenBare, { match: ["label"] }, { match: ["api", "labels"] }]);
    expect(r.status).toBe(0);
    // Nothing to take off, so no failed removal and no warning in the log.
    expect(removesOf(r)).toEqual([]);
    expect(addsOf(r)).toContain("atomaton/waiting-for-person");
  });

  test("closed: both labels come off and nothing is added or created (#352)", () => {
    const r = run("closed", [stateClosed, { match: ["label"] }, { match: ["api", "labels"] }]);
    expect(r.status).toBe(0);
    expect(removesOf(r)).toContain("atomaton/in-progress");
    expect(addsOf(r)).toEqual([]);
    // The person's label was not on (the read said so), so it is not "removed" —
    // and no label definition is created for a phase that adds nothing.
    expect(removesOf(r)).not.toContain("atomaton/waiting-for-person");
    expect(createsOf(r)).toEqual([]);
    expect(r.ghCalls.some((c) => c.join(" ").includes("waiting-for-person"))).toBe(false);
  });

  test("closed on a node the read says is open writes nothing (#352)", () => {
    const r = run("closed", [stateOpen, { match: ["label"] }, { match: ["api", "labels"] }]);
    expect(r.status).toBe(0);
    // The mirror of the test above, and the one that keeps the hand-back intact:
    // the runner's end-of-run strip fires on every ending, open nodes included —
    // the release that just ran may have put waiting-for-person on this node, and
    // a park is holding in-progress. A live turn is not the strip's business.
    expect(removesOf(r)).toEqual([]);
    expect(addsOf(r)).toEqual([]);
    expect(createsOf(r)).toEqual([]);
    expect(r.ghCalls.length).toBe(1); // the state read alone
  });

  test("closed on a node the read cannot answer strips unconditionally", () => {
    const r = run("closed", [
      // No rule answers the FIRST state read: a failed read is not an answer, and the
      // close-event strips must still take their labels off. This is the pre-#352
      // behavior, kept for exactly the read that cannot say. The read-back (#1125) is
      // answered, because that is the other half of the same rule: what the node wears
      // after the strip is what decides whether the strip can be reported as done.
      { match: ["repos/{owner}/{repo}/issues/42"], notMatch: ["labels"], attempt: 2, stdout: JSON.stringify({ state: "closed", labels: [] }) },
      { match: ["label"] },
      { match: ["api", "labels"] },
    ]);
    expect(r.status).toBe(0);
    expect(removesOf(r)).toContain("atomaton/in-progress");
    expect(removesOf(r)).toContain("atomaton/waiting-for-person");
    expect(addsOf(r)).toEqual([]);
  });

  test("with-person on a node that closed is bent to closed: no waiting-for-person goes on (#352)", () => {
    const r = run("with-person", [stateClosed, { match: ["label"] }, { match: ["api", "labels"] }]);
    expect(r.status).toBe(0);
    // The in-progress the closed node still wore comes off...
    expect(removesOf(r)).toContain("atomaton/in-progress");
    // ...and the person's label does not go on — the caller's phase was stale, and
    // the node's state is the answer (#352).
    expect(addsOf(r)).toEqual([]);
    expect(createsOf(r)).toEqual([]);
    expect(r.stderr).toContain("is closed");
  });

  test("running on a node that closed adds nothing either (#352)", () => {
    const r = run("running", [stateClosed, { match: ["label"] }, { match: ["api", "labels"] }]);
    expect(r.status).toBe(0);
    expect(addsOf(r)).toEqual([]);
    expect(createsOf(r)).toEqual([]);
    expect(removesOf(r)).toContain("atomaton/in-progress");
  });

  test("a state that cannot be read keeps the phase it was given: the pre-#352 behavior", () => {
    const r = run("with-person", [
      // The FIRST state read is answered by no rule, so nothing is known about the
      // node: the labels move as the caller asked — an unread node is not evidence it
      // closed. The read-back (#1125) is answered open, which is what lets the step
      // report the move as made rather than as unverified.
      {
        match: ["repos/{owner}/{repo}/issues/42"],
        notMatch: ["labels"],
        attempt: 2,
        stdout: JSON.stringify({ state: "open", labels: [{ name: "atomaton/waiting-for-person" }] }),
      },
      { match: ["label"] },
      { match: ["api", "labels"] },
    ]);
    expect(r.status).toBe(0);
    expect(addsOf(r)).toContain("atomaton/waiting-for-person");
    expect(removesOf(r)).toContain("atomaton/in-progress");
    expect(r.stderr).toContain("without the closed guard");
  });

  test("a wrong phase is refused", () => {
    const r = run("whenever", [{ match: ["label"] }, { match: ["api", "labels"] }]);
    expect(r.status).toBe(2);
    expect(r.ghCalls.length).toBe(0);
  });

  /**
   * The write itself (#1154): a label goes through the REST issues endpoints, never
   * `gh issue edit`. `POST .../issues/{n}/labels` carries the names in the body and
   * `DELETE .../issues/{n}/labels/<URL-encoded name>` takes one off, so a name with a
   * slash in it travels encoded.
   *
   * The endpoint is not what a pull request's labels are authorized by: with
   * `issues: write` and `pull-requests: read`, real closes refused these calls with
   * `Resource not accessible by integration` (403) just as they refused the GraphQL ones.
   * The permission was the answer — see `src/workflows/actions/permissions.ts` — and these
   * tests pin the argv, not the permission.
   */
  describe("the writes are the REST issues endpoints (#1154)", () => {
    test("a named repository is carried in the path, and the label name in it is encoded", () => {
      const r = runArgs(
        ["--phase", "with-person", "--number", "42", "--repo", "owner/repo"],
        [
          {
            match: ["repos/owner/repo/issues/42"],
            notMatch: ["labels"],
            stdout: JSON.stringify({ state: "open", labels: [{ name: "atomaton/in-progress" }] }),
          },
          ...labelRulesOnly,
        ],
      );
      expect(r.status, r.stderr).toBe(0);
      expect(r.ghCalls).toContainEqual([
        "api",
        "--method",
        "POST",
        "repos/owner/repo/issues/42/labels",
        "-f",
        "labels[]=atomaton/waiting-for-person",
      ]);
      // The slash in `atomaton/in-progress` is encoded, or the path reads it as another
      // segment and the removal answers 404 for a label nobody wears.
      expect(r.ghCalls).toContainEqual([
        "api",
        "--method",
        "DELETE",
        "repos/owner/repo/issues/42/labels/atomaton%2Fin-progress",
      ]);
      // Not the GraphQL road: an `issue edit` is the shape that is refused.
      expect(r.ghCalls.some((call) => call[0] === "issue" && call[1] === "edit")).toBe(false);
    });

    test("with no repository named the path keeps the placeholder gh fills in from the checkout", () => {
      const r = run("with-person", [stateOpen, ...labelRulesOnly]);
      expect(r.status, r.stderr).toBe(0);
      expect(r.ghCalls).toContainEqual([
        "api",
        "--method",
        "POST",
        "repos/{owner}/{repo}/issues/42/labels",
        "-f",
        "labels[]=atomaton/waiting-for-person",
      ]);
      expect(r.ghCalls).toContainEqual([
        "api",
        "--method",
        "DELETE",
        "repos/{owner}/{repo}/issues/42/labels/atomaton%2Fin-progress",
      ]);
    });

    /**
     * The boundary the REST road brings with it: `DELETE .../labels/<name>` answers 404
     * for a label nobody is wearing, where `gh issue edit --remove-label` succeeded
     * whatever was there. That 404 is the state this function is moving to, and it is
     * reachable: the retry removes unconditionally when the read-back could not see the
     * node, and the close-event strip and a run's end-of-run strip can both reach a node
     * that has just closed.
     */
    test("a removal that finds the label already off is the state it wanted, not a failure", () => {
      const r = run("with-person", [
        stateOpen,
        { match: ["api", "--method", "DELETE"], code: 1, stderr: "gh: Not Found (HTTP 404)" },
        ...labelRulesOnly,
      ]);
      expect(r.status, r.stderr).toBe(0);
      expect(removesOf(r)).toContain("atomaton/in-progress");
      expect(r.stderr).not.toContain("could not remove");
    });
  });

  /**
   * The move is read back before the step is green (#1125), the way the claim is
   * (`claim-turn.ts`). `palm` #4 and `atoma` #25 both ended with the turn a person's
   * and `atomaton/in-progress` still on the node, because a removal GitHub refused was
   * a warning and the step stayed green — and a half-applied swap left the node
   * wearing both labels or neither, which no reader of the page can act on.
   */
  describe("the move is verified before the step is green (#1125)", () => {
    /**
     * The state read `applyTurnLabels` makes after the edits, answered `static` so the
     * fake does not apply the edits to it: that is the read that has not caught up with
     * the write, which is the case the step has to judge.
     */
    const wornNow = (labels: string[], state = "open"): FakeGhRule => ({
      match: ["repos/{owner}/{repo}/issues/42"],
      notMatch: ["labels"],
      static: true,
      stdout: JSON.stringify({ state, labels: labels.map((name) => ({ name })) }),
    });

    test("an edit GitHub refuses fails the step; it is not a warning beside a green run", () => {
      const r = run("with-person", [
        stateOpen,
        { match: ["api", "--method", "DELETE"], code: 1 },
        ...labelRulesOnly,
      ]);
      // The #25 shape: the person's label could go on, the running side would not come
      // off, and nothing failed. Now the removal is the step's own failure.
      expect(r.status).not.toBe(0);
      expect(r.stderr).toContain("could not remove 'atomaton/in-progress'");
      expect(r.stderr).not.toContain("::warning::could not remove");
    });

    test("a move GitHub accepted is read back, and the node stopped wearing the running side", () => {
      const r = run("with-person", [stateOpen, ...labelRulesOnly]);
      expect(r.status).toBe(0);
      expect(removesOf(r)).toContain("atomaton/in-progress");
      // Two state reads: the one before the move and the one that verified it. The step
      // is green because the second showed only the person's label — the fake applies
      // the edits it saw, so a removal that did not land would have been caught here.
      // The read's own path, not a prefix of it: a label write extends it (`.../labels/...`).
      const stateReads = r.ghCalls.filter((c) => c[0] === "api" && c.some((a) => a.endsWith("/issues/42")));
      expect(stateReads.length).toBe(2);
    });

    test(
      "a read-back that still shows both labels fails the step",
      () => {
        const r = run("with-person", [
          wornNow(["atomaton/in-progress", "atomaton/waiting-for-person"]),
          ...labelRulesOnly,
        ]);
        expect(r.status).not.toBe(0);
        expect(r.stderr).toContain("could not move the turn labels on #42 to 'with-person'");
        // What it says the node wears is the state a reader of the page would have
        // found: both labels, which is neither the turn's nor the person's.
        expect(r.stderr).toContain("'atomaton/in-progress' and 'atomaton/waiting-for-person'");
      },
      20_000,
    );

    test(
      "a read-back that shows neither label fails the step too",
      () => {
        const r = run("with-person", [wornNow([]), ...labelRulesOnly]);
        expect(r.status).not.toBe(0);
        expect(r.stderr).toContain("could not move the turn labels on #42 to 'with-person'");
        expect(r.stderr).toContain("neither turn label");
      },
      20_000,
    );

    test("a half-applied move is repaired on the next read, and only a settled read ends the step", () => {
      // The edits were accepted and the first read-back still shows the node wearing
      // both: the removal is made again, and the second read shows the person's label
      // alone. The step returns on that read, not on the edits' exit codes.
      const stale = wornNow(["atomaton/in-progress", "atomaton/waiting-for-person"]);
      const r = run("with-person", [
        { ...stale, attempt: 1 },
        { ...stale, attempt: 2 },
        { ...wornNow(["atomaton/waiting-for-person"], "open"), attempt: 3 },
        ...labelRulesOnly,
      ]);
      expect(r.status).toBe(0);
      expect(removesOf(r).filter((label) => label === "atomaton/in-progress").length).toBe(2);
      expect(addsOf(r).filter((label) => label === "atomaton/waiting-for-person").length).toBe(2);
    });
  });

  /**
   * A person handed a pull request has to be able to merge it (#632). The check the
   * ruleset accepts is the mirror `validate-pull-request.ts` writes, and a validation
   * for the final head may never have run — so the handoff starts one, as neither a
   * person's request nor a claimed ask (`lib/handoff-validation.ts`).
   */
  test("with-person on a pull request whose head has no mirror dispatches a validation", () => {
    const r = run(
      "with-person",
      [
        prOpenNoMirror,
        prView(),
        requiresAtomatonCheck,
        checksOnHead([]),
        ...labelRulesOnly,
        { match: ["workflow", "run"], stdout: "" },
      ],
      { GITHUB_REPOSITORY: "o/r" },
    );
    expect(r.status).toBe(0);
    const dispatch = r.ghCalls.find((c) => c[0] === "workflow" && c[1] === "run") ?? [];
    expect(dispatch[2]).toBe("atomaton-validate-pr.yml");
    expect(dispatch).toContain("number=42");
    expect(dispatch).toContain("branch=atomaton/issue-634");
    // Nobody is asked and nothing is claimed: the turn is the person's, and the
    // validation exists for the check run, not for an agent.
    expect(dispatch).toContain("asked_by_person=false");
    expect(dispatch).toContain("ask=");
    // The labels moved first: a dispatch that fails must not cost the person their turn.
    const labelled = r.ghCalls.findIndex(isLabelAdd);
    const dispatched = r.ghCalls.findIndex((c) => c[0] === "workflow");
    expect(labelled).toBeGreaterThanOrEqual(0);
    expect(labelled).toBeLessThan(dispatched);
  });

  test("with-person on a pull request whose head already passes dispatches nothing", () => {
    const r = run(
      "with-person",
      [
        prOpenNoMirror,
        prView(),
        requiresAtomatonCheck,
        checksOnHead([
          { name: "atomaton-check", status: "completed", conclusion: "success", external_id: "atomaton-mirror" },
        ]),
        ...labelRulesOnly,
      ],
      { GITHUB_REPOSITORY: "o/r" },
    );
    expect(r.status).toBe(0);
    expect(addsOf(r)).toContain("atomaton/waiting-for-person");
    expect(r.ghCalls.some((c) => c[0] === "workflow")).toBe(false);
  });

  test("with-person on an issue never reads a pull request", () => {
    const r = run("with-person", [stateOpen, ...labelRulesOnly], { GITHUB_REPOSITORY: "o/r" });
    expect(r.status).toBe(0);
    expect(r.ghCalls.some((c) => c[0] === "pr")).toBe(false);
  });

  // Best effort, like every handoff write: a pull request that cannot be read still
  // hands the turn over. A person waiting on a label that never arrived is worse than
  // a check run written a run later.
  test("a head that cannot be read hands the turn over anyway", () => {
    const r = run("with-person", [prOpenNoMirror, ...labelRulesOnly], { GITHUB_REPOSITORY: "o/r" });
    expect(r.status).toBe(0);
    expect(addsOf(r)).toContain("atomaton/waiting-for-person");
    expect(r.ghCalls.some((c) => c[0] === "workflow")).toBe(false);
    expect(r.stderr).toContain("WARN");
  });

  /**
   * The release move is a person-ward handover, so it passes the shared handover
   * judgment before it writes (#998) — the runner's release step names the anchor:
   * the ask this run claimed (`--ask`/`--run-id`, the claim step's identity) and the
   * ending comment this run's writer wrote — the result step's, or the cancellation
   * report's. A stand-down moves no
   * label and logs the why: the newer flow that took the turn left the state it
   * wants, and that state is what stays.
   */
  describe("the judgment before the release move (#998)", () => {
    const anchorArgs = ["--phase", "with-person", "--number", "42", "--ask", "55", "--run-id", "4359"];
    const env = { GITHUB_REPOSITORY: "owner/repo" };

    const runAnchor = (extra: string[], rules: FakeGhOpts["rules"], withEnv: Record<string, string> = env) =>
      runArgs([...anchorArgs, ...extra], rules, withEnv);

    /** The person's ask this run claimed, oldest first. */
    const ask: Record<string, unknown> = { id: 55, body: "/engineer", created_at: "2024-01-01T00:00:00Z", user: { type: "User" } };
    /** The ending comment this run's writer wrote on a release ending: the word the move rides behind. */
    const ending = {
      id: 900,
      body: "Atomaton: the hand-off was refused, so the turn is nobody's agent's.\n<!-- atomaton:ended=refused answers=55 run=4359 -->",
      created_at: "2024-01-01T00:01:00Z",
      user: { type: "Bot" },
    };
    const thread = (comments: Record<string, unknown>[]): FakeGhRule => ({
      match: ["repos/owner/repo/issues/42/comments", "--paginate"],
      stdout: JSON.stringify(comments),
    });

    test("the labels move behind the run's own ending when nothing newer stands on the thread", () => {
      const r = runAnchor(["--ending-comment-id", "900"], [thread([ask, ending]), stateOpen, ...labelRulesOnly]);
      expect(r.status).toBe(0);
      // Read → judge → write (#1066): the thread read precedes the label move. It is this
      // script's ONLY read and the script makes no other call before it, so the assertion
      // records the shape and cannot, on its own, tell a read at the judgment from one
      // hoisted to the top — there is nothing to place it after.
      expect(threadReadPrecedes(r.ghCalls, isLabelAdd)).toBe(true);
      expect(addsOf(r)).toContain("atomaton/waiting-for-person");
      expect(removesOf(r)).toContain("atomaton/in-progress");
      expect(r.stderr).not.toContain("stands down");
    });

    /**
     * #1139's order on the release move's own anchor, which is #1122's second half: the
     * hand-off ending (the ask, comment 55), the marker the hand-off's dispatch posted
     * beside it, and the claim naming the ENDING as its ask. The ending writer stood down
     * over that marker, so no ending id ever reached this step and the anchor is the ask —
     * and the same rule stood the release down too, leaving `in-progress` on a node whose
     * run was over for ten hours.
     */
    test("the dispatch marker that started the run does not stand the release down", () => {
      const r = runAnchor([], [
        thread([
          ask,
          {
            id: 901,
            body: "<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:dispatch=engineer -->\nAtomaton: `engineer` starting on this issue.",
            created_at: "2024-01-01T00:01:00Z",
            user: { type: "Bot" },
          },
          {
            id: 902,
            body: "<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:took=55 run=4359 -->\nAtomaton: claimed this turn.",
            created_at: "2024-01-01T00:02:00Z",
            user: { type: "Bot" },
          },
        ]),
        stateOpen,
        ...labelRulesOnly,
      ]);
      expect(r.status).toBe(0);
      expect(addsOf(r)).toContain("atomaton/waiting-for-person");
      expect(removesOf(r)).toContain("atomaton/in-progress");
      expect(r.stderr).not.toContain("stands down");
    });

    /**
     * The ask a validation was started for is not always a turn event: `open_base_edit_pr`
     * posts it as a plain comment (`withLLMContext("exclude", …)` — no machinery hold, no
     * `/agent` line), so `eventOf` never reads it as one. The judgment used to ask "is the
     * anchor the newest turn event" and answered "no" on a thread that had not moved, so a
     * green verdict that dispatched nobody stood this move down and left
     * `atomaton/in-progress` on a pull request nobody was working — #821's label half.
     */
    test("an ask that is no turn event still moves the labels", () => {
      const plainAsk = {
        id: 55,
        body: "Atomaton: opened this pull request from `atomaton/update-v0.2.0`. Running CI; the result routes what happens next.",
        created_at: "2024-01-01T00:00:00Z",
        user: { type: "Bot" },
      };
      const r = runAnchor([], [thread([plainAsk]), stateOpen, ...labelRulesOnly]);
      expect(r.status).toBe(0);
      expect(addsOf(r)).toContain("atomaton/waiting-for-person");
      expect(removesOf(r)).toContain("atomaton/in-progress");
      expect(r.stderr).not.toContain("stands down");
    });

    /**
     * A cancellation's real order: the claim, then `report-cancelled-run`'s
     * `ended=stopped` ending — a turn event newer than the ask, and the run's OWN
     * word. The anchor must be THAT comment's id: anchored on the claim alone, the
     * newest-event rule would read the run's own ending as a takeover and stand a
     * clean cancellation down, leaving `atomaton/in-progress` on a node whose turn
     * came back (the shape the first review of this wiring caught).
     */
    test("a cancelled run's own `stopped` ending anchors the move, and the labels move", () => {
      const r = runAnchor(
        ["--ending-comment-id", "900"],
        [
          thread([
            ask,
            {
              id: 900,
              body: "Atomaton: this run was stopped — cancelled from outside — and it posted no report.\n<!-- atomaton:ended=stopped answers=55 run=4359 -->",
              created_at: "2024-01-01T00:01:00Z",
              user: { type: "Bot" },
            },
          ]),
          stateOpen,
          ...labelRulesOnly,
        ],
      );
      expect(r.status).toBe(0);
      expect(addsOf(r)).toContain("atomaton/waiting-for-person");
      expect(removesOf(r)).toContain("atomaton/in-progress");
      expect(r.stderr).not.toContain("stands down");
    });

    /**
     * The mirror of the test above: the same thread WITHOUT the cancellation
     * report's id in the anchor — the ask alone against the run's own newer
     * ending — is exactly the wiring defect this block exists to keep out.
     */
    test("the same cancellation thread anchored on the claim alone stands down", () => {
      const r = runAnchor(
        [],
        [
          thread([
            ask,
            {
              id: 900,
              body: "Atomaton: this run was stopped — cancelled from outside — and it posted no report.\n<!-- atomaton:ended=stopped answers=55 run=4359 -->",
              created_at: "2024-01-01T00:01:00Z",
              user: { type: "Bot" },
            },
          ]),
          stateOpen,
          ...labelRulesOnly,
        ],
      );
      expect(r.status).toBe(0);
      expect(addsOf(r)).toEqual([]);
      expect(removesOf(r)).toEqual([]);
      expect(r.stderr).toContain("newer than this handover's own word");
    });

    test("the claim anchors the move when the ending writer stood down", () => {
      const r = runAnchor([], [thread([ask]), stateOpen, ...labelRulesOnly]);
      expect(r.status).toBe(0);
      expect(addsOf(r)).toContain("atomaton/waiting-for-person");
      expect(r.stderr).not.toContain("stands down");
    });

    test("a newer run's claim beside the ask stands the move down, and the why reaches the log", () => {
      const r = runAnchor(
        ["--ending-comment-id", "900"],
        [
          thread([
            ask,
            ending,
            {
              id: 950,
              body: "Atomaton: claimed this turn.\n<!-- atomaton:took=55 run=99 -->",
              created_at: "2024-01-01T00:02:00Z",
              user: { type: "Bot" },
            },
          ]),
          stateOpen,
          ...labelRulesOnly,
        ],
      );
      expect(r.status).toBe(0);
      expect(addsOf(r)).toEqual([]);
      expect(removesOf(r)).toEqual([]);
      expect(r.stderr).toContain("stands down");
      expect(r.stderr).toContain("a newer claim holds the turn");
    });

    test("a takeover on the ask's marker stands the move down", () => {
      const r = runAnchor(
        ["--ending-comment-id", "900"],
        [
          thread([
            {
              id: 55,
              body: "Atomaton: `engineer` starting on this issue.\n<!-- atomaton:took=55 run=99 -->",
              created_at: "2024-01-01T00:00:00Z",
              user: { type: "Bot" },
            },
            ending,
          ]),
          stateOpen,
          ...labelRulesOnly,
        ],
      );
      expect(r.status).toBe(0);
      expect(addsOf(r)).toEqual([]);
      expect(removesOf(r)).toEqual([]);
    });

    /** The sweep's supersede record (#827) names the ask the newer claim replaced. */
    test("a supersede record naming this run's ask stands the move down", () => {
      const r = runAnchor(
        ["--ending-comment-id", "900"],
        [
          thread([
            ask,
            ending,
            {
              id: 950,
              body: "<!-- atomaton:quotes -->\n```\n/engineer\n```\n<!-- atomaton:supersede=55 by=600 run=99 -->",
              created_at: "2024-01-01T00:02:00Z",
              user: { type: "Bot" },
            },
          ]),
          stateOpen,
          ...labelRulesOnly,
        ],
      );
      expect(r.status).toBe(0);
      expect(addsOf(r)).toEqual([]);
      expect(removesOf(r)).toEqual([]);
    });

    test("a newer dispatch on the thread stands the move down", () => {
      const r = runAnchor(
        ["--ending-comment-id", "900"],
        [
          thread([
            ask,
            ending,
            {
              id: 950,
              body: "<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:dispatch=engineer -->\nAtomaton: `engineer` starting on this issue.",
              created_at: "2024-01-01T00:02:00Z",
              user: { type: "Bot" },
            },
          ]),
          stateOpen,
          ...labelRulesOnly,
        ],
      );
      expect(r.status).toBe(0);
      expect(addsOf(r)).toEqual([]);
      expect(removesOf(r)).toEqual([]);
    });

    test("a newer person's command after the ending stands the move down", () => {
      const r = runAnchor(
        ["--ending-comment-id", "900"],
        [
          thread([
            ask,
            ending,
            { id: 950, body: "/engineer", created_at: "2024-01-01T00:02:00Z", user: { type: "User" } },
          ]),
          stateOpen,
          ...labelRulesOnly,
        ],
      );
      expect(r.status).toBe(0);
      expect(addsOf(r)).toEqual([]);
      expect(removesOf(r)).toEqual([]);
    });

    test("an unreadable thread stands the move down, and the step exits clean", () => {
      const r = runAnchor([], [{ ...thread([]), code: 1 }, stateOpen, ...labelRulesOnly]);
      expect(r.status).toBe(0);
      expect(addsOf(r)).toEqual([]);
      expect(removesOf(r)).toEqual([]);
      expect(r.stderr).toContain("::warning::could not read the thread");
    });

    /**
     * A run that names no ask is not handing the turn over — the claimless shapes
     * (a strip, a run that never claimed) move the labels as they always did, and
     * no thread is read for them.
     */
    test("a caller that names no anchor moves the labels without reading the thread", () => {
      const configDir = makeConfigDir({});
      try {
        const r = runWithFakeGh(
          scriptPath("manage-turn-labels.ts"),
          ["--phase", "with-person", "--number", "42"],
          { cwd: configDir, rules: [stateOpen, ...labelRulesOnly], env },
        );
        expect(r.status).toBe(0);
        expect(r.ghCalls.some((c) => c.includes("comments"))).toBe(false);
        expect(addsOf(r)).toContain("atomaton/waiting-for-person");
      } finally {
        rmSync(configDir, { recursive: true, force: true });
      }
    });

    /**
     * The head's checks are not read on this path (`checksScope: "none"`): a verdict
     * flow's own word is a newer thread event the judgment reads, and the #632
     * hand-off validation below runs precisely on a head whose checks have NOT
     * concluded. A green mirror beside this move is the ordinary hand-back.
     */
    test("the move reads the thread and the state, and never the head's checks", () => {
      const r = runAnchor(["--ending-comment-id", "900"], [thread([ask, ending]), stateOpen, ...labelRulesOnly]);
      expect(r.status).toBe(0);
      expect(r.ghCalls.some((c) => c.join(" ").includes("check-runs") || c[0] === "pr")).toBe(false);
    });

    /**
     * Closure is not a stand-down here: the #352 bend takes both labels off a closed
     * node, and standing the move down over it would leave the in-progress guard on
     * work nobody will touch. So `nodeClosed` is passed `false`, and a closed node
     * keeps the cleanup.
     */
    test("a closed node keeps the #352 bend: both labels come off, neither goes on", () => {
      const r = runAnchor(["--ending-comment-id", "900"], [thread([ask, ending]), stateClosed, ...labelRulesOnly]);
      expect(r.status).toBe(0);
      expect(addsOf(r)).toEqual([]);
      expect(removesOf(r)).toContain("atomaton/in-progress");
      expect(r.stderr).toContain("is closed");
    });
  });
});
