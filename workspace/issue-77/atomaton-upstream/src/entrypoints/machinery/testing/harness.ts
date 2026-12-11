/**
 * harness.ts — shared test helpers for spawning src/entrypoints/machinery/*.ts with a fake
 * `gh` CLI (testing/bin/gh) and/or an isolated config.yaml, so a script that
 * shells out to `gh` or reads `.github/atomaton/config.yaml` can be tested without
 * touching the real GitHub API or this repository's own shared config.
 *
 * Everything here is used from more than one test file. When the scripts' tests
 * lived in a single file these helpers sat at the top of it; splitting that file
 * per script is what moved them here, and what they need to stay is: no test
 * file should define its own way of running a script.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { CONFIG_FILE } from "../../../domain/machinery/machinery-layout.ts";

import { fakeGhEnv } from "./fake-gh-env.ts";

export interface FakeGhRule {
  /** Every one of these substrings must appear in at least one argv element for this rule to match. */
  match: string[];
  /**
   * None of these substrings may appear anywhere in the argv.
   *
   * `match` is a substring test, so a rule naming a path also matches every call whose
   * path extends it: `repos/o/r/issues/42` is a prefix of `repos/o/r/issues/42/labels/...`
   * (#1154), and a fixture for the state read would answer the label writes too — as a
   * JSON body with exit 0, sometimes taking the `attempt` an `attempt` rule was counting.
   * This is how a state-read fixture says what it means.
   */
  notMatch?: string[];
  stdout?: string;
  /**
   * What the fake writes to stderr before exiting — the far end's complaint.
   *
   * `code` alone says a call failed, which is all a test of the failure path needs.
   * A caller that reads the failure to decide what it means (`gh api`'s `HTTP 404` is
   * the state reached, not a failure, in `lib/turn-labels.ts`) needs the words too.
   */
  stderr?: string;
  code?: number;
  /**
   * Match only the Nth invocation of this rule, counting from 1.
   *
   * Implemented by `testing/bin/gh` from `FAKE_GH_LOG` -- each invocation is its
   * own process and the log is the only state they share, so that header comment
   * carries the full semantics. A rule without it matches every time; a test that
   * needs the first read and the first poll of one endpoint to answer differently
   * writes one rule per attempt.
   */
  attempt?: number;
  /**
   * Answer with the body of the most recent write that carried one.
   *
   * For a script that reads its own write back: `commentOnVerified` posts a comment and
   * then fetches it to check the body arrived as written, and the body is composed per
   * run, so no fixture can name it in advance. The fake reads it out of the shared call
   * log. See `testing/bin/gh`.
   */
  echoLastBody?: boolean;

  /**
   * Files this rule puts on disk, for a subcommand that downloads rather than answers.
   *
   * `gh release download` writes an asset and prints nothing useful, so a fixture for
   * a caller that reads inside that asset cannot be built out of `stdout` alone. Each
   * entry is copied to `name` in the directory `-D` names (or the working directory).
   */
  writes?: { name: string; from: string }[];
  /**
   * Answer `stdout` untouched, even when it is a state read that the label edits made
   * earlier in the run would otherwise be applied to.
   *
   * A `repos/<owner>/<repo>/issues/<n>` body carrying a `labels` array is adjusted by
   * the label writes logged before it — `testing/label-writes.ts` reads both shapes, so
   * an `issue edit --add-label` and a REST labels call both count — so a test
   * of a writer that reads its own write back sees the write. `static` is for the
   * tests that need the other thing: a read that has not caught up with the write, or
   * one that disagrees with it.
   */
  static?: boolean;
}

export interface RunWithFakeGhResult {
  status: number | null;
  stdout: string;
  stderr: string;
  /** Every `gh` invocation made during the run, in order, as argv arrays. */
  ghCalls: string[][];
}

/**
 * Whether the thread was read before `write` was made — the one order a handover's
 * judgment depends on (#1066).
 *
 * The read the canonical read makes is `readRunWatchThread`'s: the paginated comments
 * call, and the only `--paginate` in a machinery script. `write` picks the write the
 * test is about (a comment post, a label edit). Both are compared at their LAST
 * occurrence: a path that polled earlier (the dispatch's record poll) or wrote a receipt
 * earlier (the stop's) cannot pass on a call that came before the judgment's own read or
 * after the handover's own write.
 */
export function threadReadPrecedes(
  ghCalls: readonly (readonly string[])[],
  write: (call: readonly string[]) => boolean,
): boolean {
  const lastRead = ghCalls.reduce(
    (last, call, index) => (call.includes("--paginate") && call.join(" ").includes("/comments") ? index : last),
    -1,
  );
  const lastWrite = ghCalls.reduce((last, call, index) => (write(call) ? index : last), -1);
  return lastRead >= 0 && lastWrite >= 0 && lastRead < lastWrite;
}

/**
 * The ambient environment, minus the variables that only exist inside an Atomaton run.
 *
 * A test spawns a child with `...process.env` so it inherits PATH, HOME and the rest
 * of what a program needs. That is right until an agent runs the suite: the runner
 * sets `TYPE`, `NUMBER`, `NOTIFY` and `ATOMATON_MACHINERY_ROOT` in the environment
 * the agent works in, and they flow straight into every child a test starts. Seventeen
 * tests failed that way in one run -- `run_checks` reading a machinery root that was
 * not the fixture, a github tool defaulting a number the test meant to leave out --
 * while the same commit passed all 864 in CI, where none of those variables exist.
 *
 * That gap is the real damage. An agent told to work test-first sees a suite that is
 * red for reasons its change did not cause, and it cannot tell which failures are
 * its own. The run that found this spent its remaining iterations hunting one of the
 * phantom failures and never finished the task.
 *
 * `AGENT` and `GITHUB_RUN_ID` are the same gap seen from the other side: they are the
 * identity of the run that is executing the suite. The runner exports `AGENT` and
 * Actions supplies `GITHUB_RUN_ID`, so a test that spawns a server without declaring
 * them posts comment bodies carrying `atomaton:agent=<whoever ran the suite>` and
 * `run=<that run's id>` -- a body assertion that passes in one agent's run and fails
 * in another, which is a suite whose result depends on who ran it. CI has a
 * `GITHUB_RUN_ID` of its own, but a different one every run, so "what CI has always
 * tested" is not the fixed value a fixture needs: both are removed and a test that
 * wants either declares it. #355 measured the leak.
 *
 * `GITHUB_ACTOR` is the same hazard with a different consequence: the stop and close
 * receipts compare it with the node's requester to decide whether their prose is the
 * same news twice (`domain/work/stop-receipt.ts`), so a suite inherited from CI's actor
 * would give one answer there and another on a developer's machine.
 *
 * Only those variables are removed, and deliberately not `GITHUB_REPOSITORY` or the
 * tokens: those are the same value in CI and in a run, so they are not the
 * discrepancy, and taking them away would change what CI has been testing all along.
 * A test that wants any of these declares it, and an explicit value still wins --
 * callers spread their own `env` after this.
 *
 * Every call site is the thing that decays -- eleven files that spawn a script were
 * still spreading `process.env` when this was written -- so
 * `tests/contract/test-hermetic-env.test.ts` holds both halves: that a `.test.ts`
 * spawning `bun` calls this, and that the suite which was red is green with a decoy
 * machinery root forced on it.
 */
export function hermeticEnv(): NodeJS.ProcessEnv {
  const out: NodeJS.ProcessEnv = {};
  for (const [key, value] of Object.entries(process.env)) {
    // The run's own machinery root and counters; the test's fake `gh`; and the run's
    // identity, which decides what its comments say as well as who they name.
    const inherited = key.startsWith("ATOMA_") || key.startsWith("ATOMATON_") || key.startsWith("FAKE_GH_");
    const identity =
      key === "NUMBER" ||
      key === "TYPE" ||
      key === "NOTIFY" ||
      key === "AGENT" ||
      key === "GITHUB_RUN_ID" ||
      key === "GITHUB_ACTOR";
    if (inherited || identity) continue;
    // `git` finds its repository through these, and they OVERRIDE `cwd`: a child started
    // with `cwd: tempDir` and `GIT_DIR` set runs every `git` command against `GIT_DIR`,
    // not the temp dir. A test that reconstructs another branch's tree and runs the
    // suite there (`GIT_DIR=<repo>/.git GIT_WORK_TREE=/tmp/merged-tree bun run test`)
    // therefore wrote to the checkout: a seed commit on the local branch, `core.worktree`
    // in `.git/config`, and an index that no longer described the tree. #27 measured it.
    //
    // Removed for the same reason `ATOMATON_MACHINERY_ROOT` is: a test spawning a child
    // must not have the child's writes land somewhere the caller did not name.
    if (key === "GIT_DIR" || key === "GIT_WORK_TREE" || key === "GIT_INDEX_FILE" || key === "GIT_COMMON_DIR") continue;
    out[key] = value;
  }
  return out;
}

/**
 * Runs `bun run <scriptAbsPath> ...args` with a fake `gh` on PATH configured
 * by `rules`. Returns the process result plus every `gh` invocation actually
 * made, so tests can assert on exact commands issued, not just the script's
 * own stdout.
 */
export function runWithFakeGh(
  scriptAbsPath: string,
  args: string[] = [],
  opts: { rules?: FakeGhRule[]; env?: Record<string, string>; cwd?: string } = {},
): RunWithFakeGhResult {
  const dir = mkdtempSync(join(tmpdir(), "atomaton-fakegh-"));
  const logPath = join(dir, "gh-calls.jsonl");
  writeFileSync(logPath, "");
  try {
    const r = spawnSync("bun", ["run", scriptAbsPath, ...args], {
      encoding: "utf8",
      cwd: opts.cwd,
      env: {
        ...hermeticEnv(),
        ...opts.env,
        ...fakeGhEnv(dir, withReadBack(opts.rules), logPath),
      },
    });
    const ghCalls = readFileSync(logPath, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line) as string[]);
    return { status: r.status, stdout: r.stdout, stderr: r.stderr, ghCalls };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Creates a fresh temp directory containing `.github/atomaton/config.yaml`
 * with the given content, for scripts that read config via `adapters/runner/config.ts`
 * (which always resolves that path relative to `cwd`). Caller is
 * responsible for `rmSync(dir, { recursive: true, force: true })`.
 *
 * Callers still pass a plain object; serialising it is this helper's job, so the
 * file's format is decided in one place. It is written as YAML because that is
 * what `loadConfig()` parses -- a test that wrote JSON here would be testing a
 * file the machinery no longer reads. The path comes from `CONFIG_FILE` rather
 * than a literal, so a config that moves again moves the fixtures with it.
 */
export function makeConfigDir(config: Record<string, unknown>): string {
  const dir = mkdtempSync(join(tmpdir(), "atomaton-config-"));
  mkdirSync(join(dir, dirname(CONFIG_FILE)), { recursive: true });
  writeFileSync(join(dir, CONFIG_FILE), Bun.YAML.stringify(config));
  return dir;
}

/**
 * A module path as an `import` in generated source can carry it.
 *
 * A test that writes a temporary `.ts` file importing something from this repository
 * has to put an absolute path inside a string literal, and on Windows that path is
 * full of backslashes — which the TypeScript it is written into reads as escapes.
 * `C:\repos\Atoma\atomaton\src\lib\sibling-check.ts` arrives at the loader as
 * `C:\reposAtomaatomatonsrclibsibling-check.ts`, and the shim fails to resolve a
 * package nobody named.
 *
 * A `file://` URL rather than escaped backslashes: it is what a loader takes on every
 * platform, and it cannot be half-applied the way manual escaping can.
 */
export function importable(absolutePath: string): string {
  return pathToFileURL(absolutePath).href;
}

/**
 * Remove a temporary directory a test made, without failing the test over it.
 *
 * `rmSync(..., { force: true })` is not enough on Windows, where a directory a git
 * process touched stays locked for a moment after that process exits: the removal
 * throws `EBUSY`, from a `finally` block, after every assertion in the test has
 * already passed. `maxRetries` is exactly what Node added for that.
 *
 * And it still swallows what survives the retries. This is a temp directory the
 * operating system will clean up anyway; a test that cannot delete one has not found
 * anything about the code it was testing, and saying it failed would be false.
 */
export function removeTemp(dir: string): void {
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  } catch {
    // The OS owns it now.
  }
}

/**
 * The caller's rules, plus the one every run needs: a comment read back by id answers
 * with the body that was just posted.
 *
 * Appended, so a fixture that wants the read to fail — or to come back holding
 * something else — writes its own rule and wins, because the first match is the answer.
 * Without it, every fixture written before verified writers existed would answer the
 * read-back with "no matching rule", and the tests would be describing a GitHub that
 * loses what it accepted.
 */
function withReadBack(rules: FakeGhRule[] | undefined): FakeGhRule[] {
  return [...(rules ?? []), READ_BACK_RULE];
}

/**
 * The read-back rule itself, named once for the two places that need it.
 *
 * `COMMENT_READBACK_RULES` below hands it to a fixture that opts in; `withReadBack` adds it
 * to every run, so a fixture written before verified writers existed does not have to. It
 * lives here, not there, because the default is what has to be impossible to forget.
 */
const READ_BACK_RULE: FakeGhRule = { match: ["api", "issues/comments/", ".body"], echoLastBody: true };

/**
 * The body a comment POST carried, from the argv the fake logged.
 *
 * Two spellings reach the API — `gh issue comment --body TEXT` and
 * `gh api ... -f body=TEXT` — and a test that asserted on a posted comment used to
 * pick the one its script happened to use. This reads either, so an assertion is about
 * the body and not about the argv beside it.
 */
export function postedBody(call: string[] | undefined): string {
  const argv = call ?? [];
  for (let at = 0; at < argv.length; at += 1) {
    const element = argv[at] ?? "";
    if (element.startsWith("body=")) return element.slice("body=".length);
    if (element === "--body" || element === "-b") return argv[at + 1] ?? "";
  }
  return "";
}

/** Where the scripts under test live, relative to the repository root. */
export const SCRIPTS_DIR = "src/entrypoints/machinery";

/**
 * The absolute path of a script under test.
 *
 * `runWithFakeGh` wants an absolute path, and every caller was building the
 * same one by hand. Naming it once means a test says which script it is about
 * and nothing else.
 */
export function scriptPath(name: string): string {
  return join(process.cwd(), SCRIPTS_DIR, name);
}

/**
 * Run a script the way the workflows run it: from the deployed tree.
 *
 * Scripts that read config through a cwd-relative path expect cwd to be the
 * repository root of a deployed adoption, which for this repository before
 * anything is copied anywhere is `dist/`. The script path stays absolute so the
 * relative `bun run <script>` argument still resolves from there.
 */
export function runScript(name: string, env: Record<string, string> = {}) {
  return spawnSync("bun", ["run", join(process.cwd(), SCRIPTS_DIR, name)], {
    encoding: "utf8",
    cwd: join(process.cwd(), "dist"),
    env: { ...hermeticEnv(), ...env },
  });
}

/**
 * Every comment write in a run, with the node it landed on.
 *
 * Two spellings, because the machinery uses two: `gh issue comment <n> --repo r --body B`,
 * and `gh api repos/r/issues/<n>/comments --method POST -f body=B` where the id the post
 * answers with is the point. A test that counted only the first would read a read-back post
 * as nothing having been written.
 */
export function commentWrites(ghCalls: readonly (readonly string[])[]): { number: string; body: string }[] {
  const writes: { number: string; body: string }[] = [];
  for (const call of ghCalls) {
    if (call[0] === "issue" && call[1] === "comment") {
      const at = call.indexOf("--body");
      writes.push({ number: call[2] ?? "", body: at === -1 ? "" : (call[at + 1] ?? "") });
      continue;
    }
    if (call[0] !== "api" || !call.includes("POST")) continue;
    const url = call.find((arg) => /\/issues\/[^/]+\/comments$/.test(arg));
    const field = call.find((arg) => arg.startsWith("body="));
    if (url === undefined || field === undefined) continue;
    writes.push({ number: /\/issues\/([^/]+)\/comments$/.exec(url)?.[1] ?? "", body: field.slice("body=".length) });
  }
  return writes;
}

/**
 * The rules every test of a comment-posting script needs now that a post can be read back.
 *
 * `commentOnVerified` posts through `gh api --method POST` and then fetches the comment by
 * id, so a fixture has to answer both. Prepended to a test's own rules -- the thread read
 * for a node also matches the POST's URL, so these have to come first -- and overridable by
 * a test that wants the post to fail: pass its own rule before them.
 */
export const COMMENT_READBACK_RULES: FakeGhRule[] = [
  { match: ["--method", "POST", "comments"], stdout: "900001" },
  READ_BACK_RULE,
];

/** Parse a `$GITHUB_OUTPUT` file's `key=value` lines into an object. */
export function parseGithubOutput(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split("\n")) {
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    out[line.slice(0, eq)] = line.slice(eq + 1);
  }
  return out;
}
