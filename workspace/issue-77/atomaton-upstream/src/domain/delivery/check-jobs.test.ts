/**
 * The one list `checks` is made of.
 *
 * Both callers of `resolveChecks` hold the whole `checks` section — the planning job
 * reads it from the default branch, the validator from the pull request's — so what is
 * worth testing here is that the list inside it is read the same way from either, and
 * that a problem names the line its author has to go and edit.
 */
import { describe, expect, test } from "bun:test";
import { NO_CHECKS, resolveChecks } from "./check-jobs.ts";

const ONE = { name: "verify", commands: ["bun test"] };

describe("resolveChecks", () => {
  test("reads the one list", () => {
    const { jobs, problems } = resolveChecks({ jobs: [ONE] });
    expect(problems).toEqual([]);
    expect(jobs.map((job) => job.name)).toEqual(["verify"]);
  });

  test("declaring none is not a fault", () => {
    for (const section of [undefined, null, {}, { jobs: [] }]) {
      expect(resolveChecks(section)).toEqual({ jobs: [], problems: [] });
    }
  });

  /** A problem names the line the author has to go and edit, not the portability name. */
  test("a malformed entry is reported under `checks.jobs`", () => {
    const { problems } = resolveChecks({ jobs: [{ name: "Cloud Names", commands: ["x"] }] });
    expect(problems[0]).toContain("checks.jobs[0]");
  });

  /**
   * Two jobs with one name is a check nobody can attribute a failure to. Reported
   * rather than resolved here, because choosing one of them would be this reader
   * deciding what runs.
   */
  test("one name declared twice is reported, and the second entry is dropped", () => {
    const { jobs, problems } = resolveChecks({ jobs: [ONE, ONE] });
    expect(jobs.map((job) => job.name)).toEqual(["verify"]);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("checks.jobs[1]");
    expect(problems[0]).toContain("'verify' is declared more than once");
  });
});

/**
 * The line an adopter reads when their required check has been passing every pull
 * request without looking at one. Said as what it costs them, and with the two ways
 * out, because that is the moment they are looking.
 */
test("the empty-list warning names the file, the key and both exits", () => {
  expect(NO_CHECKS).toContain(".github/atomaton/config.yaml");
  expect(NO_CHECKS).toContain("checks.jobs");
  expect(NO_CHECKS).toContain("checks.your_workflow");
});
