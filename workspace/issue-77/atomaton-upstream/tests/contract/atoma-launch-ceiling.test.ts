/**
 * atoma-launch-ceiling.test.ts — the wait on atoma is bounded above its budget, and
 * below the job's own time.
 *
 * The defect this holds shut is silent in both directions. A ceiling at or below the
 * budget ends runs that are still inside the time they were given; a ceiling at or
 * above the job's timeout is a bound that never arrives, because GitHub kills the job
 * first and a killed job reaches none of the steps that save the session or say what
 * happened. Neither shows up on a green run, so the numbers are pinned here rather
 * than left to whoever next raises the budget.
 *
 * Both neighbours are read from their own files: prepare.ts owns the reserve the job
 * keeps for what follows the agent, and atoma's default is the time it allows one MCP
 * server to initialise — work that happens before its loop and therefore outside the
 * budget it is given.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { JOB_TIMEOUT_MINUTES } from "../../src/workflows/runner/prepare.ts";

const LAUNCH = "src/entrypoints/machinery/lib/atoma-launch.ts";
const PREPARE = "src/workflows/runner/prepare.ts";

/** The file without its comments: a number named in prose is not the number used. */
function code(path: string): string {
  return readFileSync(path, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .filter((line) => !/^\s*\/\//.test(line))
    .join("\n");
}

function numberIn(source: string, pattern: RegExp, file: string, what: string): number {
  const found = pattern.exec(source);
  expect(found, `${file}: ${what} is no longer declared where this reads it`).not.toBeNull();
  return Number((found as RegExpExecArray)[1]);
}

describe("the wait on atoma", () => {
  const source = code(LAUNCH);
  const headroom = numberIn(source, /LAUNCH_HEADROOM_SECS = (\d+)/, LAUNCH, "the headroom");
  // atoma's own default, quoted from `check-live-tools.ts`'s decision to raise it.
  const ATOMA_DEFAULT_SECS = 120;
  const reserve = numberIn(code(PREPARE), /RESERVED_FOR_WHAT_FOLLOWS_SECS = (\d+)/, PREPARE, "the job's reserve");

  test("is a ceiling derived from the budget, not a number beside it", () => {
    expect(
      source,
      `${LAUNCH}: the ceiling must be the budget plus the headroom, so raising the budget raises it too`,
    ).toContain("return budgetSecs + LAUNCH_HEADROOM_SECS;");
    expect(
      source,
      `${LAUNCH}: the ceiling is the function's answer; a second spelling elsewhere is a second ceiling`,
    ).toContain("ceilingSecs: launchCeilingSecs(opts.budgetSecs)");
  });

  test("sits above the budget, and above the time a server may take before the loop", () => {
    expect(
      headroom,
      `${LAUNCH}: a headroom of ${headroom}s is not above atoma's ${ATOMA_DEFAULT_SECS}s server ` +
        "initialisation, which runs outside the budget, so a working run would be cut during it",
    ).toBeGreaterThan(ATOMA_DEFAULT_SECS);
  });

  test("leaves the job's own reserve for the steps after the agent", () => {
    expect(
      headroom,
      `${LAUNCH}: ${headroom}s of headroom spends ${PREPARE}'s ${reserve}s reserve, and the steps that ` +
        "save the session and report the ending have to run inside what is left",
    ).toBeLessThan(reserve);
    expect(headroom + reserve).toBeLessThan(JOB_TIMEOUT_MINUTES * 60);
  });

  test("is not a spawnSync, which waits for as long as the child lives", () => {
    expect(source, `${LAUNCH}: atoma has to be spawned, so its wait can end independently`).toContain(
      "const child = spawn(argv[0]!, argv.slice(1), {",
    );
    // `spawnSync` is still in this file for one short thing — the `sudo kill` that
    // stops the child, asserted below. It must never again be the way atoma starts.
    expect(
      source.includes("spawnSync(argv[0]!"),
      `${LAUNCH}: the unbounded wait is what left a hung run in the step until the job timeout`,
    ).toBe(false);
  });

  /**
   * The stop, and why it is asserted here rather than described.
   *
   * The `sudo` this run spawns is setuid, so its real uid stays the runner user's and
   * a group signal from here is delivered to it — succeeding — while atoma, which
   * that `sudo` became or started, is the tool user's and is not this user's to
   * signal. A stop that reads the group signal's success as a stop never reaches
   * atoma, and looks correct on every test that owns its child. The grant has to be
   * issued as well, which `atoma-launch.test.ts` pins with a live child.
   */
  test("stops the child through the grant the run already holds", () => {
    expect(
      source,
      `${LAUNCH}: the signal has to go through \`sudo -n -u TOOL_USER\`, the grant that started atoma`,
    ).toContain('"-u", TOOL_USER, "kill"');
    expect(source, `${LAUNCH}: the ceiling path must use it`).toContain("stop: stopProcess");
  });
});
