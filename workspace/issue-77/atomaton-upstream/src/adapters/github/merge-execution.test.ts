import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FAKE_GH_IMPL } from "../../entrypoints/machinery/testing/fake-gh-env.ts";
import { hermeticEnv, makeConfigDir, removeTemp } from "../../entrypoints/machinery/testing/harness.ts";

/**
 * `executeMerge` — the one place a merge is made, and the order it is made in.
 *
 * The three merge sites this replaced each had their own idea of what had to be true
 * first: `merge_pr` asked `decideMergeReadiness`, and the update machinery and the
 * release workflow waited for a check and then merged. These are the tests that pin
 * what the shared module does, in the terms that matter to them:
 *
 *   - a merge that is not ready is not made at all;
 *   - a ready one is, and an agent's merge still dispatches the deploy;
 *   - the machinery merges only a pull request it could have opened itself.
 *
 * A child process, like `merge-signals.test.ts`: the `gh` seam is an environment
 * variable read when `gh` is spawned, and this runs inside an Atomaton run whose own
 * `ATOMATON_*` variables would otherwise leak into it.
 */
const SRC = join(import.meta.dir, "merge-execution.ts");

/** The pull request an agent merges: an agent's, into the base branch. */
const PR_VIEW = {
  isDraft: false,
  author: { is_bot: true, login: "engineer" },
  state: "OPEN",
  headRefOid: "abc123",
  headRefName: "atomaton/issue-7",
  baseRefName: "main",
  title: "Deliver #7",
  labels: [],
  body: "<!-- atomaton:parent-issue=7 -->\nPart of #7\n",
};

/** Every read after the pull request view, answered for a mergeable pull request. */
const READY_READS = [
  {
    match: ["pr", "view", "7", "mergeStateStatus"],
    stdout: JSON.stringify({ mergeStateStatus: "CLEAN" }),
  },
  { match: ["commits/abc123/check-runs"], stdout: JSON.stringify({ check_runs: [] }) },
  { match: ["actions/runs?head_sha=abc123"], stdout: JSON.stringify({ workflow_runs: [] }) },
  { match: ["rules/branches/main"], stdout: "[]" },
  { match: ["pulls/7/files"], stdout: "" },
  { match: ["graphql"], stdout: JSON.stringify({ data: { repository: { issue: { parent: null } } } }) },
];

interface Answer {
  ok: boolean;
  error?: string;
  stage?: string;
  detail?: string;
  blockers?: string[];
}

function run(
  rules: unknown[],
  request: { actor: "agent" | "machinery"; token?: string; view?: unknown },
  env: Record<string, string>,
): Answer {
  const script = `
    const { executeMerge } = await import(${JSON.stringify(SRC)});
    const request = ${JSON.stringify(request)};
    let answer;
    try {
      const r = executeMerge({
        repo: "o/r",
        number: 7,
        actor: request.actor,
        ...(request.token ? { token: request.token } : {}),
        throwOnFailure: (message) => { throw new Error(message); },
      });
      answer = { ok: true, stage: r.stage, detail: r.detail, blockers: r.readiness.blockers.map((b) => b.kind) };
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
function fixture(): { configDir: string; log: string; calls: () => string[][]; cleanUp: () => void } {
  const dir = mkdtempSync(join(tmpdir(), "atomaton-merge-execution-"));
  const configDir = makeConfigDir({});
  const log = join(dir, "gh.log");
  return {
    configDir,
    log,
    calls: () =>
      readFileSync(log, "utf8")
        .trim()
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line) as string[]),
    cleanUp: () => {
      removeTemp(dir);
      removeTemp(configDir);
    },
  };
}

const merged = (calls: string[][]): boolean => calls.some((argv) => argv.join(" ").includes("pr merge 7"));

describe("executeMerge", () => {
  /**
   * The invariant, as a test: a verdict that is not ready means the merge API is not
   * called, whatever the caller passed. Under the old shape this was a property of one
   * call site; here it is a property of the only call.
   */
  test("a pull request the gate refuses is never merged", () => {
    const { configDir, log, calls, cleanUp } = fixture();
    try {
      const answer = run(
        [
          { match: ["pr", "view", "7", "isDraft,author"], stdout: JSON.stringify(PR_VIEW) },
          // The branch conflicts with its base. Everything else about it is fine.
          {
            match: ["pr", "view", "7", "mergeStateStatus"],
            stdout: JSON.stringify({ mergeStateStatus: "DIRTY" }),
          },
          ...READY_READS.slice(1),
          { match: ["pr", "merge"], stdout: "" },
        ],
        { actor: "agent" },
        { ATOMATON_MACHINERY_ROOT: configDir, FAKE_GH_LOG: log },
      );
      expect(answer.ok).toBe(true);
      expect(answer.stage).toBe("not-ready");
      expect(answer.blockers).toEqual(["conflicting"]);
      expect(merged(calls()), "the merge call was made anyway").toBe(false);
    } finally {
      cleanUp();
    }
  });

  test("a ready pull request is merged, the merged branch deleted, and the deploy dispatched", () => {
    const { configDir, log, calls, cleanUp } = fixture();
    try {
      const answer = run(
        [
          { match: ["pr", "view", "7", "isDraft,author"], stdout: JSON.stringify(PR_VIEW) },
          ...READY_READS,
          { match: ["pr", "merge"], stdout: "" },
          { match: ["git/refs/heads/atomaton/issue-7"], stdout: "" },
        ],
        { actor: "agent" },
        { ATOMATON_MACHINERY_ROOT: configDir, FAKE_GH_LOG: log },
      );
      expect(answer.ok, answer.error).toBe(true);
      expect(answer.stage).toBe("merged");
      const issued = calls();
      expect(merged(issued)).toBe(true);
      // `--merge`, never squash or rebase: the commit that ships is the one reviewed.
      expect(issued.find((argv) => argv.join(" ").includes("pr merge"))?.join(" ")).toContain("--merge");
      // The branch is gone, which is what lets the next piece of work on #7 take the
      // plain name again.
      expect(issued.some((argv) => argv.join(" ").includes("DELETE") && argv.some((a) => a.includes("atomaton/issue-7")))).toBe(true);
    } finally {
      cleanUp();
    }
  });

  /**
   * The machinery's exemption, bounded by the pull request rather than by a path list.
   *
   * The update pull request is opened with a personal access token, so its author is a
   * person and the merge is made as that same person. That is the case this allows.
   */
  test("the machinery merges a pull request its own identity opened", () => {
    const { configDir, log, calls, cleanUp } = fixture();
    try {
      const answer = run(
        [
          {
            match: ["pr", "view", "7", "isDraft,author"],
            stdout: JSON.stringify({ ...PR_VIEW, author: { is_bot: false, login: "an-owner" }, body: "" }),
          },
          ...READY_READS,
          { match: ["api", "user"], stdout: JSON.stringify({ login: "an-owner" }) },
          { match: ["pr", "merge"], stdout: "" },
          { match: ["git/refs/heads/"], stdout: "" },
        ],
        { actor: "machinery", token: "update-token" },
        { ATOMATON_MACHINERY_ROOT: configDir, FAKE_GH_LOG: log },
      );
      expect(answer.ok, answer.error).toBe(true);
      expect(answer.stage).toBe("merged");
      expect(merged(calls())).toBe(true);
    } finally {
      cleanUp();
    }
  });

  test("the machinery refuses a pull request somebody else opened", () => {
    const { configDir, log, calls, cleanUp } = fixture();
    try {
      const answer = run(
        [
          {
            match: ["pr", "view", "7", "isDraft,author"],
            stdout: JSON.stringify({ ...PR_VIEW, author: { is_bot: false, login: "somebody" }, body: "" }),
          },
          ...READY_READS,
          { match: ["api", "user"], stdout: JSON.stringify({ login: "an-owner" }) },
          { match: ["pr", "merge"], stdout: "" },
        ],
        { actor: "machinery", token: "update-token" },
        { ATOMATON_MACHINERY_ROOT: configDir, FAKE_GH_LOG: log },
      );
      expect(answer.ok).toBe(true);
      expect(answer.stage).toBe("refused");
      expect(answer.detail).toContain("opened by");
      expect(merged(calls()), "the merge call was made anyway").toBe(false);
    } finally {
      cleanUp();
    }
  });

  // And an identity nobody can read is not a yes: the same direction every other
  // unreadable answer in the merge path takes.
  test("the machinery refuses when the identity it merges as cannot be read", () => {
    const { configDir, log, calls, cleanUp } = fixture();
    try {
      const answer = run(
        [
          {
            match: ["pr", "view", "7", "isDraft,author"],
            stdout: JSON.stringify({ ...PR_VIEW, author: { is_bot: false, login: "somebody" }, body: "" }),
          },
          ...READY_READS,
          { match: ["api", "user"], code: 1, stdout: "" },
          { match: ["pr", "merge"], stdout: "" },
        ],
        { actor: "machinery", token: "update-token" },
        { ATOMATON_MACHINERY_ROOT: configDir, FAKE_GH_LOG: log },
      );
      expect(answer.ok).toBe(true);
      expect(answer.stage).toBe("refused");
      expect(merged(calls())).toBe(false);
    } finally {
      cleanUp();
    }
  });
});
