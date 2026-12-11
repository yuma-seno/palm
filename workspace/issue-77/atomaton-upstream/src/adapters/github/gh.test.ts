/**
 * gh.test.ts — a dispatch is one `gh workflow run`, as the ambient identity, and a
 * refusal is a `false` rather than a throw.
 *
 * `mustSucceed` is also here, directly, because it is the one exit-code check the
 * rest of the repository routes through: what it throws with is the whole of what a
 * failed command says to whoever reads it.
 *
 * There is no token argument: every workflow that dispatches declares `actions:
 * write`, so the `GH_TOKEN` the workflow already holds is the one that starts the
 * run. That makes "which identity" a claim about the environment the child got, and
 * argv cannot show it — so this asks the fake `gh` for its own environment. A test
 * that skipped the seam would be asserting that a boolean was returned, which is the
 * part that was never in doubt.
 */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gh, ghAs, ghRead, mustSucceed } from "./gh.ts";
import { updateTokenFromEnv } from "./update-token.ts";

/**
 * A token for a test that only needs one of the type.
 *
 * Through the boundary rather than cast: `UpdateToken` cannot be written by hand, which
 * is the property these tests sit beside, and a cast here would be the one exception the
 * next reader copies.
 */
function aToken(secret = "a-token") {
  const token = updateTokenFromEnv({ ATOMATON_UPDATE_TOKEN: secret });
  if (token === null) throw new Error("the fixture secret is empty");
  return token;
}

const GH = join(import.meta.dir, "gh.ts");

/**
 * Dispatch through the real module, with a fake `gh` that records what it was handed
 * and then exits with `code`.
 *
 * The fake writes to a file rather than stdout: `gh.ts` captures the child's stdout as
 * the command's answer, so what the fake prints never reaches this process. The
 * module's log lines go to stderr, which this reads back whole.
 */
function dispatch(code = 0): { ok: boolean; token: string; argv: string[]; log: string } {
  const dir = mkdtempSync(join(tmpdir(), "gh-dispatch-"));
  const impl = join(dir, "fake-gh.ts");
  const seen = join(dir, "seen.json");
  writeFileSync(
    impl,
    'import { writeFileSync } from "node:fs";\n' +
      `writeFileSync(${JSON.stringify(seen)}, JSON.stringify({ token: process.env.GH_TOKEN ?? "", argv: process.argv.slice(2) }));\n` +
      `process.exit(${code});\n`,
  );
  try {
    const script = `
      const { dispatchWorkflow } = await import(${JSON.stringify(GH)});
      const ok = dispatchWorkflow(
        "ctx",
        "atomaton-runner.yml",
        ["--repo", "o/r", "--field", "agent=engineer"],
        (message) => process.stderr.write(message + "\\n"),
      );
      process.stdout.write(JSON.stringify({ ok }));
    `;
    const proc = Bun.spawnSync({
      cmd: [process.execPath, "-e", script],
      stdout: "pipe",
      stderr: "pipe",
      env: { ...process.env, ATOMATON_FAKE_GH: impl, GH_TOKEN: "the-workflows-own-token" },
    });
    if (proc.exitCode !== 0) throw new Error(proc.stderr.toString() || proc.stdout.toString());
    const { ok } = JSON.parse(proc.stdout.toString()) as { ok: boolean };
    const ran = JSON.parse(readFileSync(seen, "utf8")) as { token: string; argv: string[] };
    return { ok, log: proc.stderr.toString(), ...ran };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("dispatchWorkflow", () => {
  /** The workflow's own token is what starts the run — never one threaded in. */
  test("it dispatches as the workflow's own token", () => {
    const r = dispatch();
    expect(r.ok).toBe(true);
    expect(r.token).toBe("the-workflows-own-token");
    expect(r.argv.slice(0, 3)).toEqual(["workflow", "run", "atomaton-runner.yml"]);
    expect(r.argv).toContain("agent=engineer");
  });

  /** A refusal is the caller's to read, not an exception the run dies on. */
  test("a refused dispatch is `false`, and the reason is logged", () => {
    const r = dispatch(1);
    expect(r.ok).toBe(false);
    expect(r.log).toContain("WARN failed to dispatch atomaton-runner.yml");
  });
});

describe("mustSucceed", () => {
  /** stderr is the failure; stdout is where a command that worked puts its answer. */
  test("a failure throws with its stderr rather than its stdout", () => {
    expect(() => mustSucceed({ code: 1, stdout: "the answer", stderr: "fatal: bad object" }, "read the tree")).toThrow(
      "could not read the tree: fatal: bad object",
    );
  });

  /** A command that said nothing on stderr still names the failure, from stdout. */
  test("a failure with an empty stderr falls back to stdout", () => {
    expect(() => mustSucceed({ code: 128, stdout: "rejected", stderr: "" }, "push 'docs'")).toThrow(
      "could not push 'docs': rejected",
    );
  });

  test("a command that exited 0 throws nothing", () => {
    expect(() => mustSucceed({ code: 0, stdout: "the answer", stderr: "a warning" }, "read the tree")).not.toThrow();
  });
});

describe("a dispatch written outside dispatchWorkflow", () => {
  /**
   * `ATOMATON_FAKE_GH` points at a module that does not exist, so a guard that let one
   * of these through would fail on the spawn rather than start a run of the real
   * workflow — on a developer's machine with their own token.
   */
  function withNoGh<T>(body: () => T): T {
    const before = process.env.ATOMATON_FAKE_GH;
    process.env.ATOMATON_FAKE_GH = "/nonexistent/atomaton-refused-dispatch.ts";
    try {
      return body();
    } finally {
      if (before === undefined) delete process.env.ATOMATON_FAKE_GH;
      else process.env.ATOMATON_FAKE_GH = before;
    }
  }

  /** The subcommand, which is what the old source scan matched on. */
  test("`gh workflow run` is refused, and the refusal names the surface", () => {
    expect(() => withNoGh(() => gh("workflow", "run", "atomaton-runner.yml"))).toThrow(/dispatchWorkflow/);
  });

  /** The REST form, which is what a scan for those two words could not see. */
  test("the REST form of the same dispatch is refused", () => {
    expect(() =>
      withNoGh(() =>
        gh("api", "--method", "POST", "repos/o/r/actions/workflows/atomaton-runner.yml/dispatches", "-f", "ref=main"),
      ),
    ).toThrow(/dispatchWorkflow/);
  });

  /** Every wrapper that starts a process goes through it, not only `gh`. */
  test("a wrapper with a token is refused too", () => {
    expect(() => withNoGh(() => ghAs(aToken(), "workflow", "run", "atomaton-runner.yml"))).toThrow(/dispatchWorkflow/);
  });

  /** A persistent flag in front of the subcommand is the same command. */
  test("a flag before the subcommand does not hide it", () => {
    expect(() => withNoGh(() => gh("--repo", "o/r", "workflow", "run", "atomaton-runner.yml"))).toThrow(
      /dispatchWorkflow/,
    );
  });

  /** Reading a workflow's runs is not starting one, and is not refused. */
  test("a read of the same workflow is not a dispatch", () => {
    const result = withNoGh(() => ghRead("api", "repos/o/r/actions/workflows/atomaton-check.yml/runs"));
    // The fake does not exist, so the spawn fails — a `code` rather than a throw, which
    // is the whole assertion: the argv was allowed to reach the process.
    expect(result.code).not.toBe(0);
  });
});
