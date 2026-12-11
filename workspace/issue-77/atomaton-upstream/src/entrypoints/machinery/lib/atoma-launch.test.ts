/**
 * atoma-launch.test.ts — the wait is bounded and the output arrives while it lasts.
 *
 * Every case here is driven through `runBounded` with a command of its own, so what
 * is being tested is the spawn itself rather than atoma: that a child's output is on
 * disk before it ends, that an append-mode log keeps the earlier turn's text, and
 * that a child which never comes back is stopped at the ceiling with what it wrote
 * still there.
 */
import { describe, expect, test } from "bun:test";
import { spawn } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { TOOL_USER } from "../../../domain/machinery/machinery-layout.ts";
import { LAUNCH_HEADROOM_SECS, TIMED_OUT, launchCeilingSecs, runBounded, stopProcess } from "./atoma-launch.ts";

/** Two files in a directory of their own, as the caller would have supplied them. */
function files(): { outFile: string; logsFile: string } {
  const dir = mkdtempSync(join(tmpdir(), "atoma-launch-"));
  return { outFile: join(dir, "atomaton_output.txt"), logsFile: join(dir, "atomaton_logs.txt") };
}

function bounds(over: Partial<Parameters<typeof runBounded>[1]> & { outFile: string; logsFile: string }) {
  return {
    ceilingSecs: 20,
    killGraceSecs: 1,
    appendLogs: false,
    mirror: (_chunk: Buffer) => {},
    // The real stop, so the children these tests spawn are ended the way atoma is.
    stop: stopProcess,
    ...over,
  };
}

describe("atoma's output while the run lasts", () => {
  test("stdout is written as it arrives, not once the child ends", async () => {
    const { outFile, logsFile } = files();
    const started = runBounded(["bash", "-c", "printf first; sleep 0.5; printf second"], bounds({ outFile, logsFile }));

    // Mid-flight: the child is still in its sleep, and the first chunk is already on
    // disk. This is the fact a hung run needs — evidence before the wait is over.
    await Bun.sleep(250);
    expect(readFileSync(outFile, "utf8")).toBe("first");

    expect(await started).toBe(0);
    expect(readFileSync(outFile, "utf8")).toBe("firstsecond");
  });

  test("stderr is written as it arrives, and mirrored to the step's own log", async () => {
    const { outFile, logsFile } = files();
    const mirrored: string[] = [];
    const started = runBounded(
      ["bash", "-c", "printf note >&2; sleep 0.5; printf end >&2"],
      bounds({ outFile, logsFile, mirror: (chunk: Buffer) => { mirrored.push(chunk.toString()); } }),
    );

    await Bun.sleep(250);
    expect(readFileSync(logsFile, "utf8")).toBe("note");

    expect(await started).toBe(0);
    expect(readFileSync(logsFile, "utf8")).toBe("noteend");
    // The same bytes, in the same order, in the step's log — which is where a person
    // looks while the job is still running.
    expect(mirrored).toEqual(["note", "end"]);
  });

  test("a second turn's log is appended to, and the first turn's output is not", async () => {
    const { outFile, logsFile } = files();
    writeFileSync(outFile, "first turn's report");
    writeFileSync(logsFile, "earlier turn\n");

    expect(
      await runBounded(["bash", "-c", "printf again; printf more >&2"], bounds({ outFile, logsFile, appendLogs: true })),
    ).toBe(0);
    expect(readFileSync(logsFile, "utf8")).toBe("earlier turn\nmore");
    // `outFile` is this run's report and is rewritten either way.
    expect(readFileSync(outFile, "utf8")).toBe("again");
  });

  test("a first turn's log is replaced", async () => {
    const { outFile, logsFile } = files();
    writeFileSync(logsFile, "stale\n");

    expect(await runBounded(["bash", "-c", "printf fresh >&2"], bounds({ outFile, logsFile }))).toBe(0);
    expect(readFileSync(logsFile, "utf8")).toBe("fresh");
  });

  test("an output file exists even when the child writes nothing", async () => {
    const { outFile, logsFile } = files();
    writeFileSync(outFile, "stale");
    expect(await runBounded(["bash", "-c", "true"], bounds({ outFile, logsFile }))).toBe(0);
    expect(readFileSync(outFile, "utf8")).toBe("");
  });
});

describe("a run that does not come back", () => {
  /**
   * The shape of the reported hang: the child starts, writes something, and then
   * stops — for hours, in the real one. Here it stops for longer than the ceiling,
   * which is all the difference a test needs.
   */
  test("is ended at the ceiling, with what it wrote still there", async () => {
    const { outFile, logsFile } = files();

    const status = await runBounded(
      ["bash", "-c", "printf partial; sleep 30"],
      bounds({ outFile, logsFile, ceilingSecs: 0.3, killGraceSecs: 0.3 }),
    );

    expect(status).toBe(TIMED_OUT);
    expect(readFileSync(outFile, "utf8")).toBe("partial");
    expect(readFileSync(logsFile, "utf8")).toContain("no exit within 0.3s");
  });

  test("is killed outright when it outlasts SIGTERM", async () => {
    const { outFile, logsFile } = files();
    const startedAt = Date.now();

    // `trap '' TERM` holds the shell the signal cannot end, so this reaches the
    // SIGKILL after the grace — and still ends the wait rather than sitting in it.
    const status = await runBounded(
      ["bash", "-c", "trap '' TERM; printf up; while :; do sleep 0.05; done"],
      bounds({ outFile, logsFile, ceilingSecs: 0.2, killGraceSecs: 0.3 }),
    );

    expect(status).toBe(TIMED_OUT);
    expect(readFileSync(outFile, "utf8")).toBe("up");
    expect(Date.now() - startedAt).toBeLessThan(5_000);
  });

  test("its exit status is distinct from every other this file produces", () => {
    // 0 and 2 are endings atoma writes; 126, 127 and 143 are the exec failures and
    // the stop watcher below. A reader has to be able to tell the ceiling apart.
    expect([0, 1, 2, 126, 127, 143]).not.toContain(TIMED_OUT);
  });

  test("is signalled at the ceiling, then killed after the grace", async () => {
    const { outFile, logsFile } = files();
    const signals: string[] = [];

    const status = await runBounded(
      ["bash", "-c", "trap '' TERM; printf up; while :; do sleep 0.05; done"],
      bounds({
        outFile,
        logsFile,
        ceilingSecs: 0.2,
        killGraceSecs: 0.2,
        stop: (child, signal) => {
          signals.push(signal);
          stopProcess(child, signal);
        },
      }),
    );

    expect(signals).toEqual(["SIGTERM", "SIGKILL"]);
    expect(status).toBe(TIMED_OUT);
  });

  /**
   * The bound is a promise about the STEP, not about the child. On the runner the
   * process this spawned belongs to another user, so a signal from here is EPERM —
   * and a child that cannot be stopped keeps its handle open, which holds the parent
   * until the child's own exit: the four-hour hang with a ceiling drawn around it.
   * So this runs in a process of its own, and the assertion is that it finishes.
   */
  test("ends the step even when nothing answers the signal", async () => {
    const { outFile, logsFile } = files();
    const script = join(mkdtempSync(join(tmpdir(), "atoma-launch-")), "unreachable.ts");
    writeFileSync(
      script,
      [
        `import { runBounded } from ${JSON.stringify(join(import.meta.dir, "atoma-launch.ts"))};`,
        `const status = await runBounded(["bash", "-c", "sleep 30"], {`,
        `  ceilingSecs: 0.2, killGraceSecs: 0.2, appendLogs: false, mirror: () => {}, stop: () => {},`,
        `  outFile: ${JSON.stringify(outFile)}, logsFile: ${JSON.stringify(logsFile)},`,
        `});`,
        `console.log("status", status);`,
        ``,
      ].join("\n"),
    );

    const run = Bun.spawnSync({ cmd: [process.execPath, "run", script], timeout: 20_000 });
    expect(
      run.exitCode,
      "the step never ended: the child nothing could stop held the process open",
    ).toBe(0);
    expect(run.stdout.toString()).toContain(`status ${TIMED_OUT}`);
  }, 30_000);
});

describe("stopping the child", () => {
  /**
   * The state a hosted runner is in, and the reason the grant cannot be a fallback.
   *
   * The `sudo` this run spawns is setuid, so only its effective and saved uid become
   * root's while its REAL uid stays the runner user's — and `kill(2)` allows a signal
   * when the sender's real uid matches the target's. The group signal is therefore
   * DELIVERED and returns success, having reached `sudo` alone: atoma, which that
   * `sudo` became or started, is the tool user's and stays running.
   *
   * So this holds a live child this user's group signal DOES stop, and requires the
   * grant to be issued for it anyway. A stop that returns once the group signal has
   * succeeded — which is what the runner's `sudo` makes it look like — writes nothing
   * into `recorded`, and this test goes red.
   */
  test("goes through the tool user's grant even for a child this user can signal", () => {
    const dir = mkdtempSync(join(tmpdir(), "atoma-launch-"));
    const recorded = join(dir, "argv.txt");
    writeFileSync(join(dir, "sudo"), `#!/bin/bash\nprintf '%s\\n' "$@" >> ${JSON.stringify(recorded)}\n`);
    chmodSync(join(dir, "sudo"), 0o755);

    const child = spawn("bash", ["-c", "sleep 30"], { stdio: "ignore", detached: true });
    const path = process.env.PATH;
    process.env.PATH = `${dir}:${path}`;
    try {
      stopProcess(child, "SIGTERM");
    } finally {
      process.env.PATH = path;
      // The fake `sudo` signalled nothing, so the child is still here; take the group
      // down. Harmless when the real group signal above already did.
      try {
        process.kill(-child.pid!, "SIGKILL");
      } catch {
        child.kill("SIGKILL");
      }
    }

    expect(readFileSync(recorded, "utf8").trim().split("\n")).toEqual([
      "-n",
      "-u",
      TOOL_USER,
      "kill",
      "-s",
      "SIGTERM",
      "--",
      `-${child.pid}`,
    ]);
  });
});

describe("a command that never started", () => {
  test("is 127 when it cannot be found", async () => {
    const { outFile, logsFile } = files();
    expect(await runBounded(["atomaton-no-such-command"], bounds({ outFile, logsFile }))).toBe(127);
    expect(readFileSync(logsFile, "utf8")).toContain("atomaton-no-such-command:");
  });

  test("is 126 when it cannot be executed", async () => {
    const { outFile, logsFile } = files();
    const file = join(mkdtempSync(join(tmpdir(), "atoma-launch-")), "not-executable");
    writeFileSync(file, "#!/bin/sh\ntrue\n");
    chmodSync(file, 0o644);

    expect(await runBounded([file], bounds({ outFile, logsFile }))).toBe(126);
  });
});

describe("the ceiling above atoma's own budget", () => {
  test("is the budget plus the headroom, never at or below the budget", () => {
    for (const budget of [300, 3_600, 14_100]) {
      expect(launchCeilingSecs(budget)).toBe(budget + LAUNCH_HEADROOM_SECS);
      expect(launchCeilingSecs(budget)).toBeGreaterThan(budget);
    }
  });
});
