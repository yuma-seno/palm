/**
 * summarize-run.test.ts — the step outputs the post steps consume, held to the
 * ops log the run actually wrote.
 *
 * What these pin is which entries count and which do not — the contract tests on the
 * generated workflow hold that the step calls this file at all. Two of the answers are
 * read as JSON rather than grepped (the merge-readiness list and whether that read
 * failed), because the question is what the LAST answer said.
 *
 * What no longer comes out of here is anything about the NODE: whether work is open
 * under it (#1118) or whether a run is still on its way (#1105) are facts about the
 * thread, read by `read-open-under.ts` and `read-chain-continues.ts`. A run that
 * dispatched somewhere mid-work and then handed off wrote the entry too, and the log
 * won.
 */
import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { hermeticEnv, parseGithubOutput, removeTemp, scriptPath } from "./testing/harness.ts";

const BREAKING = "Done.\n\n/engineer\n\n@alice, your call.";

interface RunResult {
  status: number;
  outputs: Record<string, string>;
  /** The raw `$GITHUB_OUTPUT` file, heredoc blocks included. */
  raw: string;
}

function run(opts: { ops?: string; output?: string; endingInvalid?: string; exitCode?: string }): RunResult {
  const dir = mkdtempSync(join(tmpdir(), "atomaton-summarize-"));
  try {
    const runDir = join(dir, "run");
    mkdirSync(runDir, { recursive: true });
    if (opts.ops !== undefined) writeFileSync(join(runDir, "atomaton_ops.log"), opts.ops);
    writeFileSync(join(runDir, "atomaton_output.txt"), opts.output ?? BREAKING);
    const defDir = join(dir, ".github", "atomaton", "agent-definitions");
    mkdirSync(defDir, { recursive: true });
    writeFileSync(join(defDir, "engineer.md"), "---\nname: engineer\n---\n");
    const githubOutput = join(dir, "github-output.txt");
    writeFileSync(githubOutput, "");

    const r = spawnSync(
      "bun",
      [
        "run", scriptPath("summarize-run.ts"),
        "--run-dir", runDir,
        "--ending-invalid", opts.endingInvalid ?? "false",
        ...(opts.exitCode === undefined ? [] : ["--exit-code", opts.exitCode]),
      ],
      {
        encoding: "utf8",
        env: { ...hermeticEnv(), ATOMATON_MACHINERY_ROOT: dir, GITHUB_OUTPUT: githubOutput },
      },
    );
    expect(r.status, r.stderr).toBe(0);
    return { status: r.status ?? -1, outputs: parseGithubOutput(readGithubOutput(githubOutput)), raw: readGithubOutput(githubOutput) };
  } finally {
    removeTemp(dir);
  }
}

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

function readGithubOutput(path: string): string {
  return readFileSync(path, "utf8");
}

describe("summarize-run.ts", () => {
  test("the report is the step output, whole and under a delimiter the report cannot close", () => {
    const report = "Done.\n\nresult<<EOF-looking\nmore";
    const r = run({ output: report });
    // The report is multiline, so it travels in the heredoc form — and the
    // delimiter is drawn fresh, so a report containing a delimiter-looking line
    // cannot close it early.
    const raw = r.raw;
    expect(raw).toMatch(/result<<[0-9a-f]{30}\n/);
    expect(raw).toContain(`${report}`);
  });

  test("the directive is read when the ending is valid, and empty when it was refused", () => {
    const clean = run({ output: "Done.\n\n/engineer", endingInvalid: "false" });
    expect(clean.outputs.directive).toBe("engineer");
    const refused = run({ output: BREAKING, endingInvalid: "true" });
    expect(refused.outputs.directive).toBe("");
    expect(refused.outputs.ending_invalid).toBe("true");
  });

  /**
   * #1105: nothing about the NODE comes out of this log any more. Both dispatch entries
   * stay in it as the record of what the run did, and neither produces an output: the
   * park is `read-open-under.ts`'s, and whether a run is on its way is
   * `read-chain-continues.ts`'s.
   */
  test("no ops-log dispatch entry produces an ending's output", () => {
    const anywhere = run({
      ops: '{"op":"dispatch-elsewhere","node":9}\n{"op":"dispatch","agent":"reviewer"}\n',
    });
    expect(anywhere.outputs.chain_continues).toBeUndefined();
    expect(Object.keys(anywhere.outputs).filter((key) => key.includes("park"))).toEqual([]);
  });

  /**
   * #937: the two facts a turn's ending needs and the thread does not carry. What the
   * merge-readiness answer SAID decides whether the turn waits for a check or hands
   * back, and whether that answer already started a validation decides whether the
   * release step must arm one.
   */
  test("the merge-readiness answer is read as a list, and the last one is the answer", () => {
    const answered = run({
      ops:
        '{"op":"merge-readiness","number":7,"blockers":["checks-pending"],"dispatched":false}\n',
    });
    expect(answered.outputs.readiness_blockers).toBe("checks-pending");
    expect(answered.outputs.merged).toBe("false");

    // A run that asks twice is described by its last ask: the earlier answer belongs to
    // a state the turn has since acted on.
    const twice = run({
      ops:
        '{"op":"merge-readiness","number":7,"blockers":["checks-missing"],"dispatched":true}\n' +
        '{"op":"merge-readiness","number":7,"blockers":["checks-pending","checks-missing"],"dispatched":false}\n',
    });
    expect(twice.outputs.readiness_blockers).toBe("checks-pending,checks-missing");
  });

  test("a merge is a judgement, whatever the readiness answer said", () => {
    const merged = run({
      ops:
        '{"op":"merge-readiness","number":7,"blockers":["checks-pending"],"dispatched":false}\n' +
        '{"op":"merge_pr","number":7}\n',
    });
    expect(merged.outputs.merged).toBe("true");
  });

  test("a run that never asked says nothing about checks, and a torn line does not cost the ending", () => {
    const none = run({ ops: '{"op":"dispatch","agent":"reviewer"}\n' });
    expect(none.outputs.readiness_blockers).toBe("");
    expect(none.outputs.readiness_unread, "no ask is not a failed one").toBe("false");
    expect(none.outputs.merged).toBe("false");

    const torn = run({
      ops:
        '{"op":"merge-readiness","number":7,"blockers":["checks-pendi\n' +
        '{"op":"merge-readiness","number":7,"blockers":["checks-pending"],"dispatched":false}\n',
    });
    expect(torn.outputs.readiness_blockers, "the readable answer still lands").toBe("checks-pending");
    expect(torn.outputs.readiness_unread).toBe("false");
  });

  /**
   * #947: a readiness read that failed is a fact of its own, and must not be flattened
   * into the empty blocker list a merge-ready answer leaves. Both outputs travel, and
   * the LAST entry is the state the turn ended in — in either direction.
   */
  test("a failed readiness read is its own output, not an empty answer", () => {
    const failed = run({
      ops:
        '{"op":"merge-readiness","number":7,"read":"failed","blockers":[],"dispatched":false,"error":"gh api repos/o/r/commits/abc/check-runs: HTTP 404"}\n',
    });
    expect(failed.outputs.readiness_unread).toBe("true");
    expect(failed.outputs.readiness_blockers).toBe("");

    // A failed ask after a good one is the later fact: nothing is known now.
    const afterAnswer = run({
      ops:
        '{"op":"merge-readiness","number":7,"blockers":["checks-pending"],"dispatched":false}\n' +
        '{"op":"merge-readiness","number":7,"read":"failed","blockers":[],"dispatched":false}\n',
    });
    expect(afterAnswer.outputs.readiness_unread).toBe("true");
    expect(afterAnswer.outputs.readiness_blockers).toBe("");

    // And the other direction, so this is "the last entry", not "any failure wins".
    const afterFailure = run({
      ops:
        '{"op":"merge-readiness","number":7,"read":"failed","blockers":[],"dispatched":false}\n' +
        '{"op":"merge-readiness","number":7,"blockers":["checks-pending"],"dispatched":false}\n',
    });
    expect(afterFailure.outputs.readiness_unread).toBe("false");
    expect(afterFailure.outputs.readiness_blockers).toBe("checks-pending");
  });

  /**
   * A run that died still did work, and `changed` is read from the log, not from the
   * exit status. The step used to call this only for a 0 or 2 exit, so a crashed run
   * published no `changed` at all and the result comment read the absence as NO — a run
   * that had pushed a commit and opened a pull request was recorded as having changed
   * nothing, which is also the input the no-progress limit counts from the thread.
   */
  test("a crashed run's facts are read, and its text is not a closing judgement", () => {
    const crashed = run({ ops: '{"op":"commit_and_push","sha":"abc"}\n', exitCode: "1" });
    expect(crashed.outputs.changed, "the commit is a fact whatever killed the run").toBe("true");
    expect(crashed.outputs.directive, "a fragment names nobody").toBe("");
  });

  /** The exit status atoma handles itself keeps its directive: that run reached its ending. */
  test("a run that stopped on request keeps the directive it wrote", () => {
    const stopped = run({ output: "Stopped.\n\n/engineer", exitCode: "2" });
    expect(stopped.outputs.directive).toBe("engineer");
    const completed = run({ output: "Done.\n\n/engineer", exitCode: "0" });
    expect(completed.outputs.directive).toBe("engineer");
  });

  test("changed reads the same ops log the stalled check did, after any second turn", () => {
    const pushed = run({ ops: '{"op":"commit_and_push","sha":"abc"}\n' });
    expect(pushed.outputs.changed).toBe("true");
    const silent = run({ ops: '{"op":"something-else"}\n' });
    expect(silent.outputs.changed).toBe("false");
    const none = run({});
    expect(none.outputs.changed, "no ops log is no progress").toBe("false");
  });
});
