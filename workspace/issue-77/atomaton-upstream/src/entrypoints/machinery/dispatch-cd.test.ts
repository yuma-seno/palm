/**
 * dispatch-cd.test.ts — the merge dispatch, and the one shape it hands the shipped
 * deployment.
 *
 * The assertion this file exists for is the ABSENCE of `--ref` on the shipped path: a
 * dispatch at a ref runs that ref's copy of the workflow and of every script it calls,
 * so a merge would be deployed by whatever the merged branch happened to carry. The
 * deployment is started at the default branch and told which ref it is for (#813).
 */
import { describe, expect, test } from "bun:test";
import { makeConfigDir, removeTemp, runWithFakeGh, scriptPath } from "./testing/harness.ts";

const MERGE_CONFIG = { deploy: { on_merge: [{ name: "release", commands: ["./release.sh"] }] } };

/** `gh workflow view --yaml`, cut down to the part that answers the question. */
const DECLARES_REF = `
'on':
  workflow_dispatch:
    inputs:
      trigger:
        type: string
      ref:
        type: string
`;

/**
 * The shipped workflow as the release that PREDATES the `ref` input declares it — the
 * state `release.yml` dispatches into, because it runs this script out of the source
 * tree before the update pull request has applied the new workflow.
 */
const DECLARES_NO_REF = `
'on':
  workflow_dispatch:
    inputs:
      trigger:
        type: string
      target:
        type: string
`;

/** Run the script with a config of the test's own, never this repository's. */
function dispatch(config: Record<string, unknown>, viewYaml = DECLARES_REF, branch = "main") {
  const dir = makeConfigDir(config);
  try {
    return runWithFakeGh(scriptPath("dispatch-cd.ts"), ["--repo", "o/r", "--ref", branch], {
      cwd: dir,
      rules: [
        { match: ["workflow", "view"], stdout: viewYaml },
        { match: ["workflow", "run"], stdout: "" },
      ],
    });
  } finally {
    removeTemp(dir);
  }
}

const sent = (calls: string[][]) => calls.find((call) => call[0] === "workflow" && call[1] === "run") ?? [];

describe("dispatch-cd.ts", () => {
  test("the deployment is started at the default branch, with the branch as an input", () => {
    const r = dispatch(MERGE_CONFIG);
    expect(r.status).toBe(0);
    const call = sent(r.ghCalls);
    expect(call).toContain("atomaton-deploy.yml");
    expect(call.join(" "), "a dispatch at the merged branch would run that branch's file").not.toContain("--ref");
    expect(call).toContain("trigger=merge");
    expect(call).toContain("ref=refs/heads/main");
    // No push behind it: an agent's merge fires none, so there is no delta to carry.
    expect(call.join(" ")).not.toContain("push_before=");
  });

  /**
   * The window a release runs in. `release.yml` starts this deploy between merging the
   * release pull request and dispatching the update that applies the release, so the
   * default branch's `atomaton-deploy.yml` is still the copy from before the `ref` input
   * existed. GitHub refuses a dispatch naming an input a workflow does not declare, and
   * that refusal would be the release failing to deploy itself — the exact defect
   * #813's own review found one layer up.
   */
  test("a default branch that has not got the input yet is dispatched the old way", () => {
    const r = dispatch(MERGE_CONFIG, DECLARES_NO_REF);
    expect(r.status).toBe(0);
    const call = sent(r.ghCalls);
    expect(call).toContain("--ref");
    expect(call).toContain("main");
    expect(call).toContain("trigger=merge");
    expect(call.join(" "), "an input the workflow does not declare would be refused").not.toContain("ref=refs/");
  });

  test("a read that could not answer counts as the old way, which every repository had", () => {
    const dir = makeConfigDir(MERGE_CONFIG);
    try {
      const r = runWithFakeGh(scriptPath("dispatch-cd.ts"), ["--repo", "o/r", "--ref", "main"], {
        cwd: dir,
        rules: [
          { match: ["workflow", "view"], code: 1, stdout: "" },
          { match: ["workflow", "run"], stdout: "" },
        ],
      });
      expect(r.status).toBe(0);
      expect(sent(r.ghCalls)).toContain("--ref");
    } finally {
      removeTemp(dir);
    }
  });

  /**
   * A project naming its own deployment workflow keeps the dispatch it always had:
   * `--ref` at the branch, no inputs. Their file was not written to read ours, and
   * nothing here knows when it wants to run.
   */
  test("a project's own deployment workflow is started at the branch it names", () => {
    const r = dispatch({ deploy: { your_workflow: "cd.yml" } });
    expect(r.status).toBe(0);
    const call = sent(r.ghCalls);
    expect(call).toContain("cd.yml");
    expect(call).toContain("--ref");
    expect(call).toContain("main");
    expect(call.join(" "), "only the shipped workflow understands `trigger`").not.toContain("trigger=");
    // Their destination is theirs: nothing is read from the default branch to decide how
    // to start it.
    expect(r.ghCalls.filter((candidate) => candidate[0] === "workflow" && candidate[1] === "view")).toEqual([]);
  });
});
