#!/usr/bin/env bun
/**
 * Foreground-only shell MCP server for deterministic agent validation commands.
 *
 * Runs as the UNTRUSTED OS user, on the same filesystem as every other tool
 * server -- no container, no separate home, nothing for an agent to reason about.
 * The servers that hold credentials run as a different user, which is what stops a
 * command here from reading their environment blocks. That user has no sudo, and
 * the shell's user has none either: with sudo, `cat /proc/<pid>/environ` reads any
 * process whatever else is arranged.
 *
 * It holds no credentials of its own (`env: {}` under `tools.servers`). What it can
 * and cannot reach is in that file's `shell` entry and in `docs/tools/boundaries.md`,
 * including the channels a second uid does not close.
 */
import { buildMcpTools, defineMcpTool, serveMcpServer, z } from "../../../adapters/mcp/mcp-tool.ts";
import { literalsFrom, redact } from "../../../shared/redaction.ts";
import { capText, TOOL_OUTPUT_BUDGET } from "../../../shared/tool-output.ts";
import { RUN_CREDENTIALS } from "../../../domain/delivery/declared-secrets.ts";
import { resolve } from "node:path";

/**
 * This server's diagnostics, prefixed like every other server's.
 *
 * `console.error`, never the other one: this process's stdout is the JSON-RPC
 * transport. The prefix is what identifies which server a line came from in a
 * run log that interleaves all five, which is why `serveMcpServer` takes it as
 * a parameter rather than owning one.
 */
function log(message: string): void {
  console.error(`[atomaton-shell] ${message}`);
}

// The cap and the direction of the cut both come from `shared/tool-output.ts`.
// This server had its own `MAX_OUTPUT_BYTES = 1_000_000`, which was twenty times
// every other tool's and, on its own, more than a 200k context window -- and it kept
// the HEAD, so a build log that overran lost the compiler error and returned the
// banner. See that module for the measurements.

/**
 * Variables holding a credential, if this process was handed any.
 *
 * On a runner it is handed none, and this list is empty. Two things say so:
 * `tools.servers` gives this server `env: {}`, and Atoma strips every credential
 * from a server that does not name one. The literal-value pass below therefore
 * finds nothing to remove, and only the shape patterns do any work.
 *
 * A third reason used to be here — "this process runs in a container
 * that cannot see the servers which DO hold them" — and the confinement rework removed the
 * container. What stands in its place protects the OTHER servers rather than this
 * one: they make themselves unreadable. It is not a reason this list is empty, so
 * it does not belong in this comment.
 *
 * `redact-stream.ts` says the same thing about its own situation; this comment
 * used to claim the opposite, describing an environment the server had before
 * per-tool credential routing existed.
 *
 * It is kept for the case where the values ARE present: a hand-run `atoma` with
 * the keys exported in the shell. There the literal pass is the stronger of the
 * two, since an exact value needs no pattern to guess at.
 *
 * `ATOMA_PROVIDER` and the rest of the run's configuration are absent on
 * purpose. They are not secret, and redacting a value like `openai` would blank
 * every mention of the word.
 */
const SECRET_ENV_NAMES = [
  ...RUN_CREDENTIALS,
  // The two GitHub names a run does not supply but a project might, so a value under
  // either is still redacted from this server's own output.
  "GITHUB_TOKEN",
  "GITHUB_PERSONAL_ACCESS_TOKEN",
] as const;

/**
 * Read once, at startup: the values do not change during a run, and rebuilding
 * the list per command would sort them on every call.
 */
const SECRET_LITERALS = literalsFrom(process.env, SECRET_ENV_NAMES);

const SHELL_EXECUTE_SCHEMA = z.object({
  command: z.string().min(1).describe("Shell command to execute with bash."),
  working_directory: z.string().optional().describe("Directory in which to run the command. Must be inside the checked-out repository; anywhere else is refused. Defaults to the server working directory, and the result names the absolute path it actually ran in."),
  environment_variables: z.record(z.string()).optional().describe("Environment variables to add or override for this command."),
  input_data: z.string().optional().describe("Text to provide on standard input."),
  timeout_seconds: z.number().int().min(1).max(3600).optional().default(300).describe("Maximum foreground execution time in seconds. Defaults to 300."),
  execution_mode: z.literal("foreground").optional().default("foreground").describe("Only foreground execution is supported."),
});

/** Longest command echoed to the run log. Long enough to identify a command. */
const LOGGED_COMMAND_CHARS = 200;

/**
 * How long the command is given to exit after SIGTERM before SIGKILL follows.
 *
 * One signal is not a stop. Measured before this was added: `trap '' TERM; sleep 30`
 * with `timeout_seconds: 2` ran its full thirty seconds and came back as
 * `status: "timeout", exit_code: 0` with its own output — the ceiling bounded
 * nothing, and the value it returned read as a success.
 *
 * Five seconds is long enough for a command that handles TERM to finish writing what
 * it was writing — a test runner emitting its report, a build closing its journal — so
 * a shorter grace would turn a graceful stop into a hard one for exactly the commands
 * that obeyed. It is deliberately shorter than the ten `atoma-launch` gives a step
 * (`KILL_GRACE_SECS`): that grace covers a whole `atoma run` flushing its session,
 * while this covers one command whose remaining output is lost either way. Only a
 * command already past its ceiling spends it.
 */
const KILL_GRACE_MS = 5_000;

/**
 * The status the shell reports for a process ended by a signal: 128 + the signal's
 * number, which is also what `child.exited` resolves to here.
 */
const KILLED_EXIT = { SIGTERM: 143, SIGKILL: 137 } as const;

/** `timeout(1)`'s status for a command that reached its deadline without finishing. */
const TIMED_OUT_EXIT = 124;

/**
 * Signal the command and everything it started.
 *
 * The whole group, not the `bash` alone: a command's own children outlive a signal to
 * the shell and keep the output pipes open, so the wait for EOF ended when the child
 * ended rather than at the ceiling — measured: SIGKILL to the `bash` of a
 * `trap '' TERM; sleep 10` returned 137 at 1s and the result was only assembled at
 * 10s. `detached` on the spawn is what gives it a group of its own to signal.
 *
 * What that costs: the command no longer shares this server's group, so a signal sent
 * to the server's group does not reach it — the same trade `atoma-launch` records.
 */
function signalCommand(child: { pid: number }, signal: "SIGTERM" | "SIGKILL"): void {
  try {
    process.kill(-child.pid, signal);
  } catch {
    // ESRCH: nothing is left in the group, which is the outcome this was for.
  }
}

/**
 * The exit status and signal a command the ceiling stopped is reported with.
 *
 * Never the command's own status. `trap '' TERM` exits 0, and 0 is the success shape
 * the ceiling exists to prevent — and a command whose DESCENDANT had to be killed exits
 * 143 when the shell itself took the TERM, which would understate a forced kill as a
 * graceful one. What decides is how far the call got before it settled: the KILL only
 * runs when the grace expired with the call still open, so a settle after it is a call
 * the KILL ended, whatever the shell exited with.
 */
function timeoutOutcome(
  exitCode: number,
  stoppedBy: "SIGTERM" | "SIGKILL" | undefined,
): { exitCode: number; signal?: "SIGTERM" | "SIGKILL" } {
  if (stoppedBy === "SIGKILL") return { exitCode: KILLED_EXIT.SIGKILL, signal: "SIGKILL" };
  if (exitCode === KILLED_EXIT.SIGTERM) return { exitCode: KILLED_EXIT.SIGTERM, signal: "SIGTERM" };
  // It outlived the deadline, ignored the TERM and then finished on its own: neither
  // signal of ours ended it, so the deadline answers.
  return { exitCode: TIMED_OUT_EXIT };
}

/**
 * Record what the agent ran, so a run's cost can be read from its log.
 *
 * One engineer run was measured making 111 of these calls out of 152 tool calls,
 * across 134 inference iterations — and the log said only that
 * `bash` had been called, which cannot tell repeated searching
 * from repeated test runs from an agent going in circles.
 *
 * `console.error`, never the other one: this process's stdout is the JSON-RPC
 * transport.
 *
 * Redacted, then truncated. A command line is a place credentials appear —
 * pasted into a curl, exported before a script — and this log is written by the
 * process rather than by Actions, so nothing else would catch one. Truncation
 * still bounds what a shape nobody recognises can reveal.
 */
function logCommand(command: string): void {
  const flat = redact(command, SECRET_LITERALS).replace(/\s+/g, " ").trim();
  const shown = flat.length > LOGGED_COMMAND_CHARS ? `${flat.slice(0, LOGGED_COMMAND_CHARS)}…` : flat;
  log(`exec: ${shown}`);
}

async function executeShell(args: z.infer<typeof SHELL_EXECUTE_SCHEMA>): Promise<string> {
  const startedAt = Date.now();
  logCommand(args.command);
  // The directory the command actually runs in, named back in the result.
  // `working_directory` is optional and defaults to this process's own, so a caller who
  // left it out and one whose value was silently dropped both get an answer with no
  // trace of where it ran -- and a relative path resolved somewhere else reads as a
  // command that found nothing rather than as the wrong directory. Absolute, because a
  // relative one is the frame the caller already cannot tell apart from the default.
  const cwd = resolve(args.working_directory ?? process.cwd());
  const child = Bun.spawn(["bash", "-lc", args.command], {
    cwd,
    env: { ...process.env, ...args.environment_variables },
    stdin: args.input_data === undefined ? "ignore" : "pipe",
    stdout: "pipe",
    stderr: "pipe",
    // A process group of its own, so the ceiling's signal reaches what the command
    // started and not only the shell. See `signalCommand`.
    detached: true,
  });

  if (args.input_data !== undefined) {
    if (!child.stdin) throw new Error("Shell process stdin is unavailable");
    child.stdin.write(args.input_data);
    child.stdin.end();
  }

  let timedOut = false;
  let stoppedBy: "SIGTERM" | "SIGKILL" | undefined;
  let killTimer: ReturnType<typeof setTimeout> | undefined;
  const timer = setTimeout(() => {
    timedOut = true;
    stoppedBy = "SIGTERM";
    signalCommand(child, "SIGTERM");
    // Armed until the whole call settles, not until the shell exits: a child the shell
    // started can still hold the pipes this call is waiting on, and that is the case
    // the grace is for.
    killTimer = setTimeout(() => {
      stoppedBy = "SIGKILL";
      signalCommand(child, "SIGKILL");
    }, KILL_GRACE_MS);
  }, args.timeout_seconds * 1000);

  const [exitCode, stdout, stderr] = await Promise.all([
    child.exited,
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]).finally(() => {
    clearTimeout(timer);
    if (killTimer) clearTimeout(killTimer);
  });

  // Redact before truncating, so the size reported is the size of what is
  // actually returned, and before anything is returned at all: this value goes
  // into the session on the `atomaton-data` branch and can be quoted into an issue
  // comment, neither of which GitHub Actions masks.
  //
  // `both` ends, because command output is both kinds of text at once: a quarter
  // at the front for the command's own echo or the first failing test, and the
  // rest at the end, where a build error is.
  //
  // The two streams SHARE one budget rather than each getting one, so a command
  // that writes heavily to both cannot return twice the intended volume. stdout
  // takes three quarters: a failing command's message on stderr is short, and the
  // detail that explains it is on stdout.
  const truncate = (raw: string, budget: number): { text: string; truncated: boolean } => {
    const capped = capText(redact(raw, SECRET_LITERALS), budget, "both");
    return { text: capped.text, truncated: capped.dropped > 0 };
  };
  const out = truncate(stdout, Math.floor(TOOL_OUTPUT_BUDGET * 0.75));
  const err = truncate(stderr, Math.floor(TOOL_OUTPUT_BUDGET * 0.25));
  const elapsedMs = Date.now() - startedAt;

  // Size matters as much as count. Every byte returned here enters the session
  // and is resent on each later inference, so a few large outputs explain a
  // growing prompt better than a call count does.
  log(
    `exit=${exitCode} ${elapsedMs}ms ` +
      `stdout=${Buffer.from(out.text).length}B stderr=${Buffer.from(err.text).length}B` +
      (out.truncated || err.truncated ? " (truncated)" : ""),
  );

  const outcome = timedOut ? timeoutOutcome(exitCode, stoppedBy) : { exitCode };

  return JSON.stringify({
    status: timedOut ? "timeout" : exitCode === 0 ? "completed" : "failed",
    exit_code: outcome.exitCode,
    // Only a stop of the ceiling's has one, and only then does the result say which:
    // an agent reading `SIGKILL` knows the command ignored the TERM it was given.
    ...("signal" in outcome ? { signal: outcome.signal } : {}),
    working_directory: cwd,
    stdout: out.text,
    stderr: err.text,
    output_truncated: out.truncated || err.truncated,
    execution_time_ms: elapsedMs,
  });
}

const { tools, dispatch } = buildMcpTools([
  defineMcpTool({
    name: "bash",
    description: "Execute one foreground bash command and return its exit code, the directory it ran in, stdout, stderr, and duration. Use this for tests, builds, linting, and focused read-only inspection. Set timeout_seconds for commands that may run longer than five minutes. Commands run on the same machine and with the same filesystem as every other tool: a file you write in the repository is the same file `github` commits and the files server reads, at the same path. Writes OUTSIDE the repository mostly fail rather than silently not persisting: $HOME is not writable and system packages cannot be installed. $HOME itself also cannot be LISTED -- `ls ~` is refused -- while paths under it can be read and executed, so use `command -v` or a direct path rather than listing the home directory to find a toolchain. /tmp is writable. Within it, `/tmp/atomaton-workspace` is the one place that SURVIVES: anything you leave there is restored on the next run on this issue and is shared with the other agents working on it. Put notes, scratch scripts and intermediate output there rather than in the repository, where they would be committed as part of the work. Elsewhere under /tmp is fine for scratch that does not need to outlive the run. That is a real error you can read, not a write that looks like it worked. If something must persist, add it to `environment.setup_commands` in .github/atomaton/config.yaml and say so in your report; a person merges that and the next run has it. Some commands are routed to MCP tools instead of running here -- Git mutations, `gh`, `curl`, `wget`, `ssh`, `scp`, `rsync` -- and the set may grow, so read the refusal rather than assuming a fixed list: each one names the tool to use in its place. Read-only Git inspection (status, diff, log) runs normally. Output is capped: a long stdout or stderr keeps its beginning and its END, with a marker naming how much was dropped from the middle, and `output_truncated` set. So a build log keeps its failure -- but if you see that marker, narrow the command (a specific test, `grep`, `tail`) rather than re-running the same one and expecting more.",
    schema: SHELL_EXECUTE_SCHEMA,
    handler: executeShell,
  }),
]);

async function main(): Promise<void> {
  // The one server here that serves without hardening itself first, and it is a
  // statement about the class this process runs in rather than about this file: it
  // holds no credential (`env: {}` under `tools.servers`), it runs as the untrusted
  // user, and the PATH narrowing would remove the tool lookups that are the whole of
  // what an arbitrary-command server does. `SHIPPED_UNTRUSTED` in
  // `domain/machinery/untrusted-servers.ts` is the one place that decides which side
  // of the uid split a shipped server is on; this is the one place that decision
  // reaches the serve boundary.
  await serveMcpServer({
    name: "atomaton-shell-mcp",
    version: "1.0.0",
    tools,
    dispatch,
    log,
    hardening: "exempt",
  });
}
if (import.meta.main) void main();
