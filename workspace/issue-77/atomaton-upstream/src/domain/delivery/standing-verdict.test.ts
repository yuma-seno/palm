/**
 * standing-verdict.test.ts — the one reading of "what is standing for (commit, context)".
 *
 * Every row a reader can meet is here, because the point of the object is that the
 * answer does not depend on which reader asked: `merge-readiness.ts` refuses on it,
 * `handoff-validation.ts` dispatches on it, and `validate-pull-request.ts` writes the
 * mirror it reads.
 */
import { describe, expect, test } from "bun:test";
import {
  isMirrorCheckRun,
  mirrorCheckRuns,
  standingFor,
  standingVerdict,
  standingVerdicts,
  type ReportedCheckRun,
} from "./standing-verdict.ts";

const CHECK = "atomaton-check";

/** A run of the mirror kind. */
const mirror = (conclusion: string | null, at = "2026-12-01T11:43:38Z", status = "completed"): ReportedCheckRun => ({
  name: CHECK,
  status,
  conclusion,
  external_id: "atomaton-mirror",
  completed_at: at,
});

/** A workflow's own run of the same name: `external_id` is the job's UUID. */
const jobRun = (conclusion: string | null, at = "2026-12-01T12:08:33Z", status = "completed"): ReportedCheckRun => ({
  name: CHECK,
  status,
  conclusion,
  external_id: "e2dd6fda-6c07-4b55-a1b7-000000000000",
  completed_at: at,
});

describe("standingVerdict", () => {
  test("a context with no run of that name is absent, not failing", () => {
    const verdict = standingVerdict([], CHECK);
    expect(verdict.standing).toBe("absent");
    expect(verdict.stale).toBe(false);
  });

  test("a context whose only runs are of another name is absent", () => {
    const other: ReportedCheckRun = { name: "lint", status: "completed", conclusion: "success" };
    expect(standingVerdict([other], CHECK).standing).toBe("absent");
  });

  test("a passing mirror with a failing job run beside it is passing", () => {
    // The ruleset reads the mirror, and #807 measured that a green mirror beside a red
    // job run merges.
    expect(standingVerdict([mirror("success"), jobRun("failure")], CHECK).standing).toBe("passing");
  });

  test("a failing mirror with a green job run beside it is failing, and stale", () => {
    // #807 exactly: the job's run concluded success afterwards and the mirror never
    // caught up, so what a ruleset reads is the old verdict.
    const verdict = standingVerdict([mirror("failure"), jobRun("success")], CHECK);
    expect(verdict.standing).toBe("failing");
    expect(verdict.stale).toBe(true);
    expect(verdict.standing !== "absent" && verdict.evidence.conclusion).toBe("failure");
  });

  test("a green job run that came before the failing mirror is not stale", () => {
    // Nothing says CI has moved on: the mirror is the newer word, and it says no.
    const verdict = standingVerdict([mirror("failure", "2026-12-01T12:08:33Z"), jobRun("success", "2026-12-01T11:43:38Z")], CHECK);
    expect(verdict.standing).toBe("failing");
    expect(verdict.stale).toBe(false);
  });

  test("the worst of several mirrors speaks for the name", () => {
    // Which one a ruleset reads is not visible from here, and a name whose verdict
    // depends on which run is read is not a verdict.
    expect(standingVerdict([mirror("success"), mirror("failure")], CHECK).standing).toBe("failing");
    expect(standingVerdict([mirror("success"), mirror(null, "2026-12-01T12:00:00Z", "in_progress")], CHECK).standing).toBe(
      "pending",
    );
  });

  test("a name with no mirror is answered by its own runs, worst first", () => {
    // A required context this repository does not write: the workflow that does is the
    // only thing on the commit, and it is what a ruleset reads.
    expect(standingVerdict([jobRun("success")], CHECK).standing).toBe("passing");
    expect(standingVerdict([jobRun("success"), jobRun("failure")], CHECK).standing).toBe("failing");
    expect(standingVerdict([jobRun(null, "", "queued")], CHECK).standing).toBe("pending");
  });

  test("which word means which answer, and unfinished beats the field", () => {
    for (const conclusion of ["success", "neutral", "skipped", "SKIPPED"]) {
      expect(standingVerdict([mirror(conclusion)], CHECK).standing, conclusion).toBe("passing");
    }
    for (const conclusion of ["failure", "cancelled", "timed_out", "action_required", null]) {
      expect(standingVerdict([mirror(conclusion)], CHECK).standing, String(conclusion)).toBe("failing");
    }
    // Not finished is pending whatever the conclusion field already says.
    expect(standingVerdict([mirror("success", "", "in_progress")], CHECK).standing).toBe("pending");
  });

  test("the run that spoke is quoted, details url and all", () => {
    const withUrl = { ...mirror("failure"), details_url: "https://github.com/o/r/runs/142613649123" };
    const verdict = standingVerdict([withUrl], CHECK);
    expect(verdict.standing === "absent" ? undefined : verdict.evidence).toEqual({
      status: "completed",
      conclusion: "failure",
    });
    expect(verdict.standing === "absent" ? undefined : verdict.detailsUrl).toBe("https://github.com/o/r/runs/142613649123");
  });
});

describe("standingVerdicts", () => {
  test("one verdict per name the commit carries, in the listing's order", () => {
    const runs: ReportedCheckRun[] = [
      { name: "green", status: "completed", conclusion: "success" },
      { name: "red", status: "completed", conclusion: "failure" },
      { name: "green", status: "completed", conclusion: "success" },
    ];
    expect(standingVerdicts(runs).map((verdict) => [verdict.name, verdict.standing])).toEqual([
      ["green", "passing"],
      ["red", "failing"],
    ]);
  });

  test("a commit with no runs answers no name at all", () => {
    expect(standingVerdicts([])).toEqual([]);
  });
});

describe("standingFor", () => {
  test("a derived verdict is found by name", () => {
    const verdicts = standingVerdicts([jobRun("success")]);
    expect(standingFor(verdicts, CHECK).standing).toBe("passing");
  });

  test("a required context nothing wrote is absent", () => {
    expect(standingFor(standingVerdicts([]), CHECK)).toEqual({ name: CHECK, standing: "absent", stale: false });
  });
});

describe("the mirror, told apart from the workflow's own run", () => {
  test("the marker is the whole identification", () => {
    expect(isMirrorCheckRun({ external_id: "atomaton-mirror" })).toBe(true);
  });

  // Every value here was adopted as a mirror by the rule this replaced — the empty
  // string explicitly, and the near-misses through its trim. An empty `external_id` is
  // also what a check run posted by any other app carries (#836), so adopting it made the
  // identification rest on the writer's manners.
  test("nothing but the marker is", () => {
    for (const id of ["", " ", "atomaton-mirror ", " atomaton-mirror", "atomaton mirror", "another-app"]) {
      expect(isMirrorCheckRun({ external_id: id }), JSON.stringify(id)).toBe(false);
    }
  });

  // A run with no `external_id` at all, which is how a caller that dropped the field
  // would arrive.
  test("a run carrying no external_id is not a mirror", () => {
    expect(isMirrorCheckRun({})).toBe(false);
    expect(isMirrorCheckRun({ external_id: null })).toBe(false);
  });

  test("a writer is handed back the mirrors it may move, with its own run type", () => {
    const listed = [{ ...mirror("failure"), id: 11 }, { ...jobRun("success"), id: 99 }];
    expect(mirrorCheckRuns(listed).map((run) => run.id)).toEqual([11]);
  });
});
