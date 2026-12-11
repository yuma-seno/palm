import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FAKE_GH_IMPL } from "../../entrypoints/machinery/testing/fake-gh-env.ts";
import { hermeticEnv, makeConfigDir, removeTemp } from "../../entrypoints/machinery/testing/harness.ts";

/**
 * What `gatherMergeSignals` does when GitHub fails one of its reads.
 *
 * The module had two answers to that question. `json` — the pull request itself, and
 * the check runs — ran plain `gh` with no retry, so one slot of `HTTP 504` killed
 * `merge_pr`; `tryJson` — `mergeStateStatus` — had been given `ghRead` and a reason,
 * so the same slot merely degraded to `UNKNOWN`. Which of the two a blip hit decided
 * whether the reviewer got an error or a refusal, for no reason either half could
 * state. These tests pin the policy that replaced it: every read of the pull request
 * outlasts a transient failure, and what still differs is only what a FAILURE means —
 * an absent answer where one is representable, an error where it is not.
 *
 * A child process, like `participants.test.ts`: the `gh` seam is an environment
 * variable read when `gh` is spawned, and this runs inside an Atomaton run whose own
 * `ATOMATON_*` variables would otherwise leak into it.
 */
const SRC = join(import.meta.dir, "merge-signals.ts");
/** The marker the machinery writes when it has asked for a run on a pull request (#965). */
import { HOLD_TAG } from "./tags.ts";

/** The fields `gatherMergeSignals` asks for, as GitHub answers them. */
const PR_VIEW = {
  isDraft: false,
  author: { is_bot: true, login: "engineer" },
  state: "OPEN",
  headRefOid: "abc123",
  headRefName: "atomaton/issue-7",
  baseRefName: "main",
  title: "Deliver #7",
  labels: [],
  // What `create_pr` writes on every pull request, stacked or not: the issue this one
  // delivers. A stacked merge is read from here plus the issue tree.
  body: "<!-- atomaton:parent-issue=7 -->\nPart of #7\n",
};

/** The check runs on the head commit: none by default. */
const CHECK_RUNS_ON_HEAD = { match: ["commits/abc123/check-runs"], stdout: JSON.stringify({ check_runs: [] }) };

/** Every read `gatherMergeSignals` makes after the pull request view, answered. */
const RUNS_ON_HEAD = { match: ["actions/runs?head_sha=abc123"], stdout: JSON.stringify({ workflow_runs: [] }) };

/**
 * The other half of "is anything running for this commit".
 *
 * The checks are dispatched at the default branch (#813), so a run for this commit
 * records the DEFAULT branch's head and names the commit in its title instead. Answered
 * empty by default; the test that needs one names it.
 */
const CHECK_WORKFLOW_RUNS = {
  match: ["actions/workflows/atomaton-check.yml/runs"],
  stdout: JSON.stringify({ workflow_runs: [] }),
};

/**
 * The pull request's thread, answered empty by default.
 *
 * Read only when nothing else says the head was started (`readValidationInFlight`), which
 * is the state several of these fixtures are in — so it is answered here rather than left
 * to the fake's no-matching-rule failure, which would decide the test by accident.
 */
const THREAD_ON_THE_PULL_REQUEST = { match: ["api", "issues/7/comments"], stdout: "[]" };

const REST_OF_THE_READS = [
  { match: ["pr", "view", "7", "mergeStateStatus"], stdout: JSON.stringify({ mergeStateStatus: "CLEAN" }) },
  CHECK_RUNS_ON_HEAD,
  RUNS_ON_HEAD,
  CHECK_WORKFLOW_RUNS,
  THREAD_ON_THE_PULL_REQUEST,
  { match: ["rules/branches/main"], stdout: "[]" },
  { match: ["pulls/7/files"], stdout: "" },
  // #7 is a root issue, so its pull request delivers straight to the base branch. The
  // tree is asked on every read; the stacked case answers with a parent instead.
  {
    match: ["graphql"],
    stdout: JSON.stringify({ data: { repository: { issue: { parent: null } } } }),
  },
];

interface Answer {
  ok: boolean;
  error?: string;
  refs?: { headRefName: string; baseRefName: string; headRefOid: string; authorLogin: string };
  verdict?: string;
  evidence?: { mergeStateStatus: string; state: string };
  isOpen?: boolean;
  /** The standing verdicts, one per name the commit carries a run of. */
  checks?: {
    name: string;
    standing: string;
    evidence: { status: string; conclusion: string | null };
    detailsUrl?: string;
    stale: boolean;
  }[];
  governanceUnknown?: string;
  stackedMerge?: { deliveryIssue: number; parentIssue: number; baseRefName: string } | null;
  activeRuns?: { name: string; evidence: { status: string } }[];
  headStarted?: boolean;
  gateProblems?: string[];
  validationInFlight?: boolean;
}

function gather(rules: unknown[], env: Record<string, string>): Answer {
  const script = `
    const { gatherMergeSignals } = await import(${JSON.stringify(SRC)});
    let answer;
    try {
      const r = gatherMergeSignals("o/r", 7, (message) => { throw new Error(message); });
      answer = { ok: true, refs: r.refs, ...r.signals };
    } catch (error) {
      answer = { ok: false, error: String((error && error.message) || error) };
    }
    process.stdout.write(JSON.stringify(answer));
  `;
  const proc = Bun.spawnSync({
    cmd: [process.execPath, "-e", script],
    stdout: "pipe",
    stderr: "pipe",
    env: { ...hermeticEnv(), ATOMATON_FAKE_GH: FAKE_GH_IMPL, FAKE_GH_RESPONSES: JSON.stringify(rules), ...env },
  });
  const out = proc.stdout.toString();
  if (proc.exitCode !== 0) throw new Error(`child failed: ${proc.stderr.toString() || out}`);
  return JSON.parse(out) as Answer;
}

/** One test's own temp directories: a config to read, and a log the fake appends to. */
function fixture(config: Record<string, unknown> = {}): { configDir: string; log: string; cleanUp: () => void } {
  const dir = mkdtempSync(join(tmpdir(), "atomaton-merge-signals-"));
  const configDir = makeConfigDir(config);
  return {
    configDir,
    log: join(dir, "gh.log"),
    cleanUp: () => {
      removeTemp(dir);
      removeTemp(configDir);
    },
  };
}

function ghCalls(log: string): string[][] {
  return readFileSync(log, "utf8").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line) as string[]);
}

describe("how gatherMergeSignals reads one pull request", () => {
  test("a transient failure reading the pull request is retried, not fatal", () => {
    const { configDir, log, cleanUp } = fixture();
    try {
      const answer = gather(
        [
          // First is a blip, exactly the shape that used to end `merge_pr`.
          { match: ["pr", "view", "7", "isDraft,author"], attempt: 1, code: 1, stdout: "gh: Server Error (HTTP 504)" },
          { match: ["pr", "view", "7", "isDraft,author"], stdout: JSON.stringify(PR_VIEW) },
          ...REST_OF_THE_READS,
        ],
        { ATOMATON_MACHINERY_ROOT: configDir, FAKE_GH_LOG: log },
      );
      expect(answer.error).toBeUndefined();
      expect(answer.ok).toBe(true);
      expect(answer.refs).toEqual({
        headRefName: "atomaton/issue-7",
        baseRefName: "main",
        headRefOid: "abc123",
        authorLogin: "engineer",
      });
      // Asked twice, which is the whole point: the failure was outlasted rather than
      // handed to the caller.
      expect(ghCalls(log).filter((argv) => argv.join(" ").includes("isDraft,author"))).toHaveLength(2);
    } finally {
      cleanUp();
    }
  }, 30_000);

  test("a transient failure reading the changed files is retried too", () => {
    const { configDir, log, cleanUp } = fixture();
    try {
      const answer = gather(
        [
          { match: ["pr", "view", "7", "isDraft,author"], stdout: JSON.stringify(PR_VIEW) },
          ...REST_OF_THE_READS.filter((rule) => !rule.match.includes("pulls/7/files")),
          { match: ["pulls/7/files"], attempt: 1, code: 1, stdout: "gh: Server Error (HTTP 502)" },
          { match: ["pulls/7/files"], stdout: "" },
        ],
        { ATOMATON_MACHINERY_ROOT: configDir, FAKE_GH_LOG: log },
      );
      expect(answer.ok).toBe(true);
      // Absent means the list was read. Set means the read failed, which blocks the
      // merge — a false refusal if the failure was a blip.
      expect(answer.governanceUnknown).toBeUndefined();
    } finally {
      cleanUp();
    }
  }, 30_000);

  test("a failure reading mergeStateStatus degrades to UNKNOWN instead of failing", () => {
    const { configDir, log, cleanUp } = fixture();
    try {
      const answer = gather(
        [
          { match: ["pr", "view", "7", "isDraft,author"], stdout: JSON.stringify(PR_VIEW) },
          {
            match: ["pr", "view", "7", "mergeStateStatus"],
            code: 1,
            stdout: "gh: Resource not accessible by integration (HTTP 403)",
          },
          ...REST_OF_THE_READS.filter((rule) => !rule.match.includes("mergeStateStatus")),
        ],
        { ATOMATON_MACHINERY_ROOT: configDir, FAKE_GH_LOG: log },
      );
      expect(answer.ok).toBe(true);
      // The one read whose absence is representable: `unknown` blocks the merge and
      // says mergeability could not be determined. The word is still carried, for the
      // blocker to quote.
      expect(answer.verdict).toBe("unknown");
      expect(answer.evidence).toEqual({ mergeStateStatus: "UNKNOWN", state: "OPEN" });
    } finally {
      cleanUp();
    }
  }, 30_000);

  /**
   * Which merge the three merge-time checks describe.
   *
   * Read from the issue tree — the issue the pull request delivers, that issue's
   * parent, and the branch that parent owns — rather than from the base branch's
   * name. The name test it replaces exempted any pull request aimed at a branch
   * spelled `atomaton/issue-<n>`, which is a string somebody can type.
   */
  test("a pull request into the base branch is a delivery merge", () => {
    const { configDir, log, cleanUp } = fixture();
    try {
      const answer = gather(
        [{ match: ["pr", "view", "7", "isDraft,author"], stdout: JSON.stringify(PR_VIEW) }, ...REST_OF_THE_READS],
        { ATOMATON_MACHINERY_ROOT: configDir, FAKE_GH_LOG: log },
      );
      expect(answer.stackedMerge).toBeNull();
    } finally {
      cleanUp();
    }
  }, 30_000);

  test("a pull request into a parent issue's branch is a stacked merge", () => {
    const { configDir, log, cleanUp } = fixture();
    try {
      const answer = gather(
        [
          {
            match: ["pr", "view", "7", "isDraft,author"],
            stdout: JSON.stringify({
              ...PR_VIEW,
              baseRefName: "atomaton/issue-12",
              body: "<!-- atomaton:parent-issue=13 -->\nPart of #13\n",
            }),
          },
          {
            match: ["pr", "view", "7", "mergeStateStatus"],
            stdout: JSON.stringify({ mergeStateStatus: "CLEAN" }),
          },
          { match: ["commits/abc123/check-runs"], stdout: JSON.stringify({ check_runs: [] }) },
          RUNS_ON_HEAD,
          { match: ["rules/branches/atomaton/issue-12"], stdout: "[]" },
          { match: ["pulls/7/files"], stdout: "" },
          // #13 is #12's child, and `atomaton/issue-12` is the branch #12 owns. The
          // three facts agree, which is the whole of the exemption.
          {
            match: ["graphql", "num=13"],
            stdout: JSON.stringify({ data: { repository: { issue: { parent: { number: 12 } } } } }),
          },
        ],
        { ATOMATON_MACHINERY_ROOT: configDir, FAKE_GH_LOG: log },
      );
      expect(answer.stackedMerge).toEqual({
        deliveryIssue: 13,
        parentIssue: 12,
        baseRefName: "atomaton/issue-12",
      });
    } finally {
      cleanUp();
    }
  }, 30_000);

  // The direction that decides what a failure costs: a base nobody could read must
  // leave the three checks ON. An empty base matches no branch any parent owns, so the
  // exemption cannot fire exactly where nobody knows the target.
  test("a base branch that could not be read is not a stacked merge", () => {
    const { configDir, log, cleanUp } = fixture();
    try {
      const answer = gather(
        [
          {
            match: ["pr", "view", "7", "isDraft,author"],
            stdout: JSON.stringify({ ...PR_VIEW, baseRefName: "" }),
          },
          {
            match: ["pr", "view", "7", "mergeStateStatus"],
            stdout: JSON.stringify({ mergeStateStatus: "CLEAN" }),
          },
          { match: ["commits/abc123/check-runs"], stdout: JSON.stringify({ check_runs: [] }) },
          RUNS_ON_HEAD,
          { match: ["pulls/7/files"], stdout: "" },
        ],
        { ATOMATON_MACHINERY_ROOT: configDir, FAKE_GH_LOG: log },
      );
      expect(answer.stackedMerge).toBeNull();
    } finally {
      cleanUp();
    }
  }, 30_000);

  /**
   * The regression the name test could not catch: a base branch that LOOKS like a
   * parent's branch, and a tree that says otherwise. Under `isIssueBranch` this was
   * `true` — every delivery check skipped — because the base was named
   * `atomaton/issue-12` and nothing asked who owned it.
   */
  test("a base named like a work branch is not a stacked merge unless the tree says so", () => {
    const { configDir, log, cleanUp } = fixture();
    try {
      const answer = gather(
        [
          {
            match: ["pr", "view", "7", "isDraft,author"],
            stdout: JSON.stringify({ ...PR_VIEW, baseRefName: "atomaton/issue-12" }),
          },
          {
            match: ["pr", "view", "7", "mergeStateStatus"],
            stdout: JSON.stringify({ mergeStateStatus: "CLEAN" }),
          },
          { match: ["commits/abc123/check-runs"], stdout: JSON.stringify({ check_runs: [] }) },
          RUNS_ON_HEAD,
          { match: ["rules/branches/atomaton/issue-12"], stdout: "[]" },
          { match: ["pulls/7/files"], stdout: "" },
          // #7 is a root issue: there is no parent whose branch this could be.
          {
            match: ["graphql", "num=7"],
            stdout: JSON.stringify({ data: { repository: { issue: { parent: null } } } }),
          },
        ],
        { ATOMATON_MACHINERY_ROOT: configDir, FAKE_GH_LOG: log },
      );
      expect(answer.stackedMerge).toBeNull();
    } finally {
      cleanUp();
    }
  }, 30_000);

  /**
   * The window a required context does not cover yet.
   *
   * `atomaton-check` is created when the job producing it starts, so early in a run
   * the commit has a workflow run and no check run of that name. The decision that
   * turns that into `checks-pending` instead of a duplicate dispatch lives in
   * `merge-readiness.ts`; what this pins is that the fact it needs gets read —
   * unfinished runs kept, finished ones dropped.
   */
  test("unfinished workflow runs on the head are carried, finished ones are not", () => {
    const { configDir, log, cleanUp } = fixture();
    try {
      const answer = gather(
        [
          { match: ["pr", "view", "7", "isDraft,author"], stdout: JSON.stringify(PR_VIEW) },
          ...REST_OF_THE_READS.filter((rule) => rule !== RUNS_ON_HEAD),
          {
            match: ["actions/runs?head_sha=abc123"],
            stdout: JSON.stringify({
              total_count: 2,
              workflow_runs: [
                { name: "atomaton-tools", status: "completed", conclusion: "success" },
                { name: "pull-request-checks", status: "in_progress" },
              ],
            }),
          },
        ],
        { ATOMATON_MACHINERY_ROOT: configDir, FAKE_GH_LOG: log },
      );
      expect(answer.ok).toBe(true);
      expect(answer.activeRuns).toEqual([
        { name: "pull-request-checks", evidence: { status: "in_progress" } },
      ]);
      // The head commit's runs, not the branch's: a run on an older commit has
      // finished registering whatever it was going to register.
      expect(ghCalls(log).some((argv) => argv.join(" ").includes("actions/runs?head_sha=abc123"))).toBe(true);
    } finally {
      cleanUp();
    }
  }, 30_000);

  // The CI window after #813: the run is at the default branch, so nothing in
  // `actions/runs?head_sha=` is going, and the commit under test is in the run's title.
  // A gate that could not see it would report `checks-missing` for the whole run and
  // start another one on every call -- the multiply the pre-#813 dispatch never had.
  test("a run dispatched for this commit at the default branch counts as running here", () => {
    const { configDir, log, cleanUp } = fixture();
    try {
      const answer = gather(
        [
          { match: ["pr", "view", "7", "isDraft,author"], stdout: JSON.stringify(PR_VIEW) },
          ...REST_OF_THE_READS.filter((rule) => rule !== CHECK_WORKFLOW_RUNS),
          {
            match: ["actions/workflows/atomaton-check.yml/runs"],
            stdout: JSON.stringify({
              total_count: 3,
              workflow_runs: [
                { name: "Atomaton Check", display_title: "Atomaton Check on abc123", status: "in_progress" },
                // Another pull request's run, and one that already concluded: neither is
                // anything for this commit.
                { name: "Atomaton Check", display_title: "Atomaton Check on def456", status: "in_progress" },
                { name: "Atomaton Check", display_title: "Atomaton Check on abc123", status: "completed" },
              ],
            }),
          },
        ],
        { ATOMATON_MACHINERY_ROOT: configDir, FAKE_GH_LOG: log },
      );
      expect(answer.ok).toBe(true);
      expect(answer.activeRuns).toEqual([{ name: "Atomaton Check", evidence: { status: "in_progress" } }]);
      // Names the workflow rather than listing every run of the repository: the answer
      // wanted is one workflow's, and an unfiltered page is not bounded by it.
      expect(ghCalls(log).some((argv) => argv.join(" ").includes("actions/workflows/atomaton-check.yml/runs"))).toBe(true);
    } finally {
      cleanUp();
    }
  }, 30_000);

  // "Has anything ever been started for this head" is a different question from "is
  // anything running": the recovery dispatch for an unvalidated head must stop once the
  // first run has concluded, and by then `activeRuns` is empty again.
  test("a head nothing has ever been started for is answered as such", () => {
    const { configDir, log, cleanUp } = fixture();
    try {
      const answer = gather(
        [
          { match: ["pr", "view", "7", "isDraft,author"], stdout: JSON.stringify(PR_VIEW) },
          ...REST_OF_THE_READS,
        ],
        { ATOMATON_MACHINERY_ROOT: configDir, FAKE_GH_LOG: log },
      );
      expect(answer.ok).toBe(true);
      expect(answer.checks).toEqual([]);
      expect(answer.activeRuns).toEqual([]);
      expect(answer.headStarted).toBe(false);
      // Nothing is on its way either: the thread carries no hold.
      expect(answer.validationInFlight).toBe(false);
    } finally {
      cleanUp();
    }
  }, 30_000);

  // The durable half: a CI run dispatched at the default branch has finished, so nothing
  // is running on the commit and no check of that run landed on it either — and the run's
  // title still names the head, which is the only surviving evidence that it was
  // validated.
  test("a finished CI run that names the head still counts as having started", () => {
    const { configDir, log, cleanUp } = fixture();
    try {
      const answer = gather(
        [
          { match: ["pr", "view", "7", "isDraft,author"], stdout: JSON.stringify(PR_VIEW) },
          ...REST_OF_THE_READS.filter((rule) => rule !== CHECK_WORKFLOW_RUNS),
          {
            match: ["actions/workflows/atomaton-check.yml/runs"],
            stdout: JSON.stringify({
              workflow_runs: [
                { name: "Atomaton Check", display_title: "Atomaton Check on abc123", status: "completed" },
              ],
            }),
          },
        ],
        { ATOMATON_MACHINERY_ROOT: configDir, FAKE_GH_LOG: log },
      );
      expect(answer.ok).toBe(true);
      expect(answer.activeRuns).toEqual([]);
      expect(answer.headStarted).toBe(true);
    } finally {
      cleanUp();
    }
  }, 30_000);

  test("a check run on the head counts as having started", () => {
    const { configDir, log, cleanUp } = fixture();
    try {
      const answer = gather(
        [
          { match: ["pr", "view", "7", "isDraft,author"], stdout: JSON.stringify(PR_VIEW) },
          ...REST_OF_THE_READS.filter((rule) => rule !== CHECK_RUNS_ON_HEAD),
          {
            match: ["commits/abc123/check-runs"],
            stdout: JSON.stringify({
              check_runs: [
                { name: "atomaton-check", status: "completed", conclusion: "success", external_id: "atomaton-mirror" },
              ],
            }),
          },
        ],
        { ATOMATON_MACHINERY_ROOT: configDir, FAKE_GH_LOG: log },
      );
      expect(answer.ok).toBe(true);
      expect(answer.headStarted).toBe(true);
    } finally {
      cleanUp();
    }
  }, 30_000);

  // The window nothing else can see (#1229): between the dispatch and the CI run it
  // starts, a validation of this head has left no trace on the commit at all, and if a
  // second read of the same state cannot see it, the second dispatch CANCELS the first.
  // The hold on the pull request is the one record that a dispatch went out.
  const holdsOnThePullRequest = (ageMs: number, authorType = "Bot") => ({
    match: ["api", "issues/7/comments"],
    stdout: JSON.stringify([
      {
        id: 9001,
        body: `${HOLD_TAG.write("validation")}\nAtomaton: CI is running on this pull request; the result routes what happens next.`,
        created_at: new Date(Date.now() - ageMs).toISOString(),
        user: { type: authorType },
      },
    ]),
  });
  const gathered = (thread: { match: string[]; stdout: string }) => {
    const { configDir, log, cleanUp } = fixture();
    try {
      return gather(
        [
          { match: ["pr", "view", "7", "isDraft,author"], stdout: JSON.stringify(PR_VIEW) },
          ...REST_OF_THE_READS.filter((rule) => rule !== THREAD_ON_THE_PULL_REQUEST),
          thread,
        ],
        { ATOMATON_MACHINERY_ROOT: configDir, FAKE_GH_LOG: log },
      );
    } finally {
      cleanUp();
    }
  };

  test("a hold on the pull request is a validation in flight, even though nothing is on the head", () => {
    const answer = gathered(holdsOnThePullRequest(60_000));
    expect(answer.ok).toBe(true);
    expect(answer.headStarted).toBe(false);
    expect(answer.validationInFlight).toBe(true);
  });

  // The other side of the bound: a hold that has stood long enough with nothing at all on
  // the head stands for a dispatch that went nowhere, and there a re-dispatch is the
  // recovery rather than a duplicate.
  test("a hold older than the window does not keep the head in flight", () => {
    expect(gathered(holdsOnThePullRequest(45 * 60_000)).validationInFlight).toBe(false);
  });

  test("a person quoting the marker has not dispatched anything", () => {
    expect(gathered(holdsOnThePullRequest(60_000, "User")).validationInFlight).toBe(false);
  });

  // A read that only refines a blocker must not take the merge path down with it. The
  // degraded answer is the one this module gave before the read existed — no run known
  // to be going, so a `checks-missing` blocker and one dispatch attempt.
  test("a failure listing the workflow runs degrades to no known runs instead of failing", () => {
    const { configDir, log, cleanUp } = fixture();
    try {
      const answer = gather(
        [
          { match: ["pr", "view", "7", "isDraft,author"], stdout: JSON.stringify(PR_VIEW) },
          ...REST_OF_THE_READS.filter((rule) => rule !== RUNS_ON_HEAD),
          { match: ["actions/runs?head_sha=abc123"], code: 1, stdout: "gh: Resource not accessible by integration (HTTP 403)" },
        ],
        { ATOMATON_MACHINERY_ROOT: configDir, FAKE_GH_LOG: log },
      );
      expect(answer.ok).toBe(true);
      expect(answer.activeRuns).toEqual([]);
    } finally {
      cleanUp();
    }
  }, 30_000);

  test("a real failure reading the pull request still fails the call, naming the read", () => {
    const { configDir, log, cleanUp } = fixture();
    try {
      const answer = gather(
        [
          {
            match: ["pr", "view", "7", "isDraft,author"],
            code: 1,
            stdout: "gh: Resource not accessible by integration (HTTP 403)",
          },
          ...REST_OF_THE_READS,
        ],
        { ATOMATON_MACHINERY_ROOT: configDir, FAKE_GH_LOG: log },
      );
      expect(answer.ok).toBe(false);
      // Named, because GitHub's message does not say which call it came from.
      expect(answer.error).toContain("pr view 7");
    } finally {
      cleanUp();
    }
  }, 30_000);

  // A `merge.governed_paths` that cannot be honoured has to stop the merge rather
  // than govern nothing: the setting decides which changes to an agent's own
  // limits fall to a person, so reading it as empty hands back exactly that.
  test("a governed_paths list that can act produces no config problem", () => {
    const { configDir, log, cleanUp } = fixture({
      merge: { governed_paths: [".github/**", "!.github/atomaton/skills/**"] },
    });
    try {
      const answer = gather(
        [{ match: ["pr", "view", "7", "isDraft,author"], stdout: JSON.stringify(PR_VIEW) }, ...REST_OF_THE_READS],
        { ATOMATON_MACHINERY_ROOT: configDir, FAKE_GH_LOG: log },
      );
      expect(answer.gateProblems).toEqual([]);
    } finally {
      cleanUp();
    }
  }, 30_000);

  // The one list the matcher cannot act on: every entry is an exclusion, so
  // nothing is claimed and the exclusion reads as a rule while changing nothing.
  test("a governed_paths list of only exclusions is reported, not silently empty", () => {
    const { configDir, log, cleanUp } = fixture({
      merge: { governed_paths: ["!.github/atomaton/skills/**"] },
    });
    try {
      const answer = gather(
        [{ match: ["pr", "view", "7", "isDraft,author"], stdout: JSON.stringify(PR_VIEW) }, ...REST_OF_THE_READS],
        { ATOMATON_MACHINERY_ROOT: configDir, FAKE_GH_LOG: log },
      );
      const problems = (answer.gateProblems ?? []).join(" ");
      expect(problems).toContain("`merge.governed_paths`");
      expect(problems).toContain("matches nothing");
    } finally {
      cleanUp();
    }
  }, 30_000);
});

/**
 * GitHub's vocabulary, pinned where it is translated.
 *
 * `merge-readiness.ts` decides on the verdict and the outcome and never sees a word
 * from here, so this is the only place a word GitHub adds, renames or changes the
 * meaning of has to be answered. Every case is raw JSON in, translated out.
 */
describe("translating GitHub's words into what the decision reads", () => {
  /** One gather, with `mergeStateStatus` answered as given. */
  function verdictOf(mergeStateStatus: string): string | undefined {
    const { configDir, log, cleanUp } = fixture();
    try {
      return gather(
        [
          { match: ["pr", "view", "7", "isDraft,author"], stdout: JSON.stringify(PR_VIEW) },
          { match: ["pr", "view", "7", "mergeStateStatus"], stdout: JSON.stringify({ mergeStateStatus }) },
          ...REST_OF_THE_READS.filter((rule) => !rule.match.includes("mergeStateStatus")),
        ],
        { ATOMATON_MACHINERY_ROOT: configDir, FAKE_GH_LOG: log },
      ).verdict;
    } finally {
      cleanUp();
    }
  }

  test("each computed merge state is the verdict it means", () => {
    expect(verdictOf("CLEAN")).toBe("clear");
    expect(verdictOf("UNSTABLE")).toBe("unrequired-failure");
    expect(verdictOf("DRAFT")).toBe("draft");
    expect(verdictOf("DIRTY")).toBe("conflicting");
    expect(verdictOf("BEHIND")).toBe("behind");
    expect(verdictOf("BLOCKED")).toBe("blocked");
    expect(verdictOf("UNKNOWN")).toBe("unknown");
    // Read upper-cased, as the decision always read it: the field is documented in
    // capitals and a caller that lowercased on the way in must not get another answer.
    expect(verdictOf("dirty")).toBe("conflicting");
  }, 30_000);

  // Fail closed, and the direction the old default clause had: a word nobody
  // translated must not arrive at the same thing as a clean merge.
  test("a merge state nobody translated is unknown, not clear", () => {
    expect(verdictOf("HAS_HOOKS")).toBe("unknown");
    expect(verdictOf("SOMETHING_GITHUB_ADDED")).toBe("unknown");
  }, 30_000);

  test("check runs are reduced to what they came to, keeping the words for quotation", () => {
    const { configDir, log, cleanUp } = fixture();
    try {
      const answer = gather(
        [
          { match: ["pr", "view", "7", "isDraft,author"], stdout: JSON.stringify(PR_VIEW) },
          ...REST_OF_THE_READS.filter((rule) => !rule.match.includes("commits/abc123/check-runs")),
          {
            match: ["commits/abc123/check-runs"],
            stdout: JSON.stringify({
              check_runs: [
                { name: "green", status: "completed", conclusion: "success" },
                // `skipped` and `neutral` are not failures, whatever the case they
                // arrive in: the comparison has always been case-insensitive.
                { name: "n-a", status: "completed", conclusion: "SKIPPED" },
                { name: "red", status: "completed", conclusion: "cancelled" },
                // Finished with no conclusion at all is a failure, not a pass.
                { name: "empty", status: "completed", conclusion: null },
                // Anything that has not finished is pending, whatever else it carries.
                { name: "slow", status: "in_progress", conclusion: null },
                { name: "queued", status: "queued", conclusion: "success" },
              ],
            }),
          },
        ],
        { ATOMATON_MACHINERY_ROOT: configDir, FAKE_GH_LOG: log },
      );
      expect(answer.checks?.map((verdict) => [verdict.name, verdict.standing, verdict.evidence])).toEqual([
        ["green", "passing", { status: "completed", conclusion: "success" }],
        ["n-a", "passing", { status: "completed", conclusion: "SKIPPED" }],
        ["red", "failing", { status: "completed", conclusion: "cancelled" }],
        ["empty", "failing", { status: "completed", conclusion: null }],
        ["slow", "pending", { status: "in_progress", conclusion: null }],
        ["queued", "pending", { status: "queued", conclusion: "success" }],
      ]);
    } finally {
      cleanUp();
    }
  }, 30_000);

  /**
   * #807, at the read that hid it.
   *
   * `atomaton-check` carried a failing mirror from 11:43:38 and a green re-run of the
   * job at 12:08:33. The listing's default answer is one run per name and it chose the
   * green one, so the context read as satisfied while the ruleset — which accepts only
   * the mirror — went on refusing the merge with `Required status check ... is failing`.
   */
  test("a name carrying several runs is answered by its mirror, not by the newest", () => {
    const { configDir, log, cleanUp } = fixture();
    try {
      const answer = gather(
        [
          { match: ["pr", "view", "7", "isDraft,author"], stdout: JSON.stringify(PR_VIEW) },
          ...REST_OF_THE_READS.filter((rule) => !rule.match.includes("commits/abc123/check-runs")),
          {
            match: ["commits/abc123/check-runs"],
            stdout: JSON.stringify({
              check_runs: [
                {
                  name: "atomaton-check",
                  status: "completed",
                  conclusion: "failure",
                  external_id: "atomaton-mirror",
                  completed_at: "2026-12-01T11:43:38Z",
                  details_url: "https://github.com/o/r/runs/142613649123",
                },
                {
                  name: "atomaton-check",
                  status: "completed",
                  conclusion: "success",
                  external_id: "e2dd6fda-6c07-4b55-a1b7-000000000000",
                  completed_at: "2026-12-01T12:08:33Z",
                },
              ],
            }),
          },
        ],
        { ATOMATON_MACHINERY_ROOT: configDir, FAKE_GH_LOG: log },
      );
      expect(answer.checks).toEqual([
        {
          name: "atomaton-check",
          standing: "failing",
          evidence: { status: "completed", conclusion: "failure" },
          detailsUrl: "https://github.com/o/r/runs/142613649123",
          // The job's own run passed afterwards, so the mirror is behind CI rather
          // than right: that is what the caller dispatches a validation for.
          stale: true,
        },
      ]);
    } finally {
      cleanUp();
    }
  }, 30_000);

  // The same commit once the mirror has caught up: nothing is stale, and a green mirror
  // beside a red job run is not a failure — the ruleset reads the mirror.
  test("a mirror that agrees with CI is not stale, whichever way the job's run went", () => {
    const { configDir, log, cleanUp } = fixture();
    try {
      const answer = gather(
        [
          { match: ["pr", "view", "7", "isDraft,author"], stdout: JSON.stringify(PR_VIEW) },
          ...REST_OF_THE_READS.filter((rule) => !rule.match.includes("commits/abc123/check-runs")),
          {
            match: ["commits/abc123/check-runs"],
            stdout: JSON.stringify({
              check_runs: [
                {
                  name: "atomaton-check",
                  status: "completed",
                  conclusion: "success",
                  external_id: "atomaton-mirror",
                  completed_at: "2026-12-01T12:29:57Z",
                },
                {
                  name: "atomaton-check",
                  status: "completed",
                  conclusion: "failure",
                  external_id: "e2dd6fda-6c07-4b55-a1b7-000000000000",
                  completed_at: "2026-12-01T11:50:00Z",
                },
              ],
            }),
          },
        ],
        { ATOMATON_MACHINERY_ROOT: configDir, FAKE_GH_LOG: log },
      );
      expect(answer.checks?.[0]?.standing).toBe("passing");
      expect(answer.checks?.[0]?.stale).toBe(false);
    } finally {
      cleanUp();
    }
  }, 30_000);

  // Several mirrors and one of them failing is not a name that passed: the ruleset asks
  // once, and this cannot see which run it reads.
  test("the worst of several mirrors speaks for the name", () => {
    const { configDir, log, cleanUp } = fixture();
    try {
      const answer = gather(
        [
          { match: ["pr", "view", "7", "isDraft,author"], stdout: JSON.stringify(PR_VIEW) },
          ...REST_OF_THE_READS.filter((rule) => !rule.match.includes("commits/abc123/check-runs")),
          {
            match: ["commits/abc123/check-runs"],
            stdout: JSON.stringify({
              check_runs: [
                { name: "atomaton-check", status: "completed", conclusion: "success", external_id: "atomaton-mirror", completed_at: "2026-12-01T12:29:57Z" },
                { name: "atomaton-check", status: "completed", conclusion: "failure", external_id: "atomaton-mirror", completed_at: "2026-12-01T11:43:38Z" },
              ],
            }),
          },
        ],
        { ATOMATON_MACHINERY_ROOT: configDir, FAKE_GH_LOG: log },
      );
      expect(answer.checks?.[0]?.standing).toBe("failing");
      // No run of the name that is not a mirror, so nothing says CI has moved on.
      expect(answer.checks?.[0]?.stale).toBe(false);
    } finally {
      cleanUp();
    }
  }, 30_000);

  /**
   * The marker is the whole identification (#836).
   *
   * An empty `external_id` is what a check run posted by another app carries, and it is
   * also what every mirror written before the marker did — which is why it used to be
   * read as a mirror. It is not one: the name then has no mirror, so it is answered the
   * way this read answers a context this repository does not mirror — by the worst of all
   * its runs — and the green run of another app beside it does not soften that, nor make
   * the name stale.
   */
  test("a run without the marker is not a mirror, and does not stand in for one", () => {
    const { configDir, log, cleanUp } = fixture();
    try {
      const answer = gather(
        [
          { match: ["pr", "view", "7", "isDraft,author"], stdout: JSON.stringify(PR_VIEW) },
          ...REST_OF_THE_READS.filter((rule) => !rule.match.includes("commits/abc123/check-runs")),
          {
            match: ["commits/abc123/check-runs"],
            stdout: JSON.stringify({
              check_runs: [
                {
                  name: "atomaton-check",
                  status: "completed",
                  conclusion: "failure",
                  external_id: "",
                  completed_at: "2026-12-01T11:43:38Z",
                },
                {
                  name: "atomaton-check",
                  status: "completed",
                  conclusion: "success",
                  external_id: "e2dd6fda-6c07-4b55-a1b7-000000000000",
                  completed_at: "2026-12-01T12:08:33Z",
                },
              ],
            }),
          },
        ],
        { ATOMATON_MACHINERY_ROOT: configDir, FAKE_GH_LOG: log },
      );
      // The red is not dropped for the green beside it: neither run is the mirror.
      expect(answer.checks?.[0]?.standing).toBe("failing");
      // And nothing says a mirror is behind CI — there is no mirror to be behind it.
      expect(answer.checks?.[0]?.stale).toBe(false);
    } finally {
      cleanUp();
    }
  }, 30_000);
});
