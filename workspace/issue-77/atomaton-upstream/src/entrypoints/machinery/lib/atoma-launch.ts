/**
 * atoma-launch.ts — the one place that starts atoma, and the only `sudo` between
 * the runner and the agent.
 *
 * Every server atoma starts is a child of this process, so one `sudo -u` here
 * puts the credential-holding class on its user; the shell and third-party
 * servers are dropped a second time by `run_as_untrusted.sh`, from their own
 * entries in the generated tools file. `env` in front rather than
 * `--preserve-env`: the latter needs a sudoers permission a self-hosted runner
 * may not grant, and both were measured, so the portable one is used. Only what
 * a server actually reads is passed; the credentials are not here at all, they
 * are in the file atoma deletes.
 *
 * HOME stays the runner's so the toolchain resolves. It is not writable by
 * either tool user, and the caches are redirected by `buildAgentEnv`.
 *
 * Both invocations of atoma in a run — the first turn, and the second turn a
 * stalled run is offered — come through `launchAtoma`, so they cannot drift: the
 * argv, the environment, and the redirections are one function. The caller owns
 * the files (`--out`, `--logs`) and the budget; this owns the exec.
 *
 * ## Why the wait is bounded, and why the output is streamed
 *
 * This was `spawnSync`, which waits for as long as the child lives and hands back
 * its output only once it has ended. atoma's `--max-runtime-secs` bounds its loop
 * and not the start-up path around it, so a run that stopped before the loop had
 * no limit at all: it was waited on until the JOB's own four-hour timeout killed
 * the job, and a killed job reaches none of the steps that save the session or
 * write the ending. The step simply went quiet, and the issue stayed claimed.
 *
 * Two things close that, and neither is a second watchdog:
 *
 *   - the wait ends at `budgetSecs + LAUNCH_HEADROOM_SECS`, a bounded distance
 *     past the budget atoma was given, leaving the job's own reserve for the steps
 *     after the agent;
 *   - the child's output is written as it arrives — to `--out` and `--logs`, and
 *     mirrored to the step's log — so a run that hangs leaves how far it got
 *     instead of leaving nothing.
 *
 * The exit status of a run cut by the ceiling is `TIMED_OUT`, which no other
 * ending here produces, so what happened is readable from the code as well as
 * from the log.
 *
 * Ending the wait and ending the process are two different promises, and both are
 * kept: the child is signalled through the grant this run already holds to start it
 * (see `stopProcess`), and if nothing answers, this process is let go rather than
 * left waiting — a bound that still waits for a process nobody can stop is no bound
 * at all.
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { closeSync, openSync, writeSync } from "node:fs";
import { join } from "node:path";
import {
  AGENT_DEFINITIONS_DIR,
  PROMPT_TEMPLATE,
  SKILLS_DIR,
  TOOL_USER,
} from "../../../domain/machinery/machinery-layout.ts";

/**
 * How far past its own budget atoma may run before this ends it.
 *
 * Two numbers decide it, and it has to fit between them.
 *
 * Below: atoma's own `--max-runtime-secs` bounds the loop and nothing before it —
 * `check-live-tools.ts` says the same in its own words — so the time atoma allows
 * an MCP server to initialise (its default is 120 seconds) is legitimate work that
 * sits outside the budget. A ceiling at the budget would cut a run that is working.
 *
 * Above: `prepare.ts` keeps 300 seconds of the job for what happens after the agent
 * stops — saving the session, posting the result comment, dispatching what comes
 * next — and a ceiling that spent all of it would leave a run cut here with no room
 * to say so. That reserve is why this number is smaller than it looks: 180 leaves it
 * 120.
 *
 * The gap is a ceiling on the WAIT, not a second budget. An ordinary run ends at its
 * own budget, seconds inside this; only a run that never comes back reaches it.
 */
export const LAUNCH_HEADROOM_SECS = 180;

/**
 * The exit status of a run this ended at the ceiling.
 *
 * `timeout(1)`'s number for a command it had to end, chosen so the classification
 * reads it as what it is: not `0` or `2` (an ending atoma wrote into the session),
 * and not one of the codes this file maps a failed exec onto — 126, 127 for the
 * shell, 143 for the stop watcher's SIGTERM. A reader of the code alone can tell
 * this apart from the person who stopped the run.
 */
export const TIMED_OUT = 124;

/** How long a signalled child has to go away before it is killed outright. */
const KILL_GRACE_SECS = 10;

/** The ceiling above atoma's own budget, in seconds. */
export function launchCeilingSecs(budgetSecs: number): number {
  return budgetSecs + LAUNCH_HEADROOM_SECS;
}

export interface LaunchOpts {
  /** The agent's name — selects the definition file. */
  agent: string;
  /** The machinery root: `${MACHINERY_ROOT_VAR}`'s value in the caller's environment. */
  machineryRoot: string;
  toolsFile: string;
  credentialsFile: string;
  stopFile: string;
  /** In-session and out-session are the same file, as the runner has always passed them. */
  session: string;
  /** Where atoma's stdout lands — this run's report. */
  outFile: string;
  /** Where atoma's stderr lands — the run log. Appended to on a second turn. */
  logsFile: string;
  appendLogs: boolean;
  budgetSecs: number;
  /** The tool server's environment, as `NAME=VALUE` — see `buildAgentEnv`. */
  envEntries: string[];
}

/** One run of atoma. Returns its exit code and writes nothing to stdout. */
export async function launchAtoma(opts: LaunchOpts): Promise<number> {
  const argv = [
    "sudo", "-n", "-u", TOOL_USER, "env", ...opts.envEntries,
    "atoma", "run",
    "--agent-def", join(opts.machineryRoot, AGENT_DEFINITIONS_DIR, `${opts.agent}.md`),
    "--in-session", opts.session,
    "--out-session", opts.session,
    "--template", join(opts.machineryRoot, PROMPT_TEMPLATE),
    "--skills-dir", join(opts.machineryRoot, SKILLS_DIR),
    "--max-runtime-secs", String(opts.budgetSecs),
    "--stop-file", opts.stopFile,
    "--loop-retries",
    "--credentials-file", opts.credentialsFile,
    "--tools-file", opts.toolsFile,
  ];
  return runBounded(argv, {
    ceilingSecs: launchCeilingSecs(opts.budgetSecs),
    killGraceSecs: KILL_GRACE_SECS,
    outFile: opts.outFile,
    logsFile: opts.logsFile,
    appendLogs: opts.appendLogs,
    // The step's own log. stderr rather than stdout because this script prints
    // nothing on stdout: the runner's step reads its exit code, and anything written
    // there would be read as a result by whoever next captures it.
    mirror: (chunk) => {
      process.stderr.write(chunk);
    },
    stop: stopProcess,
  });
}

/** Where one child's output goes, and how long it may take. */
export interface Bounds {
  /** Wall-clock ceiling for the child, in seconds. */
  ceilingSecs: number;
  /** How long to wait after SIGTERM before SIGKILL. */
  killGraceSecs: number;
  /** The child's stdout, rewritten by every run. */
  outFile: string;
  /** The child's stderr; the earlier turn's text stays when `appendLogs` is set. */
  logsFile: string;
  appendLogs: boolean;
  /** Where each chunk is relayed as it arrives — the step's own log. */
  mirror: (chunk: Buffer) => void;
  /** How the child, and what it started, are stopped at the ceiling. */
  stop: (child: ChildProcess, signal: NodeJS.Signals) => void;
}

/**
 * Run one child to its end or to the ceiling, streaming its output as it arrives.
 *
 * Everything about the exec that is not atoma's argv lives here, so the tests can
 * drive it with a command of their own rather than with atoma.
 */
export async function runBounded(argv: string[], bounds: Bounds): Promise<number> {
  // Opened once, not appended per chunk: a write per syscall is also how the
  // append/overwrite rule stays exactly what it was — `outFile` is this run's, and
  // `logsFile` keeps the earlier turn's only when the caller says so.
  const outFd = openSync(bounds.outFile, "w");
  const logsFd = openSync(bounds.logsFile, bounds.appendLogs ? "a" : "w");
  try {
    return await watchChild(argv, bounds, outFd, logsFd);
  } finally {
    closeSync(outFd);
    closeSync(logsFd);
  }
}

function watchChild(argv: string[], bounds: Bounds, outFd: number, logsFd: number): Promise<number> {
  const child = spawn(argv[0]!, argv.slice(1), {
    // stdin closed rather than piped: atoma reads the session, never stdin, and a
    // pipe nobody writes to is a wait with no end — the shape this whole function
    // exists to bound.
    stdio: ["ignore", "pipe", "pipe"],
    // Its own process group, so a kill reaches what the command started and not only
    // the `sudo` this spawned. Without it, a grandchild holding the pipes keeps the
    // process from ever being closed, and the step waits again one level down —
    // measured: a `bash` whose subshell held the pipe never emitted `close`.
    //
    // What that costs: a job cancelled from outside no longer reaches atoma through
    // the runner's process group, so it stops at its own budget instead of at once.
    // A step that could not end at all is the failure being fixed here, and this is
    // the trade taken for it.
    detached: true,
  });

  const relay = (fd: number) => (chunk: Buffer) => {
    writeSync(fd, chunk);
    bounds.mirror(chunk);
  };
  child.stdout?.on("data", relay(outFd));
  child.stderr?.on("data", relay(logsFd));

  return new Promise<number>((resolve) => {
    const timers: NodeJS.Timeout[] = [];
    let settled = false;
    let timedOut = false;
    let spawnError: NodeJS.ErrnoException | undefined;

    const note = (line: string) => {
      const chunk = Buffer.from(`${line}\n`);
      writeSync(logsFd, chunk);
      bounds.mirror(chunk);
    };

    const settle = (status: number) => {
      if (settled) return;
      settled = true;
      for (const timer of timers) clearTimeout(timer);
      resolve(status);
    };

    child.on("error", (error) => {
      // A spawn that never happened has no exit code, and reading its absence as 0
      // would report "atoma succeeded" — the exact lie the inline bash's
      // `|| EXIT_CODE=$?` could not tell. The shell's own conventions name the two
      // ways an exec can fail (not found, not executable); reuse them so the logs
      // read the way the old step's did.
      spawnError = error as NodeJS.ErrnoException;
      note(`${argv[0]}: ${error.message}`);
      settle(execFailureStatus(spawnError));
    });

    child.on("close", (code, signal) => {
      if (timedOut) return settle(TIMED_OUT);
      if (spawnError) return settle(execFailureStatus(spawnError));
      if (code === null && signal === "SIGTERM") {
        // Killed rather than exited — the stop watcher's SIGTERM. The shell reports
        // 128+n; keep that spelling so the ending classification reads the same
        // numbers it always has.
        return settle(143);
      }
      settle(code ?? 1);
    });

    timers.push(
      setTimeout(() => {
        timedOut = true;
        note(
          `atoma-launch: no exit within ${bounds.ceilingSecs}s, the ceiling above its own ` +
            `budget; stopping it here so the step ends with what it wrote rather than with nothing`,
        );
        bounds.stop(child, "SIGTERM");
        timers.push(
          setTimeout(() => {
            bounds.stop(child, "SIGKILL");
            timers.push(
              setTimeout(() => {
                // Nothing died, or something outside the group still holds the pipes.
                // The wait ends here either way: the step's own end is what this
                // ceiling promises, and `unref` is what lets this process go while
                // the child lives — measured: without it the parent waits for the
                // child's own exit, which is the four-hour hang again.
                note(
                  "atoma-launch: still running after SIGKILL; ending the step here and leaving it",
                );
                child.stdout?.destroy();
                child.stderr?.destroy();
                child.unref();
                settle(TIMED_OUT);
              }, 5_000),
            );
          }, bounds.killGraceSecs * 1_000),
        );
      }, bounds.ceilingSecs * 1_000),
    );
  });
}

/** The exit status a failed exec is reported as, in the shell's own numbers. */
export function execFailureStatus(error: NodeJS.ErrnoException): number {
  if (error.code === "ENOENT") return 127;
  if (error.code === "EACCES") return 126;
  return 1;
}

/**
 * Stop the child, and what it started.
 *
 * Two signals, and BOTH are issued every time, because neither reaches everything on
 * its own.
 *
 * The group signal from here is the whole story wherever this process owns the child
 * — a self-hosted runner running as root, a test's own `bash`. `detached` gave the
 * child a group of its own, so one call reaches everything in it.
 *
 * On a hosted runner it is not, and the reason is the opposite of a permission error.
 * The `sudo` this spawned is setuid, so only its effective and saved uid become
 * root's while its REAL uid stays the runner user's — and `kill(2)` allows a signal
 * when the sender's real uid matches the target's. So the group signal is DELIVERED
 * and returns success, having reached `sudo` alone: atoma, which that `sudo` became
 * or started, belongs to the tool user and is not this user's to signal. A stop that
 * succeeds against the wrapper looks like a stop and is not one.
 *
 * So the same signal is also issued through the grant this run already holds to start
 * atoma at all — `sudo -n -u TOOL_USER` — as the tool user, to the group. The group
 * id is the pid `detached` gave the child and it outlives its leader: as long as
 * anything `sudo` started is still in that group, `kill -s SIGKILL -- -<pgid>` as the
 * tool user reaches atoma and the servers that user owns. `kill` succeeds if it
 * reached anything, and the root-owned `sudo` it cannot signal does not need ending.
 *
 * Exported because this shape is asserted: `atoma-launch.test.ts` holds a live child
 * of this user's — one the group signal stops — and requires the grant to be issued
 * for it anyway. A conditional fallback passes that test and fails on the runner.
 */
export function stopProcess(child: ChildProcess, signal: NodeJS.Signals): void {
  if (child.pid === undefined) return;
  try {
    process.kill(-child.pid, signal);
  } catch {
    // Not this user's group, or already gone. The grant below is what is left.
  }
  spawnSync("sudo", ["-n", "-u", TOOL_USER, "kill", "-s", signal, "--", `-${child.pid}`], {
    stdio: "ignore",
  });
}
