import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { FAKE_GH_IMPL } from "./testing/fake-gh-env.ts";
import { LLM_CONTEXT_TAG, REPORT_HEAD_TAG } from "../../adapters/github/tags.ts";
import {
  hermeticEnv,
  makeConfigDir,
  parseGithubOutput,
  removeTemp,
  runWithFakeGh,
  scriptPath,
  type FakeGhRule,
} from "./testing/harness.ts";
import { DEFAULT_CI_WORKFLOW } from "../../domain/delivery/shipped-workflows.ts";
import { findReusableCiRun, pickDispatchedRun } from "./validate-pull-request.ts";

/**
 * The workflow this fixture's config resolves to: the script reads `checks.your_workflow`
 * with the shipped name as its fallback, and the fixture declares no own workflow.
 *
 * It was a made-up `ci.yml` until #836 moved the name out of the step and into the
 * script. That was harmless while nothing compared it -- `ciDispatchArgs` reads the name
 * to tell a project's own workflow from the shipped one, and the stand-in chose the wrong
 * arm the moment that landed.
 */
const CI = DEFAULT_CI_WORKFLOW;

type Run = Parameters<typeof pickDispatchedRun>[0][number];
type CiRun = Parameters<typeof findReusableCiRun>[0][number];

function run(overrides: Partial<Run> = {}): Run {
  return {
    id: 1,
    status: "completed",
    conclusion: "success",
    head_sha: "abc123",
    // A run of the old form, dispatched AT the head: the title says nothing about it.
    display_title: "Atomaton Check",
    created_at: "2026-08-15T10:00:00Z",
    event: "workflow_dispatch",
    ...overrides,
  };
}

function ciRun(overrides: Partial<CiRun> = {}): CiRun {
  return {
    ...run(),
    path: ".github/workflows/atomaton-check.yml",
    ...overrides,
  };
}

// `gh workflow run` returns nothing identifying the run it started, so it has to
// be recognised afterwards. Everything here is about not adopting the wrong one.
describe("pickDispatchedRun", () => {
  test("finds the run dispatched for this commit", () => {
    const picked = pickDispatchedRun([run({ id: 7 })], "abc123", "2026-08-15T09:59:00Z");
    expect(picked?.id).toBe(7);
  });

  // The case that makes matching on SHA rather than branch worth it: a human
  // pushing to the same branch while an agent works produces a different commit,
  // and its run must not be read as this validation's result.
  test("ignores a run for a different commit on the same branch", () => {
    const picked = pickDispatchedRun([run({ head_sha: "def456" })], "abc123", "2026-08-15T09:59:00Z");
    expect(picked).toBeUndefined();
  });

  test("ignores runs that predate the dispatch", () => {
    const earlier = run({ created_at: "2026-08-15T09:00:00Z" });
    expect(pickDispatchedRun([earlier], "abc123", "2026-08-15T09:59:00Z")).toBeUndefined();
  });

  // A `pull_request` run sits on the same commit, held at `action_required`.
  // Adopting it would read the hold as this validation's verdict.
  test("ignores runs from other events", () => {
    const held = run({ event: "pull_request", status: "completed", conclusion: "action_required" });
    expect(pickDispatchedRun([held], "abc123", "2026-08-15T09:59:00Z")).toBeUndefined();
  });

  test("takes the newest when a commit was validated more than once", () => {
    const runs = [
      run({ id: 1, created_at: "2026-08-15T10:00:00Z" }),
      run({ id: 2, created_at: "2026-08-15T10:05:00Z" }),
    ];
    expect(pickDispatchedRun(runs, "abc123", "2026-08-15T09:59:00Z")?.id).toBe(2);
  });

  test("reports a run that is still going rather than hiding it", () => {
    const picked = pickDispatchedRun([run({ status: "in_progress", conclusion: null })], "abc123", "2026-08-15T09:59:00Z");
    expect(picked?.status).toBe("in_progress");
    expect(picked?.conclusion).toBeNull();
  });

  // The form CI is dispatched in now: the run is on the DEFAULT branch, so `head_sha`
  // is that branch's head and the pull request's commit is only in the title. A reader
  // that still matched `head_sha` would never find the run it started, wait out the
  // timeout, and write a failing check for a commit nothing was wrong with.
  test("finds a run dispatched from the default branch, which names the head in its title", () => {
    const fromDefault = run({
      id: 11,
      head_sha: "defaultbranchhead",
      display_title: "Atomaton Check on abc123",
    });
    expect(pickDispatchedRun([fromDefault], "abc123", "2026-08-15T09:59:00Z")?.id).toBe(11);
  });

  // The other pull request's run of the same workflow: same branch, different commit.
  test("ignores a default-branch dispatch that names a different head", () => {
    const other = run({ head_sha: "defaultbranchhead", display_title: "Atomaton Check on def456" });
    expect(pickDispatchedRun([other], "abc123", "2026-08-15T09:59:00Z")).toBeUndefined();
  });
});

/**
 * CI is dispatched more than once for the same commit -- `create_pr`,
 * `commit_and_push`, a person's `/agent` comment, and `check_merge_readiness` each
 * start a validation -- and each used to run CI again from scratch. This is the
 * reader that lets a validation adopt what is already there instead.
 *
 * Only a pass is adopted (#811). What CI checks depends on the default branch as well
 * as on this tree, so a red run can stay red after main is fixed -- and the head does
 * not move when main does, so nothing ever asks the question again. A failure is
 * therefore re-dispatched, not reported again.
 *
 * Its candidate list spans two events, and #471 is why. A person's `/reviewer` on a
 * pull request whose own `pull_request` run had already gone green dispatched a
 * second run for the same commit and posted "CI is running" under a page of green
 * checks. The green was there; this reader was looking at one event only.
 */
describe("findReusableCiRun", () => {
  const ci = "atomaton-check.yml";

  test("finds a completed run for this commit and workflow", () => {
    const found = findReusableCiRun([ciRun({ id: 9 })], ci, "abc123");
    expect(found?.id).toBe(9);
    expect(found?.conclusion).toBe("success");
  });

  // The whole point: a run that already exists is reused rather than duplicated.
  test("finds a run that is still going, so it can be waited for", () => {
    const found = findReusableCiRun([ciRun({ status: "in_progress", conclusion: null })], ci, "abc123");
    expect(found?.status).toBe("in_progress");
  });

  // A different commit is a different verdict, and reusing it would report the
  // previous head's result as this one's.
  test("ignores a run for a different commit", () => {
    expect(findReusableCiRun([ciRun({ head_sha: "def456" })], ci, "abc123")).toBeUndefined();
  });

  // A repository with its own CI names it in `checks.your_workflow`; a run of the
  // shipped workflow is not that project's verdict.
  test("ignores a run of a different workflow", () => {
    const other = ciRun({ path: ".github/workflows/other.yml" });
    expect(findReusableCiRun([other], ci, "abc123")).toBeUndefined();
  });

  // A `pull_request` run sits on the same commit held at `action_required` -- GitHub
  // holds a workflow a bot's pull request triggered. Adopting it would read the hold
  // as a verdict.
  test("ignores a held pull_request run on the same commit", () => {
    const held = ciRun({ event: "pull_request", conclusion: "action_required" });
    expect(findReusableCiRun([held], ci, "abc123")).toBeUndefined();
  });

  // #471: a person's `/reviewer` arrived on a pull request whose own `pull_request`
  // run was already green. Only `workflow_dispatch` runs were candidates, so that
  // green was invisible, CI was dispatched a second time, and the thread said "CI is
  // running" under a page of green checks.
  test("reuses a green pull_request run for this commit", () => {
    const green = ciRun({ id: 4, event: "pull_request", status: "completed", conclusion: "success" });
    expect(findReusableCiRun([green], ci, "abc123")?.conclusion).toBe("success");
  });

  // #811. A failure is a verdict about something, and not necessarily about this tree:
  // reusing it is what kept a commit red after the default branch it depends on was
  // fixed. The caller dispatches instead.
  test("does not reuse a failed run, whichever event produced it", () => {
    for (const event of ["workflow_dispatch", "pull_request"]) {
      const red = ciRun({ id: 5, event, status: "completed", conclusion: "failure" });
      expect(findReusableCiRun([red], ci, "abc123"), event).toBeUndefined();
    }
  });

  // The three conclusions GitHub reports as not-failing all count as a pass, so a
  // commit whose CI was skipped is not dispatched a second time for nothing.
  test("reuses a run that passed without running", () => {
    for (const conclusion of ["skipped", "neutral"]) {
      const passed = ciRun({ event: "pull_request", status: "completed", conclusion });
      expect(findReusableCiRun([passed], ci, "abc123")?.conclusion, conclusion).toBe(conclusion);
    }
  });

  // A cancelled run was superseded, not judged, so it is no verdict. It must not be
  // waited for either: it is already completed, so there is nothing left to wait on.
  test("ignores a cancelled run", () => {
    const cancelled = ciRun({ event: "pull_request", status: "completed", conclusion: "cancelled" });
    expect(findReusableCiRun([cancelled], ci, "abc123")).toBeUndefined();
  });

  // A `pull_request` run in flight is not waited for. The held one never counts down,
  // so waiting on it would burn the whole timeout and report no conclusion where a
  // dispatch would have answered in minutes.
  test("does not wait for a pull_request run in flight", () => {
    const running = ciRun({ event: "pull_request", status: "in_progress", conclusion: null });
    expect(findReusableCiRun([running], ci, "abc123")).toBeUndefined();
  });

  // A concluded run answers the question whether or not something else is still
  // going: waiting for a second run of the same workflow on the same commit learns
  // nothing.
  test("prefers a concluded run to one still going, whichever is newer", () => {
    const runs = [
      ciRun({ id: 1, event: "pull_request", status: "completed", conclusion: "success", created_at: "2026-08-15T09:00:00Z" }),
      ciRun({ id: 2, status: "in_progress", conclusion: null, created_at: "2026-08-15T10:00:00Z" }),
    ];
    expect(findReusableCiRun(runs, ci, "abc123")?.id).toBe(1);
  });

  // The other half of #811: with the failure out of the way, a run somebody already
  // started is the one worth waiting for. Dispatching a third would duplicate what is
  // already counting down.
  test("waits for a run in flight when the only concluded run failed", () => {
    const runs = [
      ciRun({ id: 1, status: "completed", conclusion: "failure", created_at: "2026-08-15T10:00:00Z" }),
      ciRun({ id: 2, status: "in_progress", conclusion: null, created_at: "2026-08-15T11:00:00Z" }),
    ];
    expect(findReusableCiRun(runs, ci, "abc123")?.id).toBe(2);
  });

  test("takes the newest when the commit has several runs", () => {
    const runs = [
      ciRun({ id: 1, created_at: "2026-08-15T10:00:00Z" }),
      ciRun({ id: 2, created_at: "2026-08-15T10:05:00Z" }),
    ];
    expect(findReusableCiRun(runs, ci, "abc123")?.id).toBe(2);
  });
});

/**
 * The "CI is running" comment, as the whole script posts it with a fake `gh`
 * answering.
 *
 * Neither half of the behaviour is reachable from the pure functions: the reuse
 * decision and the post live in `runCiAndWait`'s poll loop, so these run the script
 * the way the validate workflow does. `--timeout-seconds 1` bounds the wait -- the
 * poll interval is 10s, so one loop iteration is one test's worth, and the timeout
 * path reports "no conclusion" rather than hanging.
 *
 * The runs-list answer is read more than once -- the reuse check, then a poll -- and
 * `attempt` is what makes those different answers: first read, then poll. It is
 * counted per rule in the fake, so the fixtures here are per-test and exact.
 */
describe("notifyCiWaiting, through the whole script", () => {
  const RUN_ID = 4242;
  const HEAD = "abc123def4567890abcdef1234567890abcdef12";

  /** One run as the Actions API lists it. */
  function ciActionRun(status: string, conclusion: string | null, event = "workflow_dispatch"): Record<string, unknown> {
    return {
      id: RUN_ID,
      status,
      conclusion,
      head_sha: HEAD,
      // The title of a run dispatched for this head; empty when the run is GitHub's own
      // `pull_request` run, which records the head in `head_sha` and nothing else.
      display_title: "Atomaton Check on " + HEAD,
      path: `.github/workflows/${CI}`,
      // Far past any test's clock: `pickDispatchedRun` filters `created_at >= since`,
      // and `since` is the script's own start time.
      created_at: "2099-01-01T00:00:00Z",
      event,
    };
  }

  /**
   * The red-verdict fixture: a commit whose CI already concluded failure, and whose
   * re-dispatch concludes failure again.
   *
   * Both halves matter since #811. A failure is no longer adopted, so a red conclusion
   * can only arrive from a run the validation itself dispatched -- and the failed run
   * already on the commit is the shape the reported incident had.
   */
  const redVerdict = { existing: ciActionRun("completed", "failure"), poll: ciActionRun("completed", "failure") };

  interface Validation {
    status: number | null;
    /** Every comment posted, as the `--body` each `gh issue comment` carried. */
    comments: string[];
    /** Every argv `gh` was invoked with, so a missing dispatch is assertable. */
    ghCalls: string[][];
    /** The script's own log, where its warnings and error annotations land. */
    stderr: string;
    out: Record<string, string>;
  }

  /**
   * Run the whole script once.
   *
   * `existing` is what the reuse check (the first runs-list read) sees: a run this
   * validation may adopt or wait for, or nothing when CI must be dispatched.
   *
   * `poll` is what the read inside the wait sees. It is a run still going by default,
   * because `--timeout-seconds 1` ends the wait after one iteration and that is the one
   * shape reached here. A test about a red verdict passes it completed: since #811 a
   * failure is re-asked rather than adopted, so a red conclusion only ever arrives from
   * a run this call dispatched.
   */
  function runValidation(options: {
    existing?: Record<string, unknown>;
    poll?: Record<string, unknown>;
    asked?: boolean;
    /** The ask comment id the workflow passes as `--ask`: what comes down when nobody is dispatched. */
    ask?: number;
    /** The exit code the run is expected to end with. 2 is "the check did not happen" (see the script). */
    exit?: number;
    thread?: unknown[];
    agents?: string[];
    extraRules?: FakeGhRule[];
    headTree?: Record<string, string>;
    /** What `validate-deliverable.ts` would have said when it could not check the tree. */
    cannotCheck?: string;
    /**
     * The two files a real `validate-deliverable.ts` run wrote, used as they are.
     *
     * The fixture below writes both unconditionally, which is what the producer does on
     * every path — and that is exactly the kind of agreement a fixture can fake (#1185).
     * A test about the two halves composing runs the producer instead.
     */
    produced?: { report: string; cannotCheck: string };
  } = {}): Validation {
    const { existing, poll = ciActionRun("in_progress", null), asked = true } = options;
    const thread = options.thread ?? [];
    const agents = options.agents ?? [];
    const extraRules = options.extraRules ?? [];
    const headTreeFiles = options.headTree ?? {};
    // One read, scoped to the workflow. It is NOT filtered by `head_sha` any more: the
    // run this script dispatches is on the default branch, and the commit under test is
    // in its title.
    const runsRule = { match: [`actions/workflows/${CI}/runs`] };
    const runs = (list: Record<string, unknown>[]) => JSON.stringify({ total_count: list.length, workflow_runs: list });
    const rules = [
      // A test's own answers come first: first-match-wins, so an override of one of the
      // fixtures below has to be in front of it.
      ...extraRules,
      // First-match-wins in the fake, so the more specific rules come first: the
      // comments URL contains `issues/7` as a substring, and the runs URL contains
      // both `workflow` and `run`.
      { ...runsRule, stdout: runs(existing ? [existing] : []), attempt: 1 },
      { ...runsRule, stdout: runs([poll]), attempt: 2 },
      // The read past the wait: the sweep that adopts a verdict the last poll slept
      // through. A run still going is the truthful default — the run this validation
      // dispatched is real but not finished — and a test that wants the sweep to find
      // a conclusion overrides this rule ahead of it.
      { ...runsRule, stdout: runs([ciActionRun("in_progress", null)]), attempt: 3 },
      { match: ["repos/o/r/issues/7/comments"], stdout: JSON.stringify(thread) },
      { match: ["repos/o/r/issues/7"], stdout: "just a body" },
      // Two projections of one pull request, so two rules: the commit and base branch
      // this validation works against, and the body the origin agent is read out of.
      {
        match: ["pr", "view", "7", "headRefOid"],
        stdout: JSON.stringify({ headRefOid: HEAD, baseRefName: "main" }),
      },
      { match: ["pr", "view", "7", "body"], stdout: JSON.stringify({ body: "" }) },
      { match: ["repos/o/r/rules/branches/main"], stdout: "[]" },
      { match: ["repos/o/r/commits/"], stdout: "2099-01-01T00:00:00Z" },
      // The declaration read that decides WHICH dispatch form is valid: the workflow
      // GitHub would run, at the default branch. `--yaml` is what keeps this rule off
      // the dispatch below, which names the same file without asking for the file.
      {
        match: ["workflow", "view", CI, "--yaml"],
        stdout: "on:\n  workflow_dispatch:\n    inputs:\n      pr_head:\n        required: true\n",
      },
      // The dispatch itself, in either form the declaration above licenses: the head
      // commit as an input, or -- where the input is not declared yet -- the branch.
      { match: ["-f", "pr_head="], stdout: "" },
      { match: ["workflow", "run", CI, "--repo"], stdout: "" },
    ];
    const dir = mkdtempSync(join(tmpdir(), "atomaton-validate-"));
    // No `checks.your_workflow`: the SHIPPED check workflow, which is the arm #832
    // changed -- every dispatch form it can reach is decided by the declaration read
    // below. A project's own workflow has its own pair of shapes, and
    // `dispatch-targets.test.ts` is where those are asserted.
    const configDir = makeConfigDir({});
    try {
      const report = options.produced?.report ?? join(dir, "deliverable-report");
      const cannotCheck = options.produced?.cannotCheck ?? join(dir, "deliverable-cannot-check");
      if (options.produced === undefined) {
        writeFileSync(report, "");
        // The other answer the same check gives: empty is "it ran", and a sentence is why it
        // could not. Absent would mean the step never ran, which the script refuses.
        writeFileSync(cannotCheck, options.cannotCheck ?? "");
      }
      const defDir = join(dir, "agent-definitions");
      mkdirSync(defDir);
      // A `/<agent>` line is only a request when a definition exists for it, so a
      // test that expects a dispatch has to give the name one.
      for (const agent of agents) writeFileSync(join(defDir, `${agent}.md`), "");
      // The pull request's own tree, as the workflow checks it out. Empty unless a
      // test is about what a tree carrying conflict markers does.
      const headTreeDir = join(dir, "pr-head");
      mkdirSync(headTreeDir);
      for (const [path, content] of Object.entries(headTreeFiles)) {
        mkdirSync(dirname(join(headTreeDir, path)), { recursive: true });
        writeFileSync(join(headTreeDir, path), content);
      }
      const outputFile = join(dir, "out");
      writeFileSync(outputFile, "");
      const result = runWithFakeGh(
        scriptPath("validate-pull-request.ts"),
        [
          "--repo", "o/r",
          "--number", "7",
          "--branch", "atomaton/issue-7",
          "--def-dir", defDir,
          "--deliverable-report", report,
          "--cannot-check", cannotCheck,
          "--head-tree", headTreeDir,
          "--asked-by-person", asked ? "true" : "false",
          ...(options.ask === undefined ? [] : ["--ask", String(options.ask)]),
          "--timeout-seconds", "1",
        ],
        { rules, env: { GITHUB_OUTPUT: outputFile, ATOMATON_MACHINERY_ROOT: configDir } },
      );
      if (result.status !== (options.exit ?? 0)) throw new Error(`script failed: ${result.stderr}`);
      const comments = result.ghCalls
        .filter((call) => call[0] === "issue" && call[1] === "comment")
        .map((call) => call[call.indexOf("--body") + 1] ?? "");
      return {
        status: result.status,
        comments,
        ghCalls: result.ghCalls,
        stderr: result.stderr,
        out: parseGithubOutput(readFileSync(outputFile, "utf8")),
      };
    } finally {
      removeTemp(dir);
      removeTemp(configDir);
    }
  }

  const waiting = (bodies: string[]): string | undefined =>
    bodies.find((body) => body.includes("CI is running on this pull request"));

  const dispatchedCi = (calls: string[][]): boolean =>
    calls.some((call) => call[0] === "workflow" && call[1] === "run");

  /** The argv of the one `gh workflow run` this validation issued. */
  const dispatchArgs = (calls: string[][]): string[] | undefined =>
    calls.find((call) => call[0] === "workflow" && call[1] === "run");

  // The whole point of moving the comment off the workflow side: the most common
  // case for a person's `/agent` on a pull request was a CI run that had already
  // finished, and the old comment promised a wait that did not exist. A reused run
  // says nothing -- the person's command is the record, and the verdict is seconds
  // old.
  test("a reused run posts nothing", () => {
    const v = runValidation({ existing: ciActionRun("completed", "success") });
    expect(v.comments).toEqual([]);
    expect(v.out.conclusion).toBe("success");
  });

  /**
   * The pull request `create_pr` opens with `reviewer: ""` (#821): green CI, no agent
   * named, a thread nothing else holds. The verdict says so as a step output, and the
   * workflow moves the turn labels on it — `atomaton/waiting-for-person` on,
   * `atomaton/in-progress` off — which is the half a board or a filter can read.
   */
  test("green with nobody named reports the hand-over to a person", () => {
    const v = runValidation({ existing: ciActionRun("completed", "success") });
    expect(v.out.next_agent).toBe("");
    expect(v.out.hand_to_person).toBe("true");
  });

  // Red deliberately does NOT report it. The label write runs the hand-off check
  // (#632), which dispatches a validation for a required check that is failing on the
  // head — on red, every time — and that validation's verdict would land here again.
  // Nothing to hand over either where the thread never reported: the checks are a
  // failure, which is a different thing to tell a person than this output carries.

  // Each test below that reaches the poll loop waits out one 10s interval inside the
  // script -- the sleep is hardcoded, so the bound here is 3x it plus startup.
  const WAIT = 30_000;

  test("a red verdict reports no hand-over, so the label write cannot loop", () => {
    const v = runValidation({ ...redVerdict });
    expect(v.out.hand_to_person).toBe("false");
  }, WAIT);

  test("a run that never reported reports no hand-over", () => {
    const v = runValidation({ asked: false });
    expect(v.out.conclusion).toBe("");
    expect(v.out.hand_to_person).toBe("false");
  }, WAIT);

  // #471, as the whole script meets it: a person's `/reviewer` on a pull request
  // whose own `pull_request` run was already green. Nothing is dispatched, nothing is
  // announced, and the green decides the verdict -- where before, that run was not a
  // candidate, CI was started a second time, and "CI is running" appeared under a page
  // of green checks.
  test("a green pull_request run on the head is reused instead of dispatched again", () => {
    const v = runValidation({ existing: ciActionRun("completed", "success", "pull_request") });
    expect(waiting(v.comments), "no wait is left to describe").toBeUndefined();
    expect(v.comments).toEqual([]);
    expect(dispatchedCi(v.ghCalls), "the same head is not run twice").toBe(false);
    expect(v.out.conclusion).toBe("success");
  });

  // The held run is the one shape that must not be mistaken for a verdict: it never
  // executed, so whatever its conclusion says, CI has not judged this commit. It must
  // also not be waited on -- it never counts down -- so this dispatches and waits for
  // its own run.
  test("a held pull_request run is not a verdict and does not block a dispatch", () => {
    const v = runValidation({ existing: ciActionRun("completed", "action_required", "pull_request") });
    expect(dispatchedCi(v.ghCalls), "the hold is not a verdict, so CI is dispatched").toBe(true);
  }, WAIT);

  test("a run dispatched by this validation is announced, with its run URL", () => {
    const v = runValidation();
    const notice = waiting(v.comments);
    expect(notice, "the waiting comment is posted").toBeDefined();
    expect(notice).toContain(LLM_CONTEXT_TAG.write("exclude"));
    expect(notice).toContain(`https://github.com/o/r/actions/runs/${RUN_ID}`);
    expect(notice).toContain("Its result decides who works next");
    // The sentence is the fact, not a promise: what the result dispatches is
    // decided by the result.
    expect(notice).not.toContain("reviewer");
    expect(notice).not.toContain("engineer");
  }, WAIT);

  // The dispatch that replaced `--ref <the pull request's branch>`. Dispatching at the
  // branch runs that branch's own copy of the workflow and of every script it calls, so
  // a pull request judges itself -- and a self-applied release across a rename broke
  // exactly there. The default branch's workflow runs instead, and the commit under
  // test travels as an input.
  test("CI is dispatched from the default branch, with the head commit as its input", () => {
    const v = runValidation({ asked: false });
    const argv = dispatchArgs(v.ghCalls) ?? [];
    expect(argv, "the run takes its workflow file from the default branch").not.toContain("--ref");
    expect(argv, "and is told which commit to check out").toContain(`pr_head=${HEAD}`);
  }, WAIT);

  /**
   * The release a default branch cannot answer that way: its copy of the check workflow
   * does not declare `pr_head`, so a dispatch naming it would be refused and a dispatch
   * AT the pull request's branch would run that branch's own copy of the workflow -- the
   * pull request judging itself. That fallback was silent (#832), so it is a refusal now:
   * nothing is started, the required check fails, and the brief says which read answered
   * what.
   *
   * A pull request refused this way must not be mergeable, so the checks are failing and
   * the brief carries the reason as its sentence -- `dispatch-refused`, not
   * `deliverable-invalid`: nothing is wrong with this pull request's own `.github/atomaton/`,
   * and that headline would send its reader to the wrong tree.
   */
  test("a default branch that does not declare the input fails the check instead of dispatching at the branch", () => {
    const v = runValidation({
      asked: false,
      extraRules: [
        { match: ["workflow", "view", CI, "--yaml"], stdout: "on:\n  workflow_dispatch: {}\n" },
        // One required context, so the mirror loop writes exactly one check.
        {
          match: ["repos/o/r/rules/branches/main"],
          stdout: JSON.stringify([
            {
              type: "required_status_checks",
              parameters: { required_status_checks: [{ context: "atomaton-check" }] },
            },
          ]),
        },
        { match: ["POST", "check-runs"], stdout: "{}" },
      ],
    });
    expect(dispatchedCi(v.ghCalls), "no form can check this commit out").toBe(false);
    expect(v.stderr).toContain("::error::");
    // Failing checks, so the merge is blocked: what a rule set reads is the mirror this
    // script writes, and there is no CI conclusion behind this one.
    const written = v.ghCalls.filter((call) => call.includes("POST") && call.join(" ").includes("check-runs"));
    expect(written.length).toBe(1);
    expect(written[0]?.join(" ")).toContain("conclusion=failure");
    // And the reason reaches the thread, as the brief's own sentence: it is the only thing
    // that says what to do, and it must not be dressed as a defect in the pull request's
    // `.github/atomaton/`, which is not where the fault is.
    expect(v.comments.length).toBe(1);
    expect(v.comments[0]).toContain("does not declare the pr_head input");
    expect(v.comments[0]).not.toContain("internally consistent");
    expect(v.out.verdict_passed).toBe("false");
  }, WAIT);

  /**
   * The other kind of refusal, and the one that must NOT become the pull request's
   * verdict: the declaration could not be read at all. No run exists, so nothing is
   * written on the pull request — a failed read reported as a red check would be this
   * script inventing a verdict. `atomaton-validate-pr` reserves exit codes above 1 for
   * exactly this: the check did not happen.
   */
  test("a declaration that cannot be read ends the run with exit 2 and writes nothing", () => {
    const v = runValidation({
      asked: false,
      exit: 2,
      extraRules: [{ match: ["workflow", "view", CI, "--yaml"], code: 1, stdout: "HTTP 404: Not Found" }],
    });
    expect(dispatchedCi(v.ghCalls)).toBe(false);
    expect(v.stderr).toContain("::error::");
    expect(v.stderr).toContain(`could not read ${CI} at the default branch`);
    expect(v.comments).toEqual([]);
    expect(v.ghCalls.some((call) => call.includes("POST") && call.join(" ").includes("check-runs"))).toBe(false);
    expect(v.out).toEqual({});
  }, WAIT);

  /**
   * The deliverable check that could not be performed at all (#1185).
   *
   * An old tree — one from a release whose asset carries no config declaration — is nobody's
   * defect, and it is still nobody's pass: no merge may rest on a check that did not happen.
   * What must NOT happen is the job dying on it, which is what the reporter found: no check
   * written, no comment, and a person's `/reviewer` left on the thread with nothing behind
   * it. So it is a verdict like every other one that dispatches nobody — failing checks, one
   * comment carrying the reason, and no CI run.
   */
  test("a deliverable that could not be checked writes failing checks and says why", () => {
    const v = runValidation({
      asked: false,
      cannotCheck: "v0.37.0's release asset carries no .github/atomaton-runtime/config-declaration.json",
    });
    expect(dispatchedCi(v.ghCalls), "there is no pipeline to run against a tree nothing can judge").toBe(false);
    // Failing, so the merge is blocked: what the ruleset reads is the mirror this script
    // writes, and a check that did not happen must not leave that context passing.
    const written = v.ghCalls.filter((call) => call.includes("POST") && call.join(" ").includes("check-runs"));
    expect(written.length).toBeGreaterThan(0);
    for (const call of written) expect(call.join(" ")).toContain("conclusion=failure");
    // The reason reaches the thread in the one comment, and it is not dressed as a defect in
    // the pull request's own `.github/atomaton/`, which was never checked at all.
    expect(v.comments.length).toBe(1);
    expect(v.comments[0]).toContain("could not be checked");
    expect(v.comments[0]).toContain("config-declaration.json");
    expect(v.comments[0]).not.toContain("internally consistent");
    expect(v.out.verdict_passed).toBe("false");
    expect(v.out.next_agent).toBe("");
    expect(v.out.hand_to_person).toBe("false");
    // The workflow reads this to keep the no-conclusion hand-back away: `conclusion` is
    // empty here too, and the two states are not the same absence.
    expect(v.out.cannot_check).toBe("true");
  }, WAIT);

  /**
   * The two halves composed, on the state this issue is actually about (#1185).
   *
   * Every other test here hands the verdict script a report file the producer's exit-2 path
   * used not to write — a fixture writing both files cannot tell "the refusals compose" from
   * "the workflow still dies at the next step". Measured by the reviewer of the first version
   * of this change: the deliverable step passed on the reason and `validate-pull-request.ts`
   * exited 1 at "no deliverable report", with nothing written — the state #1185 reports.
   *
   * So the producer runs for real, on a tree that cannot say which release it is, and its two
   * files are the verdict script's two inputs.
   */
  test("what the producer writes for a tree it cannot check is what the verdict script reads", () => {
    const tree = mkdtempSync(join(tmpdir(), "atomaton-composed-"));
    const report = join(tree, "deliverable-problems");
    const cannotCheck = join(tree, "deliverable-cannot-check");
    try {
      // No `.github/atomaton-release.json`: the rules a config is judged by are the release's,
      // and this tree names none — the shape of a pull request from an older release.
      const produced = spawnSync(
        "bun",
        ["run", scriptPath("validate-deliverable.ts"), "--root", tree, "--report", report, "--cannot-check", cannotCheck],
        { encoding: "utf8", env: hermeticEnv() },
      );
      expect(produced.status, produced.stderr).toBe(2);
      // Both, and the report empty: the next step refuses to run without it.
      expect(readFileSync(report, "utf8")).toBe("");
      expect(readFileSync(cannotCheck, "utf8")).toContain("is missing");

      const v = runValidation({ asked: false, produced: { report, cannotCheck } });
      expect(v.comments.length, "the reason reaches the thread").toBe(1);
      expect(v.comments[0]).toContain("could not be checked");
      expect(v.out.cannot_check).toBe("true");
      expect(dispatchedCi(v.ghCalls)).toBe(false);
    } finally {
      removeTemp(tree);
    }
  }, WAIT);

  // The ordinary validation, where the check ran: the file exists and is empty, and nothing
  // about it reaches the verdict.
  test("a check that ran says nothing about itself", () => {
    const v = runValidation({ asked: false });
    expect(v.out.cannot_check).toBe("false");
    expect(v.comments.join("\n")).not.toContain("could not be checked");
  }, WAIT);

  test("a run already going for this commit is announced, with its run URL", () => {
    const v = runValidation({ existing: ciActionRun("in_progress", null) });
    const notice = waiting(v.comments);
    expect(notice, "the waiting comment is posted").toBeDefined();
    expect(notice).toContain(`https://github.com/o/r/actions/runs/${RUN_ID}`);
  }, WAIT);

  // An agent's push starts the same validation and must not get the comment: the
  // tool that started the validation already told the agent, and a comment per push
  // would be noise on the thread the agent is working in.
  test("the same run asked for by an agent posts no waiting comment", () => {
    const v = runValidation({ asked: false });
    expect(waiting(v.comments)).toBeUndefined();
    // What is suppressed is the waiting comment only -- the verdict still reports.
    // With the sweep, the read past the wait finds the dispatched run still going, so
    // the verdict is no-conclusion and the one comment here says that.
    expect(v.comments.length).toBe(1);
    expect(v.comments[0]).toContain("CI never reported a conclusion");
  }, WAIT);

  // The empty conclusion still has facts attached: the run it dispatched is real and
  // visible, so the comment names it instead of the old bare "a human should look",
  // which read as if nothing was running when in fact the run had just gone quiet.
  test("a no-conclusion brief names the run that is still going", () => {
    const v = runValidation({ asked: false });
    expect(v.comments[0]).toContain("Run still in progress");
    expect(v.comments[0]).toContain(`https://github.com/o/r/actions/runs/${RUN_ID}`);
    expect(v.comments[0]).not.toContain("Failing run:");
  }, WAIT);

  /**
   * A run GitHub calls `completed` with no conclusion in it: the run exists, the wait is
   * over, and no answer came out. It reaches the verdict with an empty conclusion like a
   * search that found nothing does — and the comment carries its URL, so the two must not
   * be worded the same. Denying this run's existence is the same contradiction #1158 is
   * about, one arm further in.
   */
  test("a run that completed without a conclusion is named, not denied", () => {
    const finished = JSON.stringify({ total_count: 1, workflow_runs: [ciActionRun("completed", null)] });
    const v = runValidation({
      asked: false,
      extraRules: [{ match: [`actions/workflows/${CI}/runs`], stdout: finished, attempt: 2 }],
    });
    const brief = v.comments[0] ?? "";
    expect(brief).toContain("finished without recording a conclusion");
    expect(brief).not.toContain("could not be found");
    expect(brief).toContain("Run finished without a conclusion");
    expect(brief).toContain(`https://github.com/o/r/actions/runs/${RUN_ID}`);
    expect(v.out.ci_run).toBe(String(RUN_ID));
  }, WAIT);

  /**
   * The hisho PR #116 shape (#1158), which is what the line above used to get wrong: the
   * run never left Actions' queue, the wait ran out, and the brief called it "still in
   * progress" — a claim about a run that had not started. What the run was doing is in
   * the status the wait's last read returned, so the brief is written from that.
   */
  test("a run that never left the queue is reported as queued, not in progress", () => {
    const queued = JSON.stringify({ total_count: 1, workflow_runs: [ciActionRun("queued", null)] });
    const v = runValidation({
      asked: false,
      extraRules: [
        { match: [`actions/workflows/${CI}/runs`], stdout: queued, attempt: 2 },
        { match: [`actions/workflows/${CI}/runs`], stdout: queued, attempt: 3 },
      ],
    });
    const brief = v.comments[0] ?? "";
    expect(brief).toContain("Run still queued");
    expect(brief).not.toContain("Run still in progress");
    expect(brief).toContain(`https://github.com/o/r/actions/runs/${RUN_ID}`);
    // What happened, that the machinery is what closed the check, and what to do.
    expect(brief).toContain("never started");
    expect(brief).toContain("recorded a failing check on this commit");
    expect(brief).toContain("Comment `/<agent>`");
    // The expiry that follows reads this run itself: it cannot guess an id.
    expect(v.out.ci_run).toBe(String(RUN_ID));
  }, WAIT);

  // The other side of the same read: a wait whose run was never found names no run at
  // all, and the brief says that rather than describing a state it did not see.
  test("a wait that found no run at all names none", () => {
    const v = runValidation({
      asked: false,
      extraRules: [{ match: [`actions/workflows/${CI}/runs`], stdout: JSON.stringify({ total_count: 0, workflow_runs: [] }), attempt: 3 }],
    });
    expect(v.comments[0]).toContain("could not be found");
    expect(v.comments[0]).not.toContain("Run still");
    expect(v.out.ci_run).toBe("");
  }, WAIT);

  // The measured shape behind the sweep: run 46879864483 on PR #859's first head
  // took 34m18s against the 1800s its validation waited, expired at ~12:47, and
  // finished green four minutes after its machinery had posted "a human should look"
  // -- a failing check was written on a commit that did pass, and nothing ever read
  // the late verdict. One more read past the wait turns the timing into the verdict.
  test("a conclusion that arrived after the wait ended is adopted", () => {
    const v = runValidation({
      asked: false,
      extraRules: [
        // The run, as the sweep past the timeout finds it: same run, finished, green.
        {
          match: [`actions/workflows/${CI}/runs`],
          stdout: JSON.stringify({ total_count: 1, workflow_runs: [ciActionRun("completed", "success")] }),
          attempt: 3,
        },
      ],
    });
    expect(v.out.conclusion).toBe("success");
    expect(v.comments.some((body) => body.includes("CI never reported a conclusion"))).toBe(false);
  }, WAIT);

  /**
   * The head carries the verdict whatever the base branch requires (#910).
   *
   * The dispatched check run's jobs post their own check runs on the commit the
   * workflow ran at -- the default branch's -- so the head the pull request holds
   * never sees them. Where the base branch's ruleset requires nothing,
   * `requiredContexts` is empty and the mirror loop used to write nothing at all: a
   * stacked pull request's round could pass CI entirely and leave the head with an
   * empty list, which every reader that convened on it (`get_check_runs` from a run,
   * the merge machinery, a person) then reported as "no check ever ran".
   *
   * The fixture is the incident's own shape: `rules/branches/main` answers `[]`, the
   * commit carries no mirror yet, and the write answers OK.
   */
  test("the verdict is mirrored on the head even where the base requires no checks", () => {
    const v = runValidation({
      existing: ciActionRun("completed", "success"),
      asked: false,
      extraRules: [
        { match: ["repos/o/r/commits/", "filter=all"], stdout: JSON.stringify({ total_count: 0, check_runs: [] }) },
        { match: ["POST", "check-runs"], stdout: "{}" },
      ],
    });
    expect(v.out.conclusion).toBe("success");
    const written = v.ghCalls.filter((call) => call.includes("POST") && call.join(" ").includes("check-runs"));
    expect(written.length).toBe(1);
    expect(written[0]?.join(" ")).toContain("name=atomaton-check");
    expect(written[0]?.join(" ")).toContain(`head_sha=${HEAD}`);
    expect(written[0]?.join(" ")).toContain("external_id=atomaton-mirror");
    expect(written[0]?.join(" ")).toContain("conclusion=success");
  }, WAIT);

  // A base branch whose ruleset names a context of its own: that requirement is
  // mirrored first, and CHECK_JOB_NAME goes beside it, so the machinery's own
  // verdict is on the head too.
  test("a base that requires its own context gets that name and the machinery's name mirrored", () => {
    const v = runValidation({
      existing: ciActionRun("completed", "success"),
      asked: false,
      extraRules: [
        {
          match: ["repos/o/r/rules/branches/main"],
          stdout: JSON.stringify([
            { type: "required_status_checks", parameters: { required_status_checks: [{ context: "their-ci" }] } },
          ]),
        },
        { match: ["repos/o/r/commits/", "filter=all"], stdout: JSON.stringify({ total_count: 0, check_runs: [] }) },
        { match: ["POST", "check-runs"], stdout: "{}" },
      ],
    });
    const written = v.ghCalls.filter((call) => call.includes("POST") && call.join(" ").includes("check-runs"));
    expect(written.length).toBe(2);
    expect(written.some((call) => call.join(" ").includes("name=their-ci"))).toBe(true);
    expect(written.some((call) => call.join(" ").includes("name=atomaton-check"))).toBe(true);
  }, WAIT);

  /**
   * A green verdict on a thread a run already holds starts nothing. The thread's
   * next word is that run's own report, and this workflow posts nothing on the
   * verdict -- no dispatch, and no notice either.
   *
   * The in-flight thread is the #546 shape: a chain dispatch the run claimed and
   * has not reported on.
   */
  test("a run already holding the thread dispatches nobody and posts nothing", () => {
    const v = runValidation({
      existing: ciActionRun("completed", "success"),
      thread: [
        { id: 1, body: "<!-- atomaton:dispatch=engineer -->\nAtomaton: `engineer` starting.", user: { type: "Bot" } },
        { id: 2, body: "<!-- atomaton:took=1 run=4 -->", user: { type: "Bot" } },
      ],
    });
    expect(v.out.conclusion).toBe("success");
    expect(v.out.next_agent).toBe("");
    // A run holds the turn, so no label claims a person does.
    expect(v.out.hand_to_person).toBe("false");
    expect(v.comments).toEqual([]);
  }, WAIT);

  /**
   * The command a verdict dispatches nobody for (#822).
   *
   * A person's `/<agent>` on a pull request reaches no runner: this validation is the
   * only thing that would ever have turned it into one — the dispatch step is gated on
   * `next_agent`, and nothing else listens for that comment. Where the verdict
   * dispatches nobody, the command is left behind looking exactly like a request still
   * waiting for its turn, which is what the reporter of #822 found: a `/reviewer` whose
   * turn a `/engineer` fifteen seconds later had already taken.
   *
   * So the last thing the script does with the ask is take it down, with the verdict's
   * own summary as the reason. The brief a red verdict posts goes first — it is what
   * whoever reads the pull request next needs — and only a person's ask is touched:
   * the take-down checks the author, the body and the thread itself.
   */
  describe("the ask a verdict dispatches nobody for", () => {
    const COMMAND = (id: number) => ({ id, body: "/reviewer", user: { type: "User" } });

    /** The ask's own comment as the API answers one by id, and the DELETE that follows. */
    const askRules = (id: number): FakeGhRule[] => [
      // First: the fake is first-match-wins on substrings, and a rule for the comment's
      // path answers a DELETE on that path as well.
      { match: ["api", "--method", "DELETE"], stdout: "" },
      { match: ["api", `repos/o/r/issues/comments/${id}`], stdout: JSON.stringify({ body: "/reviewer", login: "mocha", type: "User" }) },
    ];

    const removed = (calls: string[][]): boolean => calls.some((call) => call.includes("DELETE"));

    test("a green verdict with nothing to dispatch removes it, and says why", () => {
      const v = runValidation({
        existing: ciActionRun("completed", "success"),
        thread: [COMMAND(9)],
        ask: 9,
        extraRules: askRules(9),
      });
      expect(v.out.next_agent).toBe("");
      expect(removed(v.ghCalls)).toBe(true);
      const notice = v.comments.find((body) => body.includes("/reviewer")) ?? "";
      expect(notice).toContain("atomaton:quotes=9");
      expect(notice).toContain("@mocha");
      expect(notice).toContain("nothing was dispatched");
    }, WAIT);

    /**
     * The residue the reporter found, in the one case where nothing else would ever look at
     * it: the validation could not reach a verdict, so it died, and the `/reviewer` stayed on
     * the thread looking exactly like a request still waiting for its turn (#1185).
     */
    test("a deliverable that could not be checked takes the command down with the reason", () => {
      const v = runValidation({
        thread: [COMMAND(9)],
        ask: 9,
        extraRules: askRules(9),
        cannotCheck: "v0.37.0's release asset carries no .github/atomaton-runtime/config-declaration.json",
      });
      expect(v.out.next_agent).toBe("");
      expect(removed(v.ghCalls), "the command is a request nothing is coming for").toBe(true);
      const notice = v.comments.find((body) => body.includes("atomaton:quotes=9")) ?? "";
      expect(notice).toContain("Your `/reviewer` command will never be run");
      expect(notice).toContain("config-declaration.json");
    }, WAIT);

    test("a red verdict posts its brief first and the take-down after", () => {
      const v = runValidation({ ...redVerdict, thread: [COMMAND(9)], ask: 9, extraRules: askRules(9) });
      expect(v.out.next_agent).toBe("");
      expect(removed(v.ghCalls)).toBe(true);
      expect(v.comments[0]).toContain("CI concluded failure");
      expect(v.comments[1]).toContain("atomaton:quotes=9");
    }, WAIT);

    test("an ask a run took up in the meantime is kept", () => {
      // The claim is the record of work that started: the comment it answers stays.
      const v = runValidation({
        existing: ciActionRun("completed", "success"),
        thread: [COMMAND(9), { id: 10, body: "<!-- atomaton:took=9 run=4 -->", user: { type: "Bot" } }],
        ask: 9,
        extraRules: askRules(9),
      });
      expect(removed(v.ghCalls)).toBe(false);
    }, WAIT);

    test("a validation no person asked for removes nothing", () => {
      // The ask is a `waiting` ending `create_pr` left, or a push's comment: machinery,
      // and the author check would refuse it anyway. This is the cheap narrowing.
      const v = runValidation({
        existing: ciActionRun("completed", "success"),
        thread: [COMMAND(9)],
        ask: 9,
        asked: false,
        extraRules: askRules(9),
      });
      expect(removed(v.ghCalls)).toBe(false);
    }, WAIT);
  });

  /**
   * The hold the machinery put on the pull request while this validation ran (#965).
   *
   * A validation's own markers — `commit_and_push`'s push comment, `create_pr`'s hold
   * comment, `check_merge_readiness`'s marker — say the turn is the machinery's: no run has claimed anything ON the pull
   * request, so without them its thread reads as a person's for the whole check, and a
   * comment made there is kept for a verdict that is already on its way. They have to come
   * down on the verdict that dispatches nobody, or the newest event stays `asked` for good
   * and EVERY later comment is removed with a notice to wait for a run nobody asked for.
   */
  describe("the hold the validation ran under", () => {
    const HOLD = (id: number) => ({
      id,
      body:
        "<!-- atomaton:llm-context=exclude -->\n" +
        "<!-- atomaton:hold=validation -->\n" +
        "Atomaton: CI is running on this pull request; the result routes what happens next.",
      user: { type: "Bot" },
    });
    const askingRules: FakeGhRule[] = [{ match: ["api", "--method", "DELETE"], stdout: "" }];
    const deleted = (calls: string[][], id: number): boolean =>
      calls.some((call) => call.includes("DELETE") && call.join(" ").includes(`comments/${id}`));

    test("a verdict that dispatches nobody takes it down", () => {
      // Green, and nothing to dispatch: the pull request's turn is a person's again, so
      // the marker that said otherwise is taken back.
      const v = runValidation({
        existing: ciActionRun("completed", "success"),
        thread: [HOLD(11)],
        extraRules: askingRules,
      });
      expect(v.out.next_agent).toBe("");
      expect(deleted(v.ghCalls, 11)).toBe(true);
    }, WAIT);

    test("a hold a run claimed is the record of a run that started, and stays", () => {
      // `commit_and_push`'s push comment is both the hold and the ask the re-validated
      // run claims: deleting it would erase what the re-push did.
      const v = runValidation({
        existing: ciActionRun("completed", "success"),
        thread: [HOLD(11), { id: 12, body: "<!-- atomaton:took=11 run=4 -->\nAtomaton: claimed this turn.", user: { type: "Bot" } }],
        extraRules: askingRules,
      });
      expect(v.out.next_agent).toBe("");
      expect(deleted(v.ghCalls, 11)).toBe(false);
    }, WAIT);

    test("a verdict that dispatches an agent leaves the hold to the run it starts", () => {
      // A request that survived the hold (written before it, or the guard's own race), so
      // the verdict dispatches. The hold stays where it is: the run it starts is the
      // machinery still holding this pull request's turn.
      const v = runValidation({
        existing: ciActionRun("completed", "success"),
        thread: [{ id: 9, body: "/reviewer", user: { type: "User" } }, HOLD(11)],
        agents: ["reviewer"],
        extraRules: askingRules,
      });
      expect(v.out.next_agent).toBe("reviewer");
      expect(deleted(v.ghCalls, 11)).toBe(false);
    }, WAIT);
  });

  /**
   * A red verdict posts its brief -- what CI concluded, and the failing run's URL --
   * and nothing else. It used to be followed by a second comment telling a person
   * that no agent had been dispatched; that comment is gone, and the brief is the
   * one thing left on the pull request.
   */
  test("a red verdict posts its brief and nothing else", () => {
    const v = runValidation({ ...redVerdict });
    expect(v.out.next_agent).toBe("");
    expect(v.comments.length).toBe(1);
    expect(v.comments[0]).toContain("CI concluded failure");
  }, WAIT);

  /**
   * #811, through the whole script: the failure a commit already carries is not the
   * answer. Reusing it is what left a pull request red after the default branch it
   * depends on was fixed, because the head does not move when the default branch does --
   * a person re-ran the old job by hand to get past it. So CI is dispatched again.
   */
  test("a failed run on the head is re-asked instead of reused", () => {
    const v = runValidation({ ...redVerdict });
    expect(dispatchedCi(v.ghCalls), "the old failure is not reused").toBe(true);
    expect(v.stderr).not.toContain("reusing CI run");
    expect(v.out.conclusion).toBe("failure");
  }, WAIT);

  /**
   * Red meets the same gate as green, through the whole script (#616).
   *
   * A call waiting on the pull request is what a red verdict dispatches, and the
   * name is the thread's -- here a person's `/engineer` comment -- not the opener's.
   * The brief is still posted, once: the run that starts reads what failed from it,
   * and its summary carries no line addressed to a person, because that summary is
   * the context a run starts with.
   */
  test("a red verdict dispatches the call the thread is waiting with", () => {
    const v = runValidation({
      ...redVerdict,
      thread: [{ id: 1, body: "/engineer", user: { type: "User" } }],
      agents: ["engineer"],
    });
    expect(v.out.next_agent).toBe("engineer");
    expect(v.out.summary).not.toContain("Comment /");
    expect(v.comments.length).toBe(1);
    expect(v.comments[0]).toContain("CI concluded failure");
  }, WAIT);

  /**
   * #1041, through the whole script: the verdict reads the thread after CI and decides
   * "nobody was dispatched"; the brief is written seconds later, and a parallel
   * validation can have dispatched a run in between — the run's claim is on the thread,
   * and the brief would tell a person to ask for a fix under it. So the sentence passes
   * the shared handover judgment on a read taken at the post, and where the thread has
   * moved it says what the thread says instead.
   */
  test("a failure brief does not say nobody was dispatched over a run that claimed the turn", () => {
    const v = runValidation({
      ...redVerdict,
      ask: 400,
      thread: [
        { id: 400, body: "/engineer", user: { type: "User" } },
        { id: 401, body: "<!-- atomaton:took=400 run=77 -->\nAtomaton: claimed this turn.", user: { type: "Bot" } },
      ],
    });
    expect(v.out.next_agent).toBe("");
    expect(v.comments.length).toBe(1);
    expect(v.comments[0]).toContain("A run already holds the turn");
    expect(v.comments[0]).toContain("atomaton:took=400");
    expect(v.comments[0]).not.toContain("Nobody was dispatched");
  }, WAIT);

  /**
   * The other side of it: no newer claim, so the judgment stands and the brief keeps the
   * decision-time words — a person really is the one the verdict handed the node to.
   */
  test("a failure brief keeps its words when the thread has not moved", () => {
    const v = runValidation({
      ...redVerdict,
      ask: 400,
      thread: [{ id: 400, body: "/engineer", user: { type: "User" } }],
    });
    expect(v.out.next_agent).toBe("");
    expect(v.comments.length).toBe(1);
    expect(v.comments[0]).toContain("Nobody was dispatched to fix it.");
  }, WAIT);

  /**
   * The ask a validation was started for is not always a turn event: `open_base_edit_pr`
   * posts its ask as a plain comment (`withLLMContext("exclude", …)` — no machinery hold,
   * no `/agent` line), so `eventOf` never reads it as one. The shared judgment used to ask
   * "is the anchor the thread's newest turn event" and answered "no" on a thread that had
   * not moved, so the brief dropped the decided words — the `Comment /<agent>` sentence
   * included — and said a newer turn was standing there, which the thread does not carry.
   */
  test("an ask that is no turn event keeps the decided words", () => {
    const v = runValidation({
      ...redVerdict,
      ask: 500,
      thread: [
        {
          id: 500,
          body: "Atomaton: opened this pull request from `atomaton/update-v0.2.0`. Running CI; the result routes what happens next.",
          user: { type: "Bot" },
        },
      ],
    });
    expect(v.out.next_agent).toBe("");
    expect(v.comments.length).toBe(1);
    expect(v.comments[0]).toContain("Nobody was dispatched to fix it.");
    expect(v.comments[0]).not.toContain("A newer turn is on the thread");
  }, WAIT);

  /**
   * A tree carrying conflict markers is waiting, not failing (#674).
   *
   * The update machinery leaves markers where a release and this tree both changed a
   * file, and the checks then report on a half-merged tree -- which reads on the pull
   * request as an unexplained red. The comment says which of the two it is, names the
   * files, and leaves the verdict alone: the check stays red, because a tree with
   * markers must not be mergeable.
   */
  describe("a tree carrying conflict markers", () => {
    /** What `git merge-file` writes, which is what the update machinery commits. */
    const MARKED = "<<<<<<< ours\nbase_branch: main\n=======\nbase_branch: trunk\n>>>>>>> theirs\n";
    const required = {
      match: ["repos/o/r/rules/branches/main"],
      stdout: JSON.stringify([
        { type: "required_status_checks", parameters: { required_status_checks: [{ context: "atomaton-check" }] } },
      ]),
    };
    const markerComment = (bodies: string[]): string | undefined =>
      bodies.find((body) => body.includes("waiting for its conflict markers"));
    /** Another commit: the head as it stands after a resolution push during the wait. */
    const RESOLVED_HEAD = "def456abc1237890abcdef1234567890abcdef12";

    test("says it is waiting and names the files, instead of reporting a failure", () => {
      const v = runValidation({
        ...redVerdict,
        headTree: { "src/marked.ts": `const a = 1;\n${MARKED}` },
      });
      const notice = markerComment(v.comments);
      expect(notice, "the waiting comment is posted").toBeDefined();
      expect(notice).toContain("`src/marked.ts`");
      expect(notice).toContain("the checks run their real judgement on the resolved tree");
      // One comment, and it is not the failure brief: what broke and which agent to ask
      // for a fix are not the next things here.
      expect(v.comments.length).toBe(1);
      expect(v.comments[0]).not.toContain("CI concluded failure");
      // The verdict is untouched: the checks still say the tree failed.
      expect(v.out.conclusion).toBe("failure");
      expect(v.out.verdict_passed).toBe("false");
    }, WAIT);

    // The scan changes what is said, not what runs: a marker tree still gets a real
    // check, so it is red rather than merely unjudged.
    test("CI is still dispatched for a marker tree", () => {
      const v = runValidation({ headTree: { "src/marked.ts": MARKED } });
      expect(dispatchedCi(v.ghCalls), "the check still runs").toBe(true);
      expect(markerComment(v.comments), "the waiting comment is posted").toBeDefined();
      // The brief for a run that never reported is replaced, not joined.
      expect(v.comments.some((body) => body.includes("CI never reported a conclusion"))).toBe(false);
    }, WAIT);

    test("the mirrored check is still written as failing", () => {
      const v = runValidation({
        ...redVerdict,
        extraRules: [required, { match: ["POST", "check-runs"], stdout: "{}" }],
        headTree: { "src/marked.ts": MARKED },
      });
      const written = v.ghCalls.filter((call) => call.includes("POST") && call.join(" ").includes("check-runs"));
      expect(written.length).toBe(1);
      expect(written[0]?.join(" ")).toContain("conclusion=failure");
      expect(markerComment(v.comments)).toBeDefined();
    }, WAIT);

    // Green is not a reason to stay quiet: a tree that can merge with markers in it is
    // worse than a red one, and the person reading the pull request needs to know the
    // check they are looking at did not judge the work.
    test("says it is waiting even when the check passed", () => {
      const v = runValidation({
        existing: ciActionRun("completed", "success"),
        headTree: { "docs/guide.md": MARKED },
      });
      const notice = markerComment(v.comments);
      expect(notice).toBeDefined();
      expect(notice).toContain("`docs/guide.md`");
      expect(notice).not.toContain("Failing run:");
    }, WAIT);

    // A file that only quotes a marker line is prose about conflicts, not a conflict.
    test("a tree with no markers gets the failure brief as before", () => {
      const v = runValidation({
        ...redVerdict,
        headTree: { "README.md": "Resolve the `<<<<<<< ours` lines first.\n" },
      });
      expect(markerComment(v.comments)).toBeUndefined();
      expect(v.comments.length).toBe(1);
      expect(v.comments[0]).toContain("CI concluded failure");
    }, WAIT);

    /**
     * #1042: the scan is of the tree checked out at the start of the run, and the notice
     * is written after the CI wait. A person resolving the markers and pushing in that
     * window moves the head, and the notice's file list is then the old commit's — the
     * pull request reads as waiting for markers that are not there any more. So the head
     * is read again at the post, and where it moved nothing is posted: the new head's own
     * validation is the one that can say whether IT is waiting.
     */
    test("a head that moved while CI ran gets no marker notice", () => {
      const v = runValidation({
        ...redVerdict,
        headTree: { "src/marked.ts": MARKED },
        extraRules: [
          // The head as this run scanned it, then the head as it stands at the post.
          { match: ["pr", "view", "7", "headRefOid"], attempt: 1, stdout: JSON.stringify({ headRefOid: HEAD, baseRefName: "main" }) },
          { match: ["pr", "view", "7", "headRefOid"], attempt: 2, stdout: JSON.stringify({ headRefOid: RESOLVED_HEAD, baseRefName: "main" }) },
        ],
      });
      expect(markerComment(v.comments), "the stale file list is not posted").toBeUndefined();
      expect(v.comments).toEqual([]);
      expect(v.stderr).toContain("head moved");
    }, WAIT);
  });

  /**
   * The report is one comment per head (#995).
   *
   * A head is validated more than once — `create_pr`, `commit_and_push`, a person's
   * `/agent`, `check_merge_readiness`, a re-validation after a token blip — and each
   * entrance posted a fresh copy of the same brief. The marker notice was worse: it had
   * no duplicate check at all, so an unresolved tree re-posted it in full every round.
   *
   * The head is the slot. A later validation of the same commit edits the report the
   * earlier one left, whichever of the two reports it now is; a new commit gets a comment
   * of its own, and the old one stays as the record of what that commit was told.
   */
  describe("the report comment, one per head", () => {
    /** Another commit, so "a different head" is a real value rather than an absent tag. */
    const OTHER_HEAD = "def456abc1237890abcdef1234567890abcdef12";
    const MARKED = "<<<<<<< ours\nbase_branch: main\n=======\nbase_branch: trunk\n>>>>>>> theirs\n";

    /** A report comment as the machinery wrote and a later validation reads it back. */
    const report = (id: number, head: string, text: string, type = "Bot") => ({
      id,
      body: [LLM_CONTEXT_TAG.write("include"), REPORT_HEAD_TAG.write(head), text].join("\n"),
      user: { type },
    });

    /** Every edit made to a comment on the thread, as argv. */
    const edits = (v: Validation): string[][] =>
      v.ghCalls.filter((call) => call.some((arg) => arg.includes("issues/comments/")) && call.includes("PATCH"));

    test("a head validated again edits its report instead of posting another", () => {
      const v = runValidation({
        ...redVerdict,
        thread: [report(55, HEAD, "Atomaton: CI concluded failure on an earlier round.")],
        extraRules: [{ match: ["--method", "PATCH"], stdout: "{}" }],
      });
      expect(v.comments, "no second comment").toEqual([]);
      const patched = edits(v);
      expect(patched.length).toBe(1);
      expect(patched[0]?.join(" ")).toContain("issues/comments/55");
      expect(patched[0]?.join(" ")).toContain("CI concluded failure");
      // The verdict still reaches the thread it was already on, and says the same head.
      expect(patched[0]?.join(" ")).toContain(REPORT_HEAD_TAG.write(HEAD));
    }, WAIT);

    test("with no report for this head yet, one is posted carrying its head", () => {
      const v = runValidation({ ...redVerdict });
      expect(v.comments.length).toBe(1);
      expect(v.comments[0]).toContain(REPORT_HEAD_TAG.write(HEAD));
      expect(edits(v)).toEqual([]);
    }, WAIT);

    // The history stays: a comment about a commit that is no longer the head is the
    // record of what that commit was told, and moving it would rewrite it.
    test("a report written for another head is left alone, and this head gets its own", () => {
      const v = runValidation({
        ...redVerdict,
        thread: [report(55, OTHER_HEAD, "Atomaton: CI concluded failure on an earlier round.")],
      });
      expect(v.comments.length).toBe(1);
      expect(v.comments[0]).toContain(REPORT_HEAD_TAG.write(HEAD));
      expect(edits(v)).toEqual([]);
    }, WAIT);

    // A person quoting the tag is prose about the format, and editing their comment is
    // not something a marker inside it licenses.
    test("a person's comment carrying the tag is not edited", () => {
      const v = runValidation({
        ...redVerdict,
        thread: [report(56, HEAD, "Quoting the machinery's marker, as people do.", "User")],
      });
      expect(v.comments.length).toBe(1);
      expect(edits(v)).toEqual([]);
    }, WAIT);

    // The marker notice IS this head's report: it replaces the brief in place rather than
    // standing beside it, so a re-validation of an unresolved tree is told once.
    test("the conflict-marker notice takes over this head's brief in place", () => {
      const v = runValidation({
        ...redVerdict,
        thread: [report(55, HEAD, "Atomaton: CI concluded failure on an earlier round.")],
        headTree: { "src/marked.ts": MARKED },
        extraRules: [{ match: ["--method", "PATCH"], stdout: "{}" }],
      });
      expect(v.comments, "no second comment").toEqual([]);
      const patched = edits(v);
      expect(patched.length).toBe(1);
      expect(patched[0]?.join(" ")).toContain("issues/comments/55");
      expect(patched[0]?.join(" ")).toContain("waiting for its conflict markers");
      expect(patched[0]?.join(" ")).not.toContain("CI concluded failure");
    }, WAIT);

    // A read that cannot answer is not "no report yet": the report still has to land, and
    // the duplicate it may leave is the cheaper mistake -- the same trade the check-run
    // mirror makes (#632, #807).
    //
    // `attempt: 3` is this comment's own read. One red verdict reads the thread three
    // times -- the routing gate's, the hold markers' take-down, and this one -- and the
    // report is the last.
    test("a thread that cannot be read posts the report as a new comment, and says so", () => {
      const v = runValidation({
        ...redVerdict,
        thread: [report(55, HEAD, "Atomaton: CI concluded failure on an earlier round.")],
        // The fourth read of the thread, and the one this test is about: the routing
        // gate's, the hold markers' take-down, the failure brief's own judgment
        // (#1041) — then the report's, which is the one that decides to post afresh.
        extraRules: [{ match: ["repos/o/r/issues/7/comments"], code: 1, stdout: "HTTP 404: Not Found", attempt: 4 }],
      });
      expect(v.comments.length).toBe(1);
      expect(v.comments[0]).toContain("CI concluded failure");
      expect(v.stderr).toContain("so the report is posted as a new comment");
    }, WAIT);

    test("an edit that does not land posts the report instead, with a warning", () => {
      const v = runValidation({
        ...redVerdict,
        thread: [report(55, HEAD, "Atomaton: CI concluded failure on an earlier round.")],
        extraRules: [{ match: ["PATCH"], code: 1, stdout: "HTTP 404: Not Found" }],
      });
      expect(v.comments.length).toBe(1);
      expect(v.comments[0]).toContain("CI concluded failure");
      expect(v.stderr).toContain("so a new one is posted");
    }, WAIT);
  });

  /**
   * The mirror is the only check a ruleset accepts (see the script's header), and a
   * write that failed used to be a warning with a green exit: the run looked fine, the
   * head commit carried no required check, and the pull request went to a person who
   * could not merge it (#632). It is retried once now, and a second failure is an error
   * annotation naming the check.
   *
   * The exit code still does not follow the failure. The steps after this one read this
   * script's outputs through `if:`, so a red step would take the verdict with it — and
   * the verdict is written either way.
   */
  describe("the mirrored check", () => {
    /** One required context on the base branch, so the mirror loop writes exactly one. */
    const required = {
      match: ["repos/o/r/rules/branches/main"],
      stdout: JSON.stringify([
        { type: "required_status_checks", parameters: { required_status_checks: [{ context: "atomaton-check" }] } },
      ]),
    };

    const posts = (v: Validation): string[][] =>
      v.ghCalls.filter((call) => call.includes("POST") && call.join(" ").includes("check-runs"));

    const patches = (v: Validation): string[][] =>
      v.ghCalls.filter((call) => call.includes("PATCH") && call.join(" ").includes("check-runs"));

    /** Every write, whichever verb made it. */
    const writes = (v: Validation): string[][] => [...posts(v), ...patches(v)];

    /** What the list read answers: the check runs already on the commit. */
    const listed = (runs: Record<string, unknown>[]) => ({
      match: ["repos/o/r/commits/", "filter=all"],
      stdout: JSON.stringify({ total_count: runs.length, check_runs: runs }),
    });

    /** A check run as the list read reports one. The marker is what makes it a mirror. */
    const listedRun = (id: number, conclusion: string, externalId = "atomaton-mirror") => ({
      id,
      name: "atomaton-check",
      status: "completed",
      conclusion,
      external_id: externalId,
    });

    test("a write that fails once is retried, and the check is written", () => {
      const v = runValidation({
        existing: ciActionRun("completed", "success"),
        asked: false,
        extraRules: [
          required,
          { match: ["POST", "check-runs"], code: 1, stdout: "HTTP 502", attempt: 1 },
          { match: ["POST", "check-runs"], stdout: "{}" },
        ],
      });
      expect(posts(v).length).toBe(2);
      expect(v.stderr).toContain("retrying once");
      expect(v.stderr).toContain('wrote check "atomaton-check" as success');
    }, WAIT);

    /**
     * #807: a validation used to `POST` a check run every time, so one commit carried a
     * run per validation and none of them was ever revisited. The verdict a ruleset reads
     * was therefore not necessarily the newest one — a failing mirror from before a CI
     * re-run outlived the green re-run, and the merge API answered `Required status check
     * atomaton-check is failing` with both of them on the head.
     *
     * So the mirror of a commit and context is one run, and a later verdict moves it.
     */
    test("an existing mirror is moved to the verdict rather than duplicated", () => {
      const v = runValidation({
        existing: ciActionRun("completed", "success"),
        asked: false,
        extraRules: [
          required,
          listed([listedRun(11, "failure")]),
          { match: ["--method", "PATCH"], stdout: "{}" },
        ],
      });
      expect(posts(v).length, "nothing is created").toBe(0);
      expect(patches(v).length).toBe(1);
      expect(patches(v)[0]?.join(" ")).toContain("check-runs/11");
      expect(patches(v)[0]?.join(" ")).toContain("conclusion=success");
      expect(v.stderr).toContain('updated check "atomaton-check" as success');
    });

    // A head the old behaviour left with several mirrors is repaired by the next
    // validation: whichever of them a ruleset reads has to say the same thing, and which
    // one it reads is not visible from here.
    test("every stale mirror of the name is brought to the verdict", () => {
      const v = runValidation({
        existing: ciActionRun("completed", "success"),
        asked: false,
        extraRules: [
          required,
          listed([
            listedRun(11, "failure"),
            listedRun(12, "failure", "atomaton-mirror"),
            listedRun(13, "success", "atomaton-mirror"),
            // A job's own run: `external_id` is its UUID, and it is not this script's to write.
            listedRun(99, "success", "b6b1f2d4-0000-4000-8000-000000000000"),
          ]),
          { match: ["--method", "PATCH"], stdout: "{}" },
        ],
      });
      const touched = patches(v).map((call) => call.find((arg) => arg.startsWith("repos/o/r/check-runs/")));
      expect(touched).toEqual(["repos/o/r/check-runs/11", "repos/o/r/check-runs/12"]);
    });

    test("a mirror already at the verdict is left alone", () => {
      const v = runValidation({
        existing: ciActionRun("completed", "success"),
        asked: false,
        extraRules: [required, listed([listedRun(11, "success")])],
      });
      expect(writes(v).length).toBe(0);
      expect(v.stderr).toContain('check "atomaton-check" is already success');
    });

    // The commit the incident was about had no mirror at all under the old name rule, so
    // creation still has to work — and the run it makes carries the marker a later
    // validation recognises it by.
    test("with no mirror on the commit one is created, marked as the mirror", () => {
      const v = runValidation({
        existing: ciActionRun("completed", "success"),
        asked: false,
        extraRules: [required, listed([]), { match: ["POST", "check-runs"], stdout: "{}" }],
      });
      expect(posts(v).length).toBe(1);
      expect(posts(v)[0]?.join(" ")).toContain("external_id=atomaton-mirror");
      expect(patches(v).length).toBe(0);
    });

    // A read that cannot answer is not "no mirror yet": the write still has to happen,
    // or the commit is left with no required check at all (#632).
    test("a list read that fails still writes the check", () => {
      const v = runValidation({
        existing: ciActionRun("completed", "success"),
        asked: false,
        extraRules: [
          required,
          { match: ["repos/o/r/commits/", "filter=all"], code: 1, stdout: "HTTP 404: Not Found" },
          { match: ["POST", "check-runs"], stdout: "{}" },
        ],
      });
      expect(posts(v).length).toBe(1);
      expect(v.stderr).toContain("could not list the check runs");
    });

    test("a write that keeps failing is an error naming the check, and the run still ends green", () => {
      const v = runValidation({
        existing: ciActionRun("completed", "success"),
        asked: false,
        extraRules: [required, { match: ["POST", "check-runs"], code: 1, stdout: "HTTP 500" }],
      });
      expect(v.status).toBe(0);
      expect(posts(v).length).toBe(2);
      expect(v.stderr).toContain("::error::");
      expect(v.stderr).toContain('"atomaton-check"');
      // The outputs the steps after this one read are still written.
      expect(v.out.conclusion).toBe("success");
      expect(v.out.verdict_passed).toBe("true");
    }, WAIT);
  });
});
