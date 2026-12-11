/**
 * Every path the runner reads or writes.
 *
 * Two origins, kept apart. The deployed tree's own paths come from
 * `domain/machinery/machinery-layout.ts`, the one place that spells them. The rest
 * -- the machinery copy, the run directory, the tool cache, the credentials file --
 * are places this job invents for itself, and nobody else reads.
 */

import {
  AGENT_DEFINITIONS_DIR,
  MACHINERY_ROOT_VAR,
  PROMPT_TEMPLATE as PROMPT_TEMPLATE_FILE,
  SKILLS_DIR as SKILLS_DIRECTORY,
  TOOLS_DIR,
  TOOL_DEFAULTS_FILE,
  TOOL_HOOKS_DIR as TOOL_HOOKS_DIRECTORY,
} from "../../domain/machinery/machinery-layout.ts";
import { WORKSPACE_PATH } from "../../domain/work/workspace.ts";

/**
 * The machinery root, as shell — the job exports it so every step agrees.
 *
 * Where the machinery is checked out and moved to is
 * `workflows/actions/machinery-checkout.ts`; this is the variable's name resolving,
 * for the runner's own steps, which name paths under it directly rather than through
 * a script call.
 */
export const MACHINERY = `\${${MACHINERY_ROOT_VAR}}`;

// Six literals used to sit here, and five other files spelled the same strings
// for themselves. See `domain/machinery/machinery-layout.ts` for why they are constants at
// all, and why they are now in one place.
export const AGENT_DEF_DIR = AGENT_DEFINITIONS_DIR;
const PROMPT_TEMPLATE = PROMPT_TEMPLATE_FILE;
const SKILLS_DIR = SKILLS_DIRECTORY;
export const TOOLS_DIR_PATH = TOOLS_DIR;
export const TOOL_DEFAULTS_PATH = TOOL_DEFAULTS_FILE;

/**
 * Where that user's caches go.
 *
 * `$HOME` is the runner's, readable and NOT writable, the same for every tool -- so
 * a write there fails rather than appearing to work and vanishing, which is the
 * failure the container produced. Package managers need somewhere real, and this
 * is it: outside the work tree, so nothing commits it.
 */
const TOOL_CACHE_NAME = "atomaton-tool-cache";
export const TOOL_CACHE = `\${RUNNER_TEMP}/${TOOL_CACHE_NAME}`;
/**
 * The same directory, spelled for an action input.
 *
 * `actions/cache` evaluates its `path` itself and never sees a shell, so
 * `${RUNNER_TEMP}` would be a literal directory of that name. Both spellings come
 * from one word, which is the only way they cannot drift apart.
 */
export const TOOL_CACHE_INPUT = `\${{ runner.temp }}/${TOOL_CACHE_NAME}`;

/**
 * Where this run's own files go: the session, the fetched events, the ops log, and
 * the agent's stdout and stderr.
 *
 * Outside the work tree, and that is the whole point. All five used to be written
 * to the repository root, which had two costs:
 *
 *   - the engineer's `git add -A` committed them, so an adopter had to add five
 *     lines to `.gitignore` before anything worked. Skip it and `create_pr` --
 *     which requires a clean worktree -- refused every time, with nothing naming
 *     the cause.
 *   - "everything in the work tree is a deliverable" was not true, so it could not
 *     be told to an agent as one sentence.
 *
 * `RUNNER_TEMP` because a job does not keep it, which is right: none of these
 * outlives the run. The session is persisted to the `atomaton-data` branch instead,
 * and that is a deliberate save rather than a side effect of where a file happened
 * to sit.
 *
 * Created early (before anything writes into it) and handed to the tool users later
 * (once they exist). Both halves are load-bearing: three steps write here before
 * either user is created, and `atoma run` writes the session as the trusted one.
 */
export const RUN_DIR = "\${RUNNER_TEMP}/atomaton-run";

/**
 * The same directory, written so GitHub Actions expands it rather than a shell.
 *
 * `RUN_DIR` is shell syntax. That is right everywhere it is used inside a `run:` block
 * and wrong in an `env:` mapping -- Actions substitutes `${{ }}` there and leaves
 * `${RUNNER_TEMP}` as literal characters. `ATOMATON_OPS_LOG` was set that way, so every tool
 * that logged an operation tried to write into a directory literally named
 * `${RUNNER_TEMP}`, failed with ENOENT, and wrote nothing at all.
 *
 * Two signals are read back out of that log -- whether the chain is still dispatching,
 * and whether this run changed anything, which is what stops a chain that has stopped
 * getting anywhere. Both have been false on every run since the log moved here.
 *
 * The readers were never wrong: they sit in `run:` blocks, where the shell does expand
 * it, so they were looking in the right place at a file nothing had written.
 */
export const RUN_DIR_EXPR = "${{ runner.temp }}/atomaton-run";

/**
 * The file `atoma run --stop-file` watches, and `watch-for-stop.ts` creates.
 *
 * A file, because a stop has to cross a boundary nothing else can: the person who
 * decides is outside the job, and atoma is inside it and busy. The watcher is the
 * part that goes and looks; this is where it leaves the answer.
 *
 * Written by the runner's own user and read by the tool user, which needs only the
 * execute bit on the directory to stat it -- already granted, along with everything
 * else in the run directory.
 */
export const STOP_FILE = `${RUN_DIR}/stop-requested`;

/**
 * The agent's scratch workspace: restored before the run, saved after it.
 *
 * A literal path rather than `RUNNER_TEMP`, and `domain/work/workspace.ts` explains why
 * -- briefly, the agent is told this path in one sentence and a path it has to
 * expand is a path it can get wrong in a way that looks like an empty directory.
 *
 * Owned by the tool user with an ACL back to the runner, the same arrangement as
 * `RUN_DIR`, and writable by both tool users: the runner unpacks into it before the
 * agent starts and packs it up afterwards, while everything the agent does in it
 * happens as either of them.
 */
export const WORKSPACE_DIR = WORKSPACE_PATH;

// Hook scripts named by the `hooks` entries under `tools.servers`, which reach the
// generated tools file verbatim. Atoma resolves a relative hook path against the
// directory holding that file, so these two have to agree.
export const TOOL_HOOKS_DIR = TOOL_HOOKS_DIRECTORY;

/**
 * Outside the workspace, so the checkout cannot have placed it and nothing commits
 * it — and inside a directory the TOOL USER owns, so atoma can delete it.
 *
 * That second half is load-bearing and was nearly missed. atoma reads this file
 * and unlinks it before starting any server, which is what keeps the file and the
 * servers from ever coexisting. Unlinking needs write permission on the containing
 * DIRECTORY, not on the file — so a file owned by the tool user inside a directory
 * owned by the runner cannot be deleted by it, and the core's delete is
 * best-effort: it logs "it stays readable to anything running as this user for the
 * rest of the run" and carries on. Every credential the run supplies would sit
 * there, readable by the shell server, for the whole run.
 */
export const CREDENTIALS_DIR = "$RUNNER_TEMP/atomaton-credentials";
export const CREDENTIALS_FILE = `${CREDENTIALS_DIR}/credentials.json`;
