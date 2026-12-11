/**
 * ops-log-dispatch.test.ts — the two op names `logDispatch` writes, and the fact that
 * nothing derives a turn's ending from either (#1105).
 *
 * The names still differ, and the difference is the audit trail's: `dispatch` is a run
 * this node's chain carries on, `dispatch-elsewhere` is work started UNDER the node. It
 * used to be a contract because a `grep '"op":"dispatch"'` read the first and not the
 * second, and the trailing quote was what kept the two apart.
 *
 * That grep is gone. The question the ending asks is about the NODE — is a run still
 * on its way — and the log answers it about the RUN, so `read-chain-continues.ts`
 * reads the thread instead. What this file holds now is both halves: the two names are
 * still written as themselves, and no workflow reads either one to decide an ending.
 *
 * Lives under `tests/contract/` rather than beside `ops-log.ts` because it spawns a
 * child (`bun`) and imports the test harness, and `src/adapters/` may not reach the
 * harness — see `layering.test.ts`. The harness is also what makes the spawn hermetic:
 * the runner sets `ATOMATON_OPS_LOG` in an agent's environment, and a child started
 * with `...process.env` would log to the run's own file instead of this test's.
 */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { hermeticEnv } from "../../src/entrypoints/machinery/testing/harness.ts";

const OPS_LOG = join(process.cwd(), "src/adapters/runner/ops-log.ts");

type Step = { name?: string; run?: string };
type WorkflowDocument = { jobs?: Record<string, { steps?: Step[] }> };

/** Write one entry in a child, so the module's one-time read of the env var is fresh. */
function writeEntry(call: string): string {
  const dir = mkdtempSync(join(tmpdir(), "atomaton-ops-"));
  const log = join(dir, "ops.log");
  const script = join(dir, "call.ts");
  writeFileSync(script, `import { logDispatch, logOp } from ${JSON.stringify(OPS_LOG)};\n${call}\n`);
  try {
    const r = Bun.spawnSync(["bun", "run", script], {
      env: { ...hermeticEnv(), ATOMATON_OPS_LOG: log },
      stdout: "pipe",
      stderr: "pipe",
    });
    if (r.exitCode !== 0) throw new Error(`child failed: ${r.stderr.toString()}`);
    return readFileSync(log, "utf8");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("ops-log dispatch entries", () => {
  test("a dispatch on this node's chain writes `dispatch`, and work under it does not", () => {
    const here = writeEntry(`logDispatch("pr", "reviewer", { number: 12 });`);
    expect(here).toContain('"op":"dispatch"');
    expect(here).not.toContain('"op":"dispatch-elsewhere"');

    const under = writeEntry(`logDispatch("issue", "engineer", { number: 7, elsewhere: true });`);
    expect(under).toContain('"op":"dispatch-elsewhere"');
    expect(under).not.toContain('"op":"dispatch"');
  });

  test("the target and agent ride along with either name", () => {
    const text = writeEntry(`logDispatch("issue", "atomaton", { number: 7, elsewhere: true });`);
    const entry = JSON.parse(text.trim());
    expect(entry.target).toBe("issue");
    expect(entry.agent).toBe("atomaton");
    expect(entry.number).toBe(7);
    // `elsewhere` is the decision, not a field: it must not survive as one, or a later
    // reader would be guessing at a value the op name already settled.
    expect(entry.elsewhere).toBeUndefined();
  });

  /**
   * A refused attempt that was retried writes an entry per attempt (#938), and it must
   * not read as a dispatch that happened. The name has its own suffix for that, so the
   * trail says what it was whether or not anything greps it.
   */
  test("a refused attempt is its own op name", () => {
    const text = writeEntry(
      `logOp("dispatch-attempt", { target: "pr", agent: "reviewer", number: 12, attempt: 1, rejection: "transient" });`,
    );
    expect(text).toContain('"op":"dispatch-attempt"');
    expect(text).not.toContain('"op":"dispatch"');
  });

  /**
   * The half that replaced the grep: no step of the runner asks the ops log whether a
   * run is on its way. It is a fact about the thread, and the step that reads it is
   * "Read the dispatch still on its way" — see `chain-continues.test.ts`.
   */
  test("no runner step greps the run's own log for a dispatch", () => {
    const workflow = Bun.YAML.parse(
      readFileSync("dist/.github/workflows/atomaton-runner.yml", "utf8"),
    ) as WorkflowDocument;
    const steps = Object.values(workflow.jobs ?? {}).flatMap((job) => job.steps ?? []);
    for (const step of steps) {
      expect(step.run ?? "", `${step.name} still greps the ops log for a dispatch`).not.toContain('"op":"dispatch"');
    }
  });
});
