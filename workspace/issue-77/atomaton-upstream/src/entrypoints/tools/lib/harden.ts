/**
 * harden.ts — what a tool server that holds a credential does to itself at startup.
 *
 * Two things, and both exist because tool servers run as OS users with no sudo.
 * The runner puts the credential holders on one user and the shell and
 * third-party servers on another, so a shell command cannot read a holder's
 * environment block by ordinary means. The holders are still peers of EACH OTHER,
 * though, and a world-writable directory on PATH is writable by either user --
 * so these two are still the difference between a credential that is declared
 * and one that is delivered.
 *
 * ## 1. Become unreadable
 *
 * `/proc/<pid>/environ` is readable between processes of one user. Measured on
 * `ubuntu-latest`: a peer process reads the value out of a holder's environment
 * block, plainly. `prctl(PR_SET_DUMPABLE, 0)` makes the kernel own that entry
 * root and refuse the read — measured, with the credential still in the
 * environment block and still readable BY THIS PROCESS. It locks the door from
 * outside, not the value.
 *
 * The peers that matter now are the other credential holders: `github` holds
 * `GH_TOKEN`, `delegate` holds the provider keys, and they are one uid. The shell
 * is a different uid and cannot read either. Cross-uid reads are the property the
 * extra user was added for, and this remains the property that keeps the trusted
 * class from being an open book to itself.
 *
 * atoma does this for itself, which is why the provider API key was never at
 * risk. It does not carry to a child: the flag is reset on `execve`, also
 * measured, so it cannot be set for a server by whatever launches it. The server
 * has to call it, here.
 *
 * The one cost: no debugger, `strace` or `perf` attaches to this process as the
 * same user any more. That needs `sudo`, and the users these run as do not have
 * it — so debugging a server means running it by hand.
 *
 * ## 2. Narrow PATH
 *
 * See `domain/machinery/tool-hardening.ts`. Briefly: three directories on the runner's PATH
 * are world-writable, so a peer can put a file called `gh` in one and the server
 * that looks `gh` up hands it the token. Nothing is read; the credential is
 * delivered. A world-writable directory is writable by the untrusted user too, so
 * the second uid does not close this and the narrowing still does.
 *
 * ## Both are required, and something checks
 *
 * These were a line each entry file was trusted to write, which made "does this
 * server protect itself while holding a credential" a property of every entry file
 * rather than of the way a server is started. The call now leaves a record in
 * `adapters/mcp/hardening.ts`, and `serveMcpServer` refuses every `tools/call` from a
 * process with no record — so a forgotten line is a refusal naming this file rather
 * than a silent fail-open. The entries still call it where they always did: `github`
 * resolves its repository against the narrowed PATH, so the narrowing has to happen
 * before that, not after the transport opens.
 *
 * ## What a failure does, and the two fall opposite ways
 *
 * - **Could not become unreadable** (no FFI, or `prctl` refused): reported, and the
 *   server serves. What stays open is this process's environment block to the other
 *   servers on its own uid; the cross-uid read — the shell, every third-party server
 *   — is closed by the uid split whether or not this ran. A non-Linux development box
 *   or an FFI quirk on a runner would otherwise take every tool of every agent down
 *   for the length of a run, which is the larger cost by far.
 * - **Nothing safe left to narrow PATH to** (every entry world-writable, every entry
 *   unreadable, or both): refused. This is the branch where a directory a peer may
 *   write to is still on PATH while the process holds a credential, and where `gh` or
 *   `git` would be resolved out of it — the delivery path the narrowing exists to
 *   close. Where the entries were merely unreadable there is nothing to resolve either,
 *   so the refusal is also the honest answer to a server with no usable PATH. The fall
 *   is a refusal an agent can read, the same bargain as `docs/tools/boundaries.md`'s
 *   "an error an agent can read beats a success it cannot trust".
 *
 * ## What this does not close
 *
 * A child process. `gh` is a statically linked Go binary, so `LD_PRELOAD` cannot
 * make it non-dumpable, and the flag does not survive its `execve` either — so
 * while `gh` runs, GH_TOKEN is in a readable environment block. That exposure is
 * accepted rather than fixed: GH_TOKEN expires with the job, the agent can
 * already use it through the github tools, and `actions/checkout` leaves the same
 * value in `.git/config` inside the work tree.
 *
 * A third-party server. It will not call this, and nothing can call it on its
 * behalf. It runs as the untrusted user, so the costs are bounded to that class:
 * the other third-party servers and the shell can reach its environment, and the
 * shipped credential holders cannot. See docs/tools/boundaries.md, "What a tool
 * can and cannot be protected from".
 */
import { statSync } from "node:fs";
import { classifyPathEntries, pathWithoutWorldWritable } from "../../../domain/machinery/tool-hardening.ts";
import { noteHardened, refuseHardening } from "../../../adapters/mcp/hardening.ts";
import { report } from "../../../adapters/mcp/mcp-report.ts";

const PR_SET_DUMPABLE = 4;
const PR_GET_DUMPABLE = 3;

/**
 * What a PATH entry is, as far as this process can tell.
 *
 * Three answers rather than two, because the first real run of this reported four
 * directories as "writable" that it had only failed to stat -- `node_modules/.bin`
 * paths that do not exist, and `/home/runner/.local/bin`, whose parent this user
 * cannot traverse. Dropping those is harmless: a directory this process cannot
 * inspect is one it cannot execute from either. Calling them writable is not.
 *
 * The distinction is worth the third case because this produces a security-shaped
 * log line, and a reader will take it at face value.
 */
function inspect(directory: string): "writable" | "safe" | "unreadable" {
  try {
    return (statSync(directory).mode & 0o002) !== 0 ? "writable" : "safe";
  } catch {
    return "unreadable";
  }
}

/**
 * Make this process unreadable to its peers and remove writable directories from
 * its PATH.
 *
 * The first failure is reported and tolerated; the second refuses to serve. Both
 * leave a record in `adapters/mcp/hardening.ts` for `serveMcpServer` to read, so a
 * process that has run this is distinguishable from one that forgot — the header
 * argues why the two fall opposite ways.
 */
export function hardenCredentialHolder(log: (message: string) => void): void {
  // Recorded first, because it is true from here on whatever the branches below make
  // of it: this process ran the startup hardening, and the serve boundary can stop
  // refusing its calls. The PATH branch overwrites this with a refusal.
  noteHardened();

  // The three failures below are reported rather than logged, and they are the
  // clearest case of what `adapters/mcp/mcp-report.ts` is for: each one means the
  // environment did not give this process a property it was supposed to have, and
  // nothing else will ever say so. They also all happen before the server has
  // connected, which is why reports are held until it has.
  try {
    // Imported here rather than at the top: `bun:ffi` is a Bun builtin, and a
    // server bundled for another runtime should fail on this line with a message
    // about FFI rather than on its first import.
    const { dlopen, FFIType } = require("bun:ffi") as typeof import("bun:ffi");
    const { symbols } = dlopen("libc.so.6", {
      prctl: {
        args: [FFIType.i32, FFIType.u64, FFIType.u64, FFIType.u64, FFIType.u64],
        returns: FFIType.i32,
      },
    });
    symbols.prctl(PR_SET_DUMPABLE, 0n, 0n, 0n, 0n);
    const dumpable = symbols.prctl(PR_GET_DUMPABLE, 0n, 0n, 0n, 0n);
    if (dumpable === 0) log("this process is now unreadable to its peers");
    else report("warning", `this process could not become unreadable: PR_GET_DUMPABLE reports ${dumpable}`);
  } catch (error) {
    report("warning", `this process could not become unreadable: ${(error as Error).message}`);
  }

  const before = process.env.PATH ?? "";
  const { writable, unreadable } = classifyPathEntries(before, inspect);
  if (writable.length === 0 && unreadable.length === 0) return;

  const after = pathWithoutWorldWritable(before, (entry) => inspect(entry) !== "safe");
  // The predicate there is "not safe", not "writable": one directory this process
  // cannot stat is right to drop, and every directory failing to stat is not a
  // narrowing but a broken measurement — an empty PATH makes every `gh` and `git` call
  // fail with ENOENT. Leaving PATH alone and serving on that was the one branch that
  // kept a writable directory on the PATH of a process holding a credential, so it
  // fails closed now — and the reason names which list emptied, because "writable" for
  // something that was only unreadable is a security finding about a directory that
  // was never writable, in the text every refused call returns.
  if (after === "") {
    const reason =
      `nothing on PATH was safe to keep (${writable.length} world-writable, ${unreadable.length} ` +
      "that could not be inspected), so there was no narrowing left that gives this process a " +
      "directory to resolve `gh` or `git` from.";
    log(reason);
    report("warning", reason);
    refuseHardening(reason);
    return;
  }

  process.env.PATH = after;
  // Reported separately. The first list is the one that matters -- a peer could
  // have put a binary there and this process would have run it. The second is
  // housekeeping, and saying so keeps the first line meaningful.
  if (writable.length > 0) log(`removed WRITABLE directories from PATH: ${writable.join(", ")}`);
  if (unreadable.length > 0) log(`also removed ${unreadable.length} PATH entries this process cannot inspect`);
}
