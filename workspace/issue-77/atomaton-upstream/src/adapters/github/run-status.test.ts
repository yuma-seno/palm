/**
 * run-status.test.ts — the one status that means a run is over, and every other answer.
 *
 * `domain/work/stale-lock.ts` decides on `finished`, so this is the only place a status
 * word is compared. What is pinned is the direction of each answer: only `completed` is
 * over, and a word GitHub adds, a word spelled in another case, a status missing from the
 * answer and a read that refused are all NOT over. The asymmetry is the point — a live
 * run read as finished releases a live run's claim, while a finished one read as live
 * only leaves a lock standing.
 *
 * Through the real module against a fake `gh`, the same seam `gh.test.ts` uses: what a
 * status word turns into is the whole of what this file is.
 */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { RunStatusRead } from "../../domain/work/stale-lock.ts";
import type { RunStateRead } from "./run-status.ts";

const MODULE = join(import.meta.dir, "run-status.ts");

/** A read of one run in a child process, with a fake `gh` that answers as given. */
function call<T>(fn: "readRunStatus" | "readRunState", answer: { stdout?: string; code?: number; stderr?: string }): T {
  const dir = mkdtempSync(join(tmpdir(), "run-status-"));
  const impl = join(dir, "fake-gh.ts");
  writeFileSync(
    impl,
    `process.stdout.write(${JSON.stringify(answer.stdout ?? "")});\n` +
      `process.stderr.write(${JSON.stringify(answer.stderr ?? "")});\n` +
      `process.exit(${answer.code ?? 0});\n`,
  );
  try {
    const script = `
      const { ${fn} } = await import(${JSON.stringify(MODULE)});
      process.stdout.write(JSON.stringify(${fn}("o/r", 7)));
    `;
    const proc = Bun.spawnSync({
      cmd: [process.execPath, "-e", script],
      stdout: "pipe",
      stderr: "pipe",
      env: { ...process.env, ATOMATON_FAKE_GH: impl, GH_TOKEN: "the-workflows-own-token" },
    });
    if (proc.exitCode !== 0) throw new Error(proc.stderr.toString() || proc.stdout.toString());
    return JSON.parse(proc.stdout.toString()) as T;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const read = (answer: Parameters<typeof call>[1]): RunStatusRead => call("readRunStatus", answer);
const state = (answer: Parameters<typeof call>[1]): RunStateRead => call("readRunState", answer);

/** The run object GitHub answers for one run, cut to the two fields read here. */
const runAnswer = (fields: Record<string, unknown>): { stdout: string } => ({ stdout: JSON.stringify(fields) });

describe("readRunStatus", () => {
  test("`completed` is a finished run, and the field is trimmed like every read", () => {
    expect(read(runAnswer({ status: "completed", conclusion: "failure" }))).toEqual({ read: true, finished: true });
    expect(read(runAnswer({ status: " completed " }))).toEqual({ read: true, finished: true });
  });

  // Every word GitHub reports for a run that has not finished, plus the words it may
  // add and the one spelled in another case: none of them is over.
  test("every other status reads as a run that is not finished", () => {
    for (const status of ["queued", "in_progress", "requested", "waiting", "pending", "hibernating", "COMPLETED"]) {
      expect(read(runAnswer({ status })), status).toEqual({ read: true, finished: false });
    }
  });

  // An answer with no status in it is not an answer: reading it as finished would
  // release a live run's lock, and reading it as live would hold a dead one forever.
  test("an answer that carries no status is not an answer", () => {
    expect(read({ stdout: "" })).toEqual({ read: false, why: "the run read returned no status" });
    expect(read(runAnswer({ status: "  " }))).toEqual({ read: false, why: "the run read returned no status" });
    expect(read({ stdout: "not json" })).toEqual({ read: false, why: "the run read did not answer JSON" });
  });

  test("a refused read is not an answer, and names what refused it", () => {
    expect(read({ code: 1, stderr: "HTTP 403: Resource not accessible by integration\nsecond line" })).toEqual({
      read: false,
      why: "HTTP 403: Resource not accessible by integration",
    });
  });
});

/**
 * The same run, read for what it is doing rather than for whether it is over.
 *
 * The expiry notice is the reader that needs the word (#1158): it is written at the
 * moment the wait expires, and what it may say depends on whether GitHub had the run
 * queued or running — calling a run that never started "in progress" is the lie that
 * issue is about.
 */
describe("readRunState", () => {
  test("answers the status word, and the conclusion only once there is one", () => {
    expect(state(runAnswer({ status: "queued", conclusion: null }))).toEqual({
      read: true,
      status: "queued",
      conclusion: "",
      why: "",
    });
    expect(state(runAnswer({ status: "completed", conclusion: "success" }))).toEqual({
      read: true,
      status: "completed",
      conclusion: "success",
      why: "",
    });
  });

  test("an unread run is not an empty one", () => {
    expect(state({ code: 1, stderr: "HTTP 404: Not Found" })).toEqual({
      read: false,
      status: "",
      conclusion: "",
      why: "HTTP 404: Not Found",
    });
  });
});
