import { describe, expect, test } from "bun:test";
import {
  DEFAULT_GOVERNED_PATHS,
  decideMergeReadiness,
  formatBlockers,
  governedPathsIn,
  type MergeSignals,
} from "./merge-readiness.ts";
import type { CheckVerdict } from "./standing-verdict.ts";

/**
 * One context's standing verdict, as `gatherMergeSignals` hands it over.
 *
 * Which run speaks for a name, and which word means which answer, are
 * `standing-verdict.test.ts`'s; what this file decides is what a verdict makes of a
 * merge.
 */
function standing(
  name: string,
  what: CheckVerdict["standing"],
  words: { status?: string; conclusion?: string | null; detailsUrl?: string; stale?: boolean } = {},
): CheckVerdict {
  return {
    name,
    standing: what,
    evidence: {
      status: words.status ?? (what === "pending" ? "in_progress" : "completed"),
      conclusion: words.conclusion ?? (what === "passing" ? "success" : what === "failing" ? "failure" : null),
    },
    ...(words.detailsUrl ? { detailsUrl: words.detailsUrl } : {}),
    stale: words.stale ?? false,
  };
}

function signals(overrides: Partial<MergeSignals> = {}): MergeSignals {
  return {
    verdict: "clear",
    // The words the forge reported, carried for a blocker to quote and read by no
    // rule here — so they stay put while a test changes the verdict.
    evidence: { mergeStateStatus: "CLEAN", state: "OPEN" },
    isOpen: true,
    isDraft: false,
    // The agent path is what most of these cases are about, so it is the default
    // here. The human case is its own test below.
    authoredByAgent: true,
    checks: [standing("check", "passing")],
    // Nothing is running on the head commit unless a test says so: the ordinary case is
    // a commit whose runs have all finished.
    activeRuns: [],
    // The ordinary head has been covered by CI: the passing check above is one sign of
    // it, and `headStarted` is the adapter's reading of that plus the CI runs naming the
    // commit. A commit nothing was ever started for is its own test.
    headStarted: true,
    // Nothing is on its way either, unless a test says so: the ordinary answer is that
    // whatever ran has concluded.
    validationInFlight: false,
    requiredChecks: ["check"],
    // The ordinary repository: GitHub can and does refuse a merge itself. The case
    // where it cannot is a paid feature a free private repository lacks, and it has
    // its own tests rather than being the default here.
    requiredChecksEnforceable: true,
    // The delivery merge — the one into `main` — is what almost every case below is
    // about, so it is the default. A stacked merge (into a parent issue's branch) is
    // its own test, and its facts are spelled out there.
    stackedMerge: null,
    mergePolicy: "auto",
    governancePaths: [],
    gateMatches: [],
    gateProblems: [],
    ...overrides,
  };
}

/**
 * The verdict, as an agent asked for it.
 *
 * `decideMergeReadiness` takes the actor on purpose — a caller that has not decided
 * who it is has not decided what to ask — and almost every case here is the agent
 * path. The machinery's own cases pass the actor explicitly.
 */
const decide = (s: MergeSignals) => decideMergeReadiness(s, "agent");

const kinds = (s: MergeSignals) => decide(s).blockers.map((b) => b.kind);

describe("decideMergeReadiness", () => {
  test("a clear verdict with an auto policy is ready", () => {
    const result = decide(signals());
    expect(result.ready).toBe(true);
    expect(result.blockers).toEqual([]);
    expect(result.needsCiDispatch).toBe(false);
  });

  // The point of reading the forge's verdict rather than deciding locally: the
  // ruleset determines which checks matter, so a failing check that the ruleset
  // does not require must not block. That is the `unrequired-failure` verdict, and
  // which reported word it comes from is the adapter's table.
  test("a failure no rule requires is ready — that is the ruleset's call", () => {
    const result = decide(
      signals({
        verdict: "unrequired-failure",
        checks: [
          standing("check", "passing"),
          standing("optional-lint", "failing"),
        ],
      }),
    );
    expect(result.ready).toBe(true);
  });

  test("a blocked verdict names the required check that is failing", () => {
    const result = decide(
      signals({
        verdict: "blocked",
        checks: [
          standing("check", "failing", { detailsUrl: "https://example/run/1" }),
        ],
      }),
    );
    expect(result.blockers.map((b) => b.kind)).toEqual(["checks-failing"]);
    expect(result.blockers[0]?.detail).toContain('"check"');
    expect(result.blockers[0]?.detail).toContain("https://example/run/1");
    expect(result.needsCiDispatch).toBe(false);
  });

  test("a blocked verdict with a required check that never ran asks for a dispatch", () => {
    const result = decide(signals({ verdict: "blocked", checks: [] }));
    expect(result.blockers.map((b) => b.kind)).toEqual(["checks-missing"]);
    expect(result.needsCiDispatch).toBe(true);
  });

  test("a blocked verdict with a required check still running reports pending, not a dispatch", () => {
    const result = decide(
      signals({
        verdict: "blocked",
        checks: [standing("check", "pending")],
      }),
    );
    expect(result.blockers.map((b) => b.kind)).toEqual(["checks-pending"]);
    expect(result.needsCiDispatch).toBe(false);
  });

  /**
   * The window this rule exists for: a workflow run is in flight and the context it
   * will register does not exist yet.
   *
   * Reported as `checks-missing`, this said the required check "has not run" about a
   * commit that was being validated at that moment, and `needsCiDispatch` started a
   * second run of the same workflow against the same head — two identical runs, one
   * of which was pure waste.
   */
  test("a required check that has not registered while a run is in flight is pending", () => {
    const result = decide(
      signals({
        verdict: "blocked",
        checks: [standing("plan-pull-request-checks", "passing")],
        activeRuns: [{ name: "pull-request-checks", evidence: { status: "in_progress" } }],
      }),
    );
    expect(result.blockers.map((b) => b.kind)).toEqual(["checks-pending"]);
    expect(result.blockers[0]?.detail).toContain('"check"');
    expect(result.blockers[0]?.detail).toContain('workflow run "pull-request-checks" (in_progress)');
    expect(result.needsCiDispatch).toBe(false);
  });

  test("a queued run on the head counts the same as a running one", () => {
    const result = decide(
      signals({
        verdict: "blocked",
        checks: [],
        activeRuns: [{ name: "pull-request-checks", evidence: { status: "queued" } }],
      }),
    );
    expect(result.blockers.map((b) => b.kind)).toEqual(["checks-pending"]);
    expect(result.needsCiDispatch).toBe(false);
  });

  test("several runs in flight are named without growing a line per run", () => {
    const { blockers } = decide(
      signals({
        verdict: "blocked",
        checks: [],
        activeRuns: [
          { name: "pull-request-checks", evidence: { status: "in_progress" } },
          { name: "atomaton-tools", evidence: { status: "queued" } },
          { name: "default-branch-checks", evidence: { status: "queued" } },
        ],
      }),
    );
    expect(blockers[0]?.detail).toContain('"pull-request-checks" (in_progress), "atomaton-tools" (queued)');
    expect(blockers[0]?.detail).toContain("+1 more");
  });

  test("a blocked verdict with no check to name says so instead of guessing", () => {
    // e.g. the ruleset requires an approving review, which no check run explains.
    const result = decide(signals({ verdict: "blocked" }));
    expect(result.blockers.map((b) => b.kind)).toEqual(["blocked"]);
    expect(result.blockers[0]?.detail).toContain("outside the required checks");
  });

  test("a required check absent from the ruleset is not invented", () => {
    // No required checks declared: a failing run cannot be the blocker, so the
    // raw verdict is reported rather than a check name.
    const result = decide(
      signals({
        verdict: "blocked",
        requiredChecks: [],
        checks: [standing("check", "failing")],
      }),
    );
    expect(result.blockers.map((b) => b.kind)).toEqual(["blocked"]);
  });

  test("conflicting, behind, draft and a closed pull request each block distinctly", () => {
    expect(kinds(signals({ verdict: "conflicting" }))).toEqual(["conflicting"]);
    expect(kinds(signals({ verdict: "behind" }))).toEqual(["behind"]);
    expect(kinds(signals({ verdict: "draft" }))).toEqual(["draft"]);
    expect(kinds(signals({ isOpen: false }))).toContain("not-open");
  });

  // The case that actually occurs. A forge reports a draft as clean -- GitHub does --
  // so the verdict alone said ready and the refusal only arrived from the merge call,
  // as `Pull Request is still a draft` -- an error no blocker kind described.
  test("a draft blocks even when the verdict is clear", () => {
    const result = decide(signals({ isDraft: true }));
    expect(result.ready).toBe(false);
    expect(result.blockers.map((b) => b.kind)).toEqual(["draft"]);
  });

  test("a draft is reported once when the verdict says so too", () => {
    expect(kinds(signals({ isDraft: true, verdict: "draft" }))).toEqual(["draft"]);
  });

  // `merge.policy` bounds what an agent decides on its own, and what it was meant
  // to bound is the agent's own work. Merging a person's pull request for them
  // takes the decision away, and does it before they have read the review.
  describe("a person's pull request", () => {
    test("blocks the merge even when everything else is clean", () => {
      const result = decide(signals({ authoredByAgent: false }));
      expect(result.ready).toBe(false);
      expect(result.blockers.map((b) => b.kind)).toEqual(["human-authored"]);
    });

    test("says to review and report rather than naming a defect", () => {
      const [blocker] = decide(signals({ authoredByAgent: false })).blockers;
      expect(blocker?.detail).toContain("leave the merge to them");
    });

    // The reviewer still has to see the real blockers, or it would report "this
    // is yours to merge" on a pull request that cannot merge yet.
    test("is reported alongside whatever else blocks", () => {
      const result = decide(signals({ authoredByAgent: false, verdict: "conflicting" }));
      expect(result.blockers.map((b) => b.kind)).toEqual(["conflicting", "human-authored"]);
    });

    test("an agent's own pull request is unaffected", () => {
      expect(decide(signals({ authoredByAgent: true })).ready).toBe(true);
    });
  });

  test("an uncomputed merge state blocks as unknown", () => {
    expect(kinds(signals({ verdict: "unknown" }))).toEqual(["mergeability-unknown"]);
  });

  // Which conclusions are a failure is the adapter's table, and
  // `merge-signals.test.ts` pins it raw-in/translated-out. What this decides is that
  // a failure blocks — whatever the word behind it — and that the blocker quotes it.
  test("a failing required check blocks, naming what it concluded", () => {
    const result = decide(
      signals({
        verdict: "blocked",
        checks: [
          standing("check", "failing", { conclusion: "cancelled" }),
        ],
      }),
    );
    expect(result.blockers[0]?.kind, "cancelled should fail").toBe("checks-failing");
    expect(result.blockers[0]?.detail).toContain("concluded cancelled");
  });

  test("a passing required check does not explain the block, so the verdict stands", () => {
    const result = decide(
      signals({
        verdict: "blocked",
        checks: [
          standing("check", "passing", { conclusion: "skipped" }),
        ],
      }),
    );
    // Nothing in the required checks explains the block, so it falls through.
    expect(result.blockers.map((b) => b.kind), "skipped").toEqual(["blocked"]);
  });

  test("a non-auto merge policy blocks even when GitHub is happy", () => {
    const result = decide(signals({ mergePolicy: "manual" }));
    expect(result.ready).toBe(false);
    expect(result.blockers.map((b) => b.kind)).toEqual(["merge-policy"]);
    expect(result.needsCiDispatch).toBe(false);
  });

  // The rule is about the head commit, not about the merge. A blocker that stops
  // the agent merging leaves the commit exactly as it is, so the missing check is
  // still needed -- by whoever ends up doing the merge. This used to require
  // `checks-missing` to be the ONLY blocker, and since `merge.policy` defaults to
  // "manual" and adds a blocker to every pull request, the recovery path could
  // never fire on a default-configured project at all.
  test("a dispatch is still requested when the other blockers leave the commit alone", () => {
    const result = decide(
      signals({ verdict: "blocked", checks: [], mergePolicy: "manual" }),
    );
    expect(result.needsCiDispatch).toBe(true);
    expect(result.blockers.length).toBeGreaterThan(1);
  });

  /**
   * #807: a required check whose mirror on the head commit is older than CI's own run of
   * that name.
   *
   * GitHub's computed merge state was `clear` here and the merge call still came back
   * `Required status check atomaton-check is failing`, because the ruleset reads the
   * mirror and the listing's one-per-name answer had reported the green job run. So this
   * is refused on the evidence rather than on the state, and what recovers it is a
   * validation — the only holder of `checks: write` — not another CI run.
   */
  test("a stale mirror refuses the merge even when GitHub reports it clear", () => {
    const result = decide(
      signals({
        verdict: "clear",
        requiredChecks: ["atomaton-check"],
        checks: [standing("atomaton-check", "failing", { stale: true })],
      }),
    );
    expect(result.ready).toBe(false);
    expect(result.blockers.map((b) => b.kind)).toContain("checks-stale");
    expect(result.needsValidationDispatch).toBe(true);
    // Not CI: the verdict already exists, and a second CI run answers nothing.
    expect(result.needsCiDispatch).toBe(false);
  });

  // The state a stale mirror actually arrives in, and the one the first version of this
  // got wrong: a failing required check makes GitHub report `BLOCKED`, which adds
  // `checks-failing` — and the CI guard treats `checks-failing` as "do not start
  // anything". Sharing that guard made the dispatch impossible in precisely the case it
  // was written for. Not starting a second CI run is a reason about CI, not a reason to
  // leave the mirror behind CI.
  test("a stale mirror dispatches validation while GitHub reports the merge blocked", () => {
    const result = decide(
      signals({
        verdict: "blocked",
        requiredChecks: ["atomaton-check"],
        checks: [standing("atomaton-check", "failing", { stale: true })],
      }),
    );
    expect(result.blockers.map((b) => b.kind)).toEqual(
      expect.arrayContaining(["checks-failing", "checks-stale"]),
    );
    expect(result.needsValidationDispatch).toBe(true);
    expect(result.needsCiDispatch).toBe(false);
  });

  // A commit that is about to change would have the rewritten mirror land on the wrong
  // commit, so that is the one thing that still stops the dispatch.
  test("a stale mirror dispatches nothing when the head commit is going to change", () => {
    const result = decide(
      signals({
        verdict: "conflicting",
        requiredChecks: ["atomaton-check"],
        checks: [standing("atomaton-check", "failing", { stale: true })],
      }),
    );
    expect(result.blockers.map((b) => b.kind)).toContain("checks-stale");
    expect(result.needsValidationDispatch).toBe(false);
  });

  // A name nothing requires is not a reason to refuse: the read reports every check on
  // the commit, and only the ruleset's list decides which ones matter.
  test("a stale mirror of a name nothing requires is not a blocker", () => {
    const result = decide(
      signals({
        verdict: "clear",
        requiredChecks: ["atomaton-check"],
        checks: [standing("atomaton-check", "passing"), standing("some-other-check", "failing", { stale: true })],
      }),
    );
    expect(result.ready).toBe(true);
    expect(result.needsValidationDispatch).toBe(false);
  });

  // #1229, the state this exists for: a stacked pull request — a base branch that
  // requires no check — whose `create_pr` lost the validation dispatch. No check run was
  // ever written and no CI run names the commit, so `checks-missing` never fires (nothing
  // is required) and nothing routed the reviewer. The answer is still `ready` — GitHub
  // would merge it — but the validation has to be started, because it is the only thing
  // that was going to look at the change.
  test("a head nothing was ever started for asks for a validation, not CI", () => {
    const result = decide(
      signals({
        verdict: "clear",
        requiredChecks: [],
        checks: [],
        headStarted: false,
        stackedMerge: { deliveryIssue: 301, parentIssue: 300, baseRefName: "atomaton/issue-300" },
      }),
    );
    expect(result.ready).toBe(true);
    expect(result.needsValidationDispatch).toBe(true);
    // Not CI: nothing is required, and a bare check run satisfies no rule.
    expect(result.needsCiDispatch).toBe(false);
  });

  // The same head once its validation exists — the repeat call, which is the criterion
  // that keeps the recovery from starting a second run every time it is asked. A finished
  // CI run counts as much as a check run does: the dispatch it stands for happened.
  test("a head a validation has covered is not dispatched again", () => {
    const result = decide(
      signals({
        verdict: "clear",
        requiredChecks: [],
        checks: [],
        activeRuns: [{ name: "Atomaton Check", evidence: { status: "in_progress" } }],
        headStarted: true,
      }),
    );
    expect(result.needsValidationDispatch).toBe(false);
  });

  // The repeat call (#1229's review): a validation dispatched a minute ago has not written
  // anything yet, and the workflow CANCELS a running validation rather than joining it, so
  // starting a second one destroys the first instead of being redundant.
  test("a validation already on its way is not dispatched a second one", () => {
    const result = decide(
      signals({ verdict: "clear", requiredChecks: [], checks: [], headStarted: false, validationInFlight: true }),
    );
    expect(result.ready).toBe(true);
    expect(result.needsValidationDispatch).toBe(false);
  });

  // The two recoveries are one dispatch, so only one of them may claim it: a head with a
  // required check missing is CI's answer, and reporting `validation_dispatched` beside
  // `ci_dispatched` for the same call would make one run read as two.
  test("a missing required check keeps the recovery on CI", () => {
    const result = decide(signals({ verdict: "blocked", checks: [], headStarted: false }));
    expect(result.blockers.map((b) => b.kind)).toContain("checks-missing");
    expect(result.needsCiDispatch).toBe(true);
    expect(result.needsValidationDispatch).toBe(false);
  });

  test("an unstarted head that is going to change is dispatched nothing", () => {
    const result = decide(signals({ verdict: "blocked", checks: [], headStarted: false, isDraft: true }));
    expect(result.needsValidationDispatch).toBe(false);
  });

  // The other side of the same rule: a draft's commit is going to change, so a
  // run started against it is thrown away.
  test("a dispatch is not requested when the commit has to change first", () => {
    const result = decide(signals({ verdict: "blocked", checks: [], isDraft: true }));
    expect(result.blockers.map((b) => b.kind)).toContain("checks-missing");
    expect(result.needsCiDispatch).toBe(false);
  });

  // Nothing to recover: a run for this commit already exists, so starting a
  // second one just duplicates it.
  test("a dispatch is not requested while another required check is still running", () => {
    const result = decide(
      signals({
        verdict: "blocked",
        requiredChecks: ["check", "lint"],
        checks: [standing("check", "pending")],
      }),
    );
    expect(result.blockers.map((b) => b.kind)).toEqual(
      expect.arrayContaining(["checks-pending", "checks-missing"]),
    );
    expect(result.needsCiDispatch).toBe(false);
  });

  // The one gate an agent cannot satisfy and then merge past: the change would
  // alter the gates themselves.
  test("a change to the machinery agents run on is a person's merge", () => {
    const result = decide(signals({ governancePaths: [".github/workflows/ci.yml"] }));
    expect(result.ready).toBe(false);
    expect(kinds(signals({ governancePaths: [".github/workflows/ci.yml"] }))).toEqual(["governance-change"]);
    expect(result.blockers[0]?.detail).toContain(".github/workflows/ci.yml");
  });

  // Same refusal, different reason, and the difference is the point. An
  // unreadable file list used to arrive as the literal path
  // "(could not read the changed files)", so the blocker asserted that the pull
  // request changes how agents run -- which it may not. What is true is that
  // nobody knows, and that is its own answer.
  test("an unreadable file list blocks without claiming what the change touches", () => {
    const result = decide(signals({ governanceUnknown: "gh pr view failed: 502" }));
    expect(result.ready).toBe(false);
    expect(result.blockers.map((b) => b.kind)).toEqual(["governance-unknown"]);
    expect(result.blockers[0]?.detail).toContain("could not be determined");
    expect(result.blockers[0]?.detail).toContain("502");
    expect(result.blockers[0]?.detail).not.toContain("changes how agents themselves run (");
  });

  // Refusing the merge is the control; saying where the change belongs is what
  // stops the same pull request being opened again. The commonest reason to edit
  // a generated workflow is to change what CI does, and under Atomaton that is
  // configuration.
  test("touching a generated workflow says where CI actually gets configured", () => {
    const { blockers } = decide(signals({ governancePaths: [".github/workflows/atomaton-check.yml"] }));
    expect(blockers[0]?.detail).toContain("checks.jobs");
    expect(blockers[0]?.detail).toContain("config.yaml");
  });

  test("a governed change elsewhere gets no advice about CI", () => {
    const { blockers } = decide(signals({ governancePaths: [".github/atomaton/agent-definitions/x.md"] }));
    expect(blockers[0]?.detail).not.toContain("checks.jobs");
  });

  test("the blocker names a few paths rather than every one", () => {
    const many = Array.from({ length: 8 }, (_, i) => `.github/workflows/w${i}.yml`);
    const { blockers } = decide(signals({ governancePaths: many }));
    expect(blockers[0]?.detail).toContain("+3 more");
  });

  test("blockers render as a numbered, kind-tagged list", () => {
    const { blockers } = decide(
      signals({ verdict: "conflicting", mergePolicy: "manual" }),
    );
    const text = formatBlockers(blockers);
    expect(text).toContain("1. [conflicting]");
    expect(text).toContain("2. [merge-policy]");
  });

  /**
   * A sub-issue's pull request merges into its parent issue's branch, which is the
   * normal shape of a tree's delivery. That merge has reached nothing the three
   * checks below describe: it ships nothing, no run obeys it yet, and the pull
   * request that carries the parent's branch to the base branch is judged on the
   * whole aggregate. Judging it here too was the same change decided twice, and the
   * first decision was made on something not in effect.
   */
  /** A stacked merge's facts, as `merge-signals.ts` reads them from the tree. */
  const stackedIntoParent = { deliveryIssue: 301, parentIssue: 300, baseRefName: "atomaton/issue-300" };

  const everythingTheThreeChecksReport: Partial<MergeSignals> = {
    mergePolicy: "manual",
    governanceUnknown: "gh pr view failed: 502",
    governancePaths: [".github/workflows/ci.yml"],
    gateMatches: [{ reason: "This adds a migration.", evidence: ["db/migrations/001.sql"] }],
    gateProblems: ["`merge.governed_paths`: `**/*.sql` is not a pattern this matcher honours"],
  };

  test("a stacked merge is not stopped by merge.policy, governed paths or a gate", () => {
    const result = decide(
      signals({ ...everythingTheThreeChecksReport, stackedMerge: stackedIntoParent }),
    );
    expect(result.blockers.map((b) => b.kind)).toEqual([]);
    expect(result.ready).toBe(true);
  });

  // The other direction, so the exemption is a condition and not a deletion: the
  // same signals stop a merge into the base branch exactly as before.
  test("the delivery merge still fires all of them", () => {
    const kinds = decide(
      signals({ ...everythingTheThreeChecksReport, stackedMerge: null }),
    ).blockers.map((b) => b.kind);
    expect(kinds).toEqual(
      expect.arrayContaining([
        "merge-policy",
        "governance-unknown",
        "governance-change",
        "merge-gate",
        "gate-config-invalid",
      ]),
    );
  });

  // The exemption is the three, not the merge. A stacked pull request still has to
  // be open, undrafted, conflict-free, its checks green and its author an agent —
  // and a person's stacked pull request is still theirs.
  test("a stacked merge is still refused for every reason that is not one of the three", () => {
    const kinds = decide(
      signals({
        ...everythingTheThreeChecksReport,
        stackedMerge: stackedIntoParent,
        isDraft: true,
        verdict: "conflicting",
        authoredByAgent: false,
      }),
    ).blockers.map((b) => b.kind);
    expect(kinds).toEqual(["draft", "conflicting", "human-authored"]);
  });

  /**
   * The other actor.
   *
   * The machinery merges the update pull request and the release pull request, and
   * both change governed paths on purpose — `config.yaml`'s `merge` paragraph says so
   * in as many words: `governed_paths` is a rule about AGENT merges. This is that
   * paragraph becoming a parameter, and the parameter is what keeps the exemption from
   * being a comment two files away from the code that has to honour it.
   *
   * The pull request, not the path list, is what bounds it: the machinery merges only
   * what it opened itself — `merge-execution.ts` refuses anything else before this is
   * called — and the update pull request is authored by a person, because the token
   * that opens it is somebody's personal access token. So `authoredByAgent: false`
   * here is the ordinary machinery merge, not an exception.
   */
  test("the machinery's merge is not stopped by the four questions an agent's merge is asked", () => {
    const result = decideMergeReadiness(
      signals({ ...everythingTheThreeChecksReport, authoredByAgent: false }),
      "machinery",
    );
    expect(result.blockers).toEqual([]);
    expect(result.ready).toBe(true);
  });

  // The other direction: what a merge would DO is asked whoever is asking. A conflict,
  // a draft, a check that has not passed and a stale mirror describe the merge, not the
  // merger, and nothing in the actor's name makes them go away.
  test("the machinery's merge is still stopped by everything the merge itself would do", () => {
    const kinds = decideMergeReadiness(
      signals({
        verdict: "conflicting",
        isDraft: true,
        authoredByAgent: false,
        checks: [standing("check", "failing", { stale: true })],      }),
      "machinery",
    ).blockers.map((b) => b.kind);
    expect(kinds).toEqual(["draft", "conflicting", "checks-stale"]);
  });
});

describe("governedPathsIn", () => {
  test("claims everything under a named directory", () => {
    const files = [".github/workflows/ci.yml", ".github/atomaton/config.yaml", "src/index.ts"];
    expect(governedPathsIn(files, DEFAULT_GOVERNED_PATHS)).toEqual([
      ".github/workflows/ci.yml",
      ".github/atomaton/config.yaml",
    ]);
  });

  // The gap that retired the enumerated default. These run inside the runner
  // job, which holds contents/issues/pull-requests/actions write -- an agent
  // that could merge a change here could rewrite the rule releasing its own
  // in-progress guard, or its auto-dispatch loop limit, and the next run would
  // already obey it.
  test("covers the runner's own control scripts", () => {
    const files = [
      ".github/atomaton-runtime/scripts/decide-turn-ending.ts",
      ".github/atomaton-runtime/scripts/manage-dispatch-loop.ts",
      ".github/atomaton-runtime/scripts/save-agent-session.ts",
    ];
    expect(governedPathsIn(files, DEFAULT_GOVERNED_PATHS)).toEqual(files);
  });

  // A project that wants the old, narrower behaviour can still name parts.
  test("a project can narrow the default back to particular directories", () => {
    expect(governedPathsIn([".github/atomaton-runtime/scripts/x.ts", ".github/workflows/ci.yml"], [".github/workflows/**"])).toEqual([
      ".github/workflows/ci.yml",
    ]);
  });

  test("ordinary work is not governance", () => {
    expect(governedPathsIn(["../../adapters/runner/config.ts", "docs/work/boundaries.md"], DEFAULT_GOVERNED_PATHS)).toEqual([]);
  });

  // The default names an adopter's deployed tree. A template repository develops
  // the same files under `src/`, where they are ordinary source until deployed.
  test("the default covers the deployed tree, not a template's source", () => {
    expect(governedPathsIn(["src/content/agent-definitions/engineer.md"], DEFAULT_GOVERNED_PATHS)).toEqual([]);
    expect(governedPathsIn(["src/content/agent-definitions/engineer.md"], ["src/content/**"])).toEqual([
      "src/content/agent-definitions/engineer.md",
    ]);
  });

  test("a pattern without a wildcard matches that one file", () => {
    expect(governedPathsIn(["a.yml", "a.yml.bak"], ["a.yml"])).toEqual(["a.yml"]);
  });

  test("an empty pattern list turns the gate off", () => {
    expect(governedPathsIn([".github/workflows/ci.yml"], [])).toEqual([]);
  });

  // The reason `!` exists in this setting at all: a change to what an agent is
  // told is a change an agent may be asked to make, and requiring a person for
  // every one meant nobody wrote any. So the file is carved back out of the
  // directory that covers it.
  test("an exclusion after the pattern that covers a file takes it back", () => {
    const patterns = [".github/**", "!.github/atomaton/skills/**"];
    expect(governedPathsIn([".github/atomaton/skills/x.md"], patterns)).toEqual([]);
    // Everything the exclusion does not name is still governed, which is what
    // makes this a carve-out rather than a hole.
    expect(governedPathsIn([".github/atomaton/config.yaml"], patterns)).toEqual([
      ".github/atomaton/config.yaml",
    ]);
  });

  // Order is the meaning, and the same two lines the other way round govern. Said
  // as a test because the mistake is one line of YAML and the symptom is silence.
  test("an exclusion placed before what it excludes governs", () => {
    const patterns = ["!.github/atomaton/skills/**", ".github/**"];
    expect(governedPathsIn([".github/atomaton/skills/x.md"], patterns)).toEqual([
      ".github/atomaton/skills/x.md",
    ]);
  });
});

// `merge.governed_paths` is Atomaton's own gate; these are the project's. Same outcome —
// the agent reviews and reports, a person merges — reached from a condition
// nothing here could have guessed.
describe("declared merge gates", () => {
  test("a matched gate blocks and relays the project's reason verbatim", () => {
    const { ready, blockers } = decide(
      signals({
        gateMatches: [
          {
            reason: "新しいマイグレーションを含むため、人間が確認してください",
            evidence: ["db/migrations/003.sql"],
          },
        ],
      }),
    );
    expect(ready).toBe(false);
    expect(blockers.map((b) => b.kind)).toEqual(["merge-gate"]);
    expect(blockers[0]?.detail).toContain("新しいマイグレーションを含むため、人間が確認してください");
    expect(blockers[0]?.detail).toContain("db/migrations/003.sql");
    expect(blockers[0]?.detail).toContain("leave the merge to a person");
  });

  test("each declared gate is its own blocker", () => {
    expect(
      kinds(
        signals({
          gateMatches: [
            { reason: "migration", evidence: ["db/migrations/a.sql"] },
            { reason: "breaking", evidence: ["title:BREAKING"] },
          ],
        }),
      ),
    ).toEqual(["merge-gate", "merge-gate"]);
  });

  test("long evidence is summarised rather than dumped", () => {
    const evidence = Array.from({ length: 9 }, (_, i) => `db/migrations/${i}.sql`);
    const { blockers } = decide(signals({ gateMatches: [{ reason: "many", evidence }] }));
    expect(blockers[0]?.detail).toContain("+4 more");
  });

  // Fail closed. If a broken declaration simply disappeared, the way past a gate
  // would be to break it — and the diff that breaks it is one the agent the gate
  // exists to stop would be merging.
  test("a gate that cannot be evaluated blocks", () => {
    const { ready, blockers } = decide(
      signals({ gateProblems: ["`merge.gates[0]`: unknown condition `file_added`."] }),
    );
    expect(ready).toBe(false);
    expect(blockers.map((b) => b.kind)).toEqual(["gate-config-invalid"]);
    expect(blockers[0]?.detail).toContain("file_added");
  });

  test("no gates declared changes nothing", () => {
    expect(decide(signals()).ready).toBe(true);
  });

  // A gate is a reason to stop, never a reason to proceed. It must not be able to
  // talk past branch protection or the policy.
  test("a gate cannot make an otherwise-blocked merge ready", () => {
    expect(kinds(signals({ verdict: "conflicting", gateMatches: [{ reason: "x", evidence: [] }] }))).toEqual([
      "conflicting",
      "merge-gate",
    ]);
  });

  // Reversed deliberately. The old rule was "only a missing check is worth
  // dispatching CI for" -- a gate will still be there when the run finishes, so
  // dispatching looked like reporting false progress.
  //
  // But a gate does not stop the merge, it moves it to a person, and that person
  // still needs the required check written or GitHub will not let them merge
  // either. The gate is exactly the case where CI is most needed and was least
  // likely to run: the agent will not be merging, so nothing else was going to
  // ask for it. The run is not wasted, because the commit it validates is the one
  // that gets merged.
  test("a gate still leaves a missing check worth dispatching", () => {
    const result = decide(
      signals({
        verdict: "blocked",
        checks: [],
        gateMatches: [{ reason: "x", evidence: [] }],
      }),
    );
    expect(result.blockers.map((b) => b.kind)).toEqual(
      expect.arrayContaining(["merge-gate", "checks-missing"]),
    );
    expect(result.needsCiDispatch).toBe(true);
  });
});

/**
 * Branch rules are a paid feature on a private repository, and this template is meant
 * to be adopted by people on a free account. GitHub answers 403 for every branch there,
 * which is a definite answer -- nothing can be required -- and not a failed read.
 *
 * The consequence is narrow and easy to miss: a failing check that no rule requires is
 * `unrequired-failure`, and that verdict is mergeable. On a repository that HAS rules
 * that is somebody's decision. Where rules cannot exist it is just a red build with
 * nothing in front of it, so Atomaton refuses in GitHub's place.
 */
describe("a repository that cannot have branch rules", () => {
  const failing: CheckVerdict[] = [standing("atomaton-check", "failing")];

  test("a failing check blocks the merge even though GitHub calls it mergeable", () => {
    const out = decide(
      signals({
        verdict: "unrequired-failure",
        requiredChecksEnforceable: false,
        requiredChecks: [],
        checks: failing,
      }),
    );
    expect(out.ready).toBe(false);
    expect(out.blockers.map((b) => b.kind)).toContain("checks-failing");
  });

  /**
   * The refusal has to say why GitHub is not the one refusing, or the obvious next move
   * is to go looking for the branch rule that did it.
   */
  test("the refusal says that Atomaton is standing in for GitHub", () => {
    const out = decide(
      signals({ verdict: "unrequired-failure", requiredChecksEnforceable: false, requiredChecks: [], checks: failing }),
    );
    expect(formatBlockers(out.blockers)).toContain("Atomaton does");
  });

  test("a passing check still merges", () => {
    const out = decide(
      signals({
        verdict: "unrequired-failure",
        requiredChecksEnforceable: false,
        requiredChecks: [],
        checks: [standing("atomaton-check", "passing")],
      }),
    );
    expect(out.ready).toBe(true);
  });

  /**
   * A check still running is not a failing one. Blocking on it here would be a second
   * rule nobody asked for -- the question this case answers is only whether a RED build
   * may be merged.
   */
  test("a check still running is not treated as a failure", () => {
    const out = decide(
      signals({
        verdict: "unrequired-failure",
        requiredChecksEnforceable: false,
        requiredChecks: [],
        checks: [standing("atomaton-check", "pending")],
      }),
    );
    expect(out.blockers.map((b) => b.kind)).not.toContain("checks-failing");
  });

  /**
   * Where rules DO exist, `unrequired-failure` keeps meaning what it meant: somebody
   * chose not to require this check, and that choice stands. This is the case the
   * change must not disturb.
   */
  test("on a repository with rules, an unrequired failing check still merges", () => {
    const out = decide(
      signals({
        verdict: "unrequired-failure",
        requiredChecksEnforceable: true,
        requiredChecks: [],
        checks: failing,
      }),
    );
    expect(out.ready).toBe(true);
  });
});

/**
 * The merge state is asked for on its own now, because GitHub refused it -- `Resource
 * not accessible by integration` -- and took the whole tool down with it. A refusal that
 * loses one field must not lose the checks that never needed it, and must never become a
 * yes.
 */
describe("when GitHub will not say whether a pull request is mergeable", () => {
  test("an absent merge state refuses the merge rather than allowing it", () => {
    const out = decide(signals({ verdict: "unknown" }));
    expect(out.ready).toBe(false);
    expect(out.blockers.map((b) => b.kind)).toContain("mergeability-unknown");
  });

  /** The checks that do not depend on it still run, which is the point of keeping going. */
  test("the blockers that need no merge state are still reported", () => {
    const out = decide(signals({ verdict: "unknown", isDraft: true }));
    expect(out.blockers.map((b) => b.kind)).toContain("draft");
  });
});

