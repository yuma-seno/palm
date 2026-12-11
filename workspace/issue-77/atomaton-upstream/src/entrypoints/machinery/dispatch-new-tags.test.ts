import { describe, expect, test } from "bun:test";
import { rmSync } from "node:fs";
import { runWaitOptions } from "../../adapters/github/workflow-runs.ts";
import { parseBefore, TAGS_BEFORE_VAR } from "./dispatch-new-tags.ts";
import { makeConfigDir, runWithFakeGh, scriptPath, type FakeGhRule } from "./testing/harness.ts";

/**
 * The endpoint's shape, as `readTags` asks for it: the ref and the commit it names.
 * The sha is what a containment check needs, so it travels with every tag.
 */
const refs = (...tags: string[]) => tags.map((tag) => `refs/tags/${tag} sha-${tag}`).join("\n");

/** What the fake `gh` answers for the run the dispatch is supposed to have started. */
interface FakeRun {
  /** `gh run list` stdout. */
  readonly list: string;
  /** `gh run view` stdout. */
  readonly view: string;
}

/**
 * The dispatched run, as this script now finds it: by the NAME `run-name` gives it.
 * The run holds the default branch, whatever ref it deploys, so `--branch` cannot
 * tell one deployment from another (#813).
 */
const named = (id: number, ref: string, status: string, conclusion: string | null) => ({
  databaseId: id,
  status,
  conclusion,
  displayTitle: `Atomaton Deploy tag ${ref}`,
});

/**
 * A page with another ref's run on it as well, because that is what the real one looks
 * like: every dispatch of this workflow shares the default branch, so the only thing
 * telling two deployments apart is the name. The run that is not the tag asked for is
 * here to be walked past, not found.
 */
const successRun = (id = 7): FakeRun => ({
  list: JSON.stringify([
    named(id + 1, "refs/tags/v1.1.0", "queued", null),
    named(id, "refs/tags/v1.0.0", "in_progress", null),
    named(id + 2, "refs/heads/main", "completed", "success"),
  ]),
  view: JSON.stringify({ databaseId: id, status: "completed", conclusion: "success" }),
});

/**
 * Run with a config of the test's own, rather than in this repository's checkout.
 *
 * The dispatch reads `deploy.your_workflow` now — which is the fix, and which makes
 * the ambient `config.yaml` an input. A test that let the repository's own file
 * answer would pass here and say nothing about an adopter's.
 *
 * The wait is one attempt, so the test exercises the answer rather than the clock:
 * nothing sleeps between a first and a last poll that are the same poll. The run it
 * waits for is the fake's, not a real one.
 */
function dispatch(
  before: string,
  tagsNow: string | { code: number },
  config: Record<string, unknown> = {},
  run: FakeRun = successRun(),
) {
  const listing =
    typeof tagsNow === "string"
      ? { match: ["api", "matching-refs/tags"], stdout: tagsNow }
      : { match: ["api", "matching-refs/tags"], code: tagsNow.code, stdout: "" };
  const dir = makeConfigDir(config);
  try {
    return runWithFakeGh(scriptPath("dispatch-new-tags.ts"), ["--repo", "o/r"], {
      cwd: dir,
      rules: [
        listing,
        { match: ["run", "list"], stdout: run.list },
        { match: ["run", "view"], stdout: run.view },
        { match: ["workflow", "run"], stdout: "" },
      ],
      env: {
        [TAGS_BEFORE_VAR]: before,
        ATOMATON_RUN_WAIT_ATTEMPTS: "1",
        ATOMATON_RUN_WAIT_INTERVAL_MS: "1",
      },
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * The refs this script dispatched a deployment for.
 *
 * The ref is an INPUT now, not `--ref`: the run is started at the default branch so
 * that the workflow and its scripts are merged ones, and the ref being deployed
 * travels as data (#813).
 */
const dispatched = (calls: string[][]) =>
  calls
    .filter((call) => call[0] === "workflow")
    .map((call) => {
      const at = call.indexOf("-f");
      const input = at >= 0 ? call.slice(at + 1).find((arg) => arg.startsWith("ref=")) : undefined;
      return input ? input.slice("ref=".length) : "";
    });

/** The dispatch argv, for the shipped workflow. */
const sent = (calls: string[][]) => calls.find((call) => call[0] === "workflow") ?? [];

/** The polls of the dispatched run, which is what the wait's bound is spent on. */
const views = (calls: string[][]) => calls.filter((call) => call[0] === "run" && call[1] === "view");

/** `gh run view --json databaseId,status,conclusion` output for run 42. */
const runJson = (status: string, conclusion: string | null) =>
  JSON.stringify({ databaseId: 42, status, conclusion });

/**
 * Run the script over one new tag, with the wait seams set and the answers its polls
 * should get.
 *
 * Three polls is enough to tell "spent the bound" from "gave up on the first answer",
 * and a millisecond between them keeps the suite from sleeping through the real
 * interval. Run 42 is the one the dispatch found.
 */
function waiting(view: FakeGhRule[], env: Record<string, string> = {}) {
  const dir = makeConfigDir({});
  try {
    return runWithFakeGh(scriptPath("dispatch-new-tags.ts"), ["--repo", "o/r"], {
      cwd: dir,
      rules: [
        { match: ["api", "matching-refs/tags"], stdout: refs("v1.0.0") },
        {
          match: ["run", "list"],
          stdout: JSON.stringify([
            { databaseId: 42, status: "in_progress", conclusion: null, displayTitle: "Atomaton Deploy tag refs/tags/v1.0.0" },
          ]),
        },
        ...view,
        { match: ["workflow", "run"], stdout: "" },
      ],
      env: {
        [TAGS_BEFORE_VAR]: "[]",
        ATOMATON_RUN_WAIT_ATTEMPTS: "3",
        ATOMATON_RUN_WAIT_INTERVAL_MS: "1",
        ...env,
      },
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * The fifth instance of the hole `dispatch-targets.ts` names four of: GitHub starts
 * no workflow run for events its own token triggers. A deployment that cuts a
 * release tags with GITHUB_TOKEN, so `on_tag` never fired for it.
 */
describe("dispatch-new-tags.ts", () => {
  test("a tag the deployment created starts a deploy run for that tag", () => {
    const r = dispatch(JSON.stringify(["v1.0.0"]), refs("v1.0.0", "v1.1.0"));
    expect(r.status).toBe(0);
    expect(dispatched(r.ghCalls)).toEqual(["refs/tags/v1.1.0"]);
    const run = r.ghCalls.find((call) => call[0] === "workflow") ?? [];
    expect(run).toContain("atomaton-deploy.yml");
    expect(run).toContain("trigger=tag");
  });

  /**
   * The bug this script had while it built its own `gh workflow run`: it named
   * `atomaton-deploy.yml` outright and sent `trigger=tag` unconditionally, so a
   * project that had named its own deployment workflow would have had the wrong
   * workflow started with an input it does not declare. `dispatchCd` answered the
   * same question correctly two files away.
   */
  test("a project's own deployment workflow is the one started, and gets no `trigger`", () => {
    const r = dispatch("[]", refs("v1.0.0"), { deploy: { your_workflow: "cd.yml" } });
    expect(r.status).toBe(0);
    const run = r.ghCalls.find((call) => call[0] === "workflow") ?? [];
    expect(run).toContain("cd.yml");
    expect(run).not.toContain("atomaton-deploy.yml");
    expect(run.join(" "), "only the shipped workflow understands why it was started").not.toContain("trigger=");
  });

  test("several are dispatched, one run each", () => {
    const r = dispatch("[]", refs("v1.0.0", "v1.1.0"));
    expect(r.status).toBe(0);
    expect(dispatched(r.ghCalls)).toEqual(["refs/tags/v1.0.0", "refs/tags/v1.1.0"]);
    // Each dispatch names its own ref, and none says `--ref`: the run is started at the
    // default branch so that the workflow and its scripts are merged ones (#813).
    for (const call of r.ghCalls.filter((candidate) => candidate[0] === "workflow")) {
      expect(call.join(" ")).not.toContain("--ref");
      expect(call).toContain("trigger=tag");
    }
  });

  /**
   * The #507 defect: the merge-side run went green when GitHub accepted the
   * dispatch, while the tag's own run was still queued and the release it would
   * publish did not exist. Green has to mean the run finished.
   */
  test("it waits for the dispatched run, and reads how it ended", () => {
    const r = dispatch("[]", refs("v1.0.0"));
    expect(r.status).toBe(0);
    expect(r.ghCalls.some((call) => call[0] === "run" && call[1] === "view")).toBe(true);
  });

  /**
   * The bound is 420 polls ten seconds apart, and an unset interval was read as
   * zero: 420 reads with no sleep between them spent the bound in minutes and called
   * a deploy that was still building unreadable. A wait that gives up must also say
   * what it kept seeing, because the person who recovers from it has nothing else.
   */
  describe("the wait for the dispatched run", () => {
    test("a run still in progress spends the whole bound, then reports what it saw", () => {
      const r = waiting([{ match: ["run", "view"], stdout: runJson("in_progress", null) }]);
      expect(r.status).toBe(1);
      expect(views(r.ghCalls)).toHaveLength(3);
      expect(r.stderr).toContain("the last of 3 polls read status 'in_progress', conclusion 'none'");
      expect(r.stderr).toContain("https://github.com/o/r/actions/runs/42");
    });

    test("a run that finishes before the bound is published, not reported unreadable", () => {
      const r = waiting([
        { match: ["run", "view"], attempt: 1, stdout: runJson("in_progress", null) },
        { match: ["run", "view"], attempt: 2, stdout: runJson("completed", "success") },
      ]);
      expect(r.status).toBe(0);
      expect(views(r.ghCalls)).toHaveLength(2);
      expect(r.stderr).toContain("Deployed v1.0.0");
    });

    test("a read that never produced the run still says how many polls and where to look", () => {
      const r = waiting([{ match: ["run", "view"], code: 1 }]);
      expect(r.status).toBe(1);
      expect(r.stderr).toContain("none of 3 polls could read it");
      expect(r.stderr).toContain("https://github.com/o/r/actions/runs/42");
    });
  });

  test("a tag deployment that ended red fails this job", () => {
    const r = dispatch("[]", refs("v1.0.0"), {}, {
      list: JSON.stringify([named(9, "refs/tags/v1.0.0", "in_progress", null)]),
      view: JSON.stringify({ databaseId: 9, status: "completed", conclusion: "failure" }),
    });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("ended 'failure'");
  });

  test("a run that never appears fails rather than reporting success", () => {
    const r = dispatch("[]", refs("v1.0.0"), {}, { list: "[]", view: "{}" });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("Could not start a deployment");
  });

  /** The ordinary case: most deployments tag nothing, and must say nothing. */
  test("a deployment that tagged nothing dispatches nothing", () => {
    const r = dispatch(JSON.stringify(["v1.0.0"]), refs("v1.0.0"));
    expect(r.status).toBe(0);
    expect(dispatched(r.ghCalls)).toEqual([]);
    expect(r.stderr).toContain("created no tags");
  });

  test("a repository with no tags at all is not a repository that just made none", () => {
    const r = dispatch("[]", "");
    expect(r.status).toBe(0);
    expect(dispatched(r.ghCalls)).toEqual([]);
  });

  /**
   * A dispatch that does not happen is a production deployment that does not
   * happen, and nothing else would notice. So both halves fail loudly.
   */
  describe("what it refuses to do quietly", () => {
    test("a tag list that could not be read fails", () => {
      const r = dispatch("[]", { code: 1 });
      expect(r.status).toBe(1);
      expect(r.stderr).toContain("tags could not be read");
      expect(dispatched(r.ghCalls)).toEqual([]);
    });

    test("a refused dispatch fails, after trying every tag", () => {
      const dir = makeConfigDir({});
      const r = (() => {
        try {
          return runWithFakeGh(scriptPath("dispatch-new-tags.ts"), ["--repo", "o/r"], {
            cwd: dir,
            rules: [
              { match: ["api", "matching-refs/tags"], stdout: refs("v1.0.0", "v1.1.0") },
              { match: ["workflow", "run"], code: 1, stdout: "refused" },
            ],
            env: { [TAGS_BEFORE_VAR]: "[]" },
          });
        } finally {
          rmSync(dir, { recursive: true, force: true });
        }
      })();
      expect(r.status).toBe(1);
      expect(dispatched(r.ghCalls)).toEqual(["refs/tags/v1.0.0", "refs/tags/v1.1.0"]);
      expect(r.stderr.match(/::error::/g)).toHaveLength(2);
    });

    test("a `before` that is not a list of tags fails rather than comparing against nothing", () => {
      const r = dispatch("not json", refs("v1.0.0"));
      expect(r.status).toBe(1);
      expect(r.stderr).toContain("JSON array");
    });
  });
});

/**
 * Where the 3 m 31 s came from: `Number("")` is 0, and the interval check accepted
 * "not negative", so an unset variable meant "poll with no sleep". These pin the
 * fallback rather than the clock.
 */
describe("runWaitOptions", () => {
  test("an interval that is not set is the default, not zero", () => {
    expect(runWaitOptions({})).toEqual({ attempts: 420, intervalMs: 10_000 });
  });

  test("an interval that is set is honoured", () => {
    expect(runWaitOptions({ ATOMATON_RUN_WAIT_INTERVAL_MS: "25" }).intervalMs).toBe(25);
  });

  test("zero and nonsense fall back to the default", () => {
    expect(runWaitOptions({ ATOMATON_RUN_WAIT_INTERVAL_MS: "0" }).intervalMs).toBe(10_000);
    expect(runWaitOptions({ ATOMATON_RUN_WAIT_INTERVAL_MS: "soon" }).intervalMs).toBe(10_000);
  });
});

describe("parseBefore", () => {
  test("an empty argument is an empty list, not a failure", () => {
    expect(parseBefore("")).toEqual([]);
  });

  test("a list of strings is the list", () => {
    expect(parseBefore('["v1.0.0","v2"]')).toEqual(["v1.0.0", "v2"]);
  });

  /** Null, not `[]`: comparing against nothing would report every tag as new. */
  test("anything else is null", () => {
    expect(parseBefore("{}")).toBeNull();
    expect(parseBefore("[1]")).toBeNull();
    expect(parseBefore("oops")).toBeNull();
  });
});
