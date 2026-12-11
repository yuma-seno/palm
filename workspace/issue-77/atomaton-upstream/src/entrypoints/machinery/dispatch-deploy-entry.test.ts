/**
 * dispatch-deploy-entry.test.ts — a push, turned into the deployment it wanted or into
 * nothing at all.
 *
 * The workflow this script runs can reach nothing (read-only, no secrets, one merged
 * script), which is why it exists: a `push` run takes its workflow file from the pushed
 * commit, so the deploy must not be started by one (#672). What is left to test is the
 * decision — start the default branch's deployment with the ref and the push's delta as
 * inputs, or start nothing and stay green.
 */
import { describe, expect, test } from "bun:test";
import { makeConfigDir, removeTemp, runWithFakeGh, scriptPath } from "./testing/harness.ts";

const DEPLOY = {
  deploy: {
    on_merge: [{ name: "release", commands: ["./release.sh"] }],
    on_tag: [{ name: "publish", tags: ["v*"], commands: ["./publish.sh"] }],
  },
};

/**
 * Run the script for one push, with a config of the test's own.
 *
 * The coordinates arrive the way the workflow hands them over: environment, not argv.
 * `before`/`after` are what mark a push as a push now — the run IS a dispatch, so the
 * event's name is gone.
 */
function push(ref: string, config: Record<string, unknown> = DEPLOY, env: Record<string, string> = {}) {
  const dir = makeConfigDir(config);
  try {
    return runWithFakeGh(scriptPath("dispatch-deploy-entry.ts"), ["--repo", "o/r"], {
      cwd: dir,
      rules: [{ match: ["workflow", "run"], stdout: "" }],
      env: {
        ATOMATON_PUSH_REF: ref,
        ATOMATON_PUSH_BEFORE: "aaa111",
        ATOMATON_PUSH_AFTER: "bbb222",
        ATOMATON_DEFAULT_BRANCH: "main",
        ...env,
      },
    });
  } finally {
    removeTemp(dir);
  }
}

const dispatched = (calls: string[][]) => calls.filter((call) => call[0] === "workflow");

/** The `-f key=value` inputs of one dispatch, in the order they were sent. */
function inputs(call: string[] | undefined): string[] {
  expect(call, "nothing was dispatched").toBeDefined();
  return (call ?? []).filter((arg) => arg.includes("=") && !arg.startsWith("--"));
}

describe("dispatch-deploy-entry.ts", () => {
  test("a push to the default branch starts the deployment, with the ref and the delta", () => {
    const r = push("refs/heads/main");
    expect(r.status).toBe(0);
    const [call] = dispatched(r.ghCalls);
    expect(call).toBeDefined();
    expect(call!).toContain("atomaton-deploy.yml");
    expect(call!.join(" "), "the deployment runs the default branch's file, not the pushed one").not.toContain(
      "--ref",
    );
    expect(inputs(call)).toEqual([
      "trigger=merge",
      "ref=refs/heads/main",
      "push_before=aaa111",
      "push_after=bbb222",
    ]);
  });

  test("a tag a pattern claims starts the deployment for that tag", () => {
    const r = push("refs/tags/v1.0.0");
    expect(r.status).toBe(0);
    const [call] = dispatched(r.ghCalls);
    expect(inputs(call)).toEqual([
      "trigger=tag",
      "ref=refs/tags/v1.0.0",
      "push_before=aaa111",
      "push_after=bbb222",
    ]);
  });

  /** An unrelated push is ordinary. A red run for each one teaches people to ignore red. */
  test("a push no entry covers starts nothing, and is green", () => {
    const r = push("refs/heads/feature-x");
    expect(r.status).toBe(0);
    expect(dispatched(r.ghCalls)).toEqual([]);
    expect(r.stderr).toContain("no `deploy` entry covers refs/heads/feature-x");
  });

  test("a tag no pattern claims starts nothing", () => {
    const r = push("refs/tags/nightly-1");
    expect(r.status).toBe(0);
    expect(dispatched(r.ghCalls)).toEqual([]);
  });

  /**
   * A branch push can deploy a tag without naming one: tag a commit on a branch, merge
   * the branch, and the tag now points inside the protected branch. No `on_merge` entry
   * covers the branch, so "no merge entry" would have been the wrong answer — the run
   * is what proves the tag is inside, so it has to be started.
   */
  test("a branch an `on_tag` entry ships is started even with nothing deploying on merge", () => {
    const r = push("refs/heads/main", { deploy: { on_tag: [{ name: "publish", tags: ["v*"], commands: ["./p.sh"] }] } });
    expect(r.status).toBe(0);
    expect(dispatched(r.ghCalls)).toHaveLength(1);
  });

  /**
   * A project's own deployment workflow listens for its own push. A dispatch beside it
   * would deploy twice for one push.
   */
  test("a project naming its own deployment workflow gets nothing", () => {
    const r = push("refs/heads/main", { deploy: { your_workflow: "cd.yml" } });
    expect(r.status).toBe(0);
    expect(dispatched(r.ghCalls)).toEqual([]);
    expect(r.stderr).toContain("cd.yml");
  });

  /**
   * Fails closed. A `deploy` section that could not be read must not answer "nothing
   * wanted this push": that is the answer that loses a deployment silently, and this
   * job is the only thing that would have seen the push.
   */
  test("a `deploy` section that cannot be read fails rather than answering nothing", () => {
    const r = push("refs/heads/main", { deploy: { on_merge: [{ name: "release", commands: "not a list" }] } });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("::error::");
    expect(dispatched(r.ghCalls)).toEqual([]);
  });

  test("a refused dispatch fails", () => {
    const dir = makeConfigDir(DEPLOY);
    try {
      const r = runWithFakeGh(scriptPath("dispatch-deploy-entry.ts"), ["--repo", "o/r"], {
        cwd: dir,
        rules: [{ match: ["workflow", "run"], code: 1, stdout: "refused" }],
        env: {
          ATOMATON_PUSH_REF: "refs/heads/main",
          ATOMATON_PUSH_BEFORE: "aaa111",
          ATOMATON_PUSH_AFTER: "bbb222",
          ATOMATON_DEFAULT_BRANCH: "main",
        },
      });
      expect(r.status).toBe(1);
      expect(r.stderr).toContain("could not start the deployment for refs/heads/main");
    } finally {
      removeTemp(dir);
    }
  });
});
