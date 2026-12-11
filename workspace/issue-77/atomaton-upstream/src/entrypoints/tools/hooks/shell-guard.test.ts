import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MAX_SEARCHES_WITHOUT_OPENING } from "../../../domain/work/search-streak.ts";
import { hermeticEnv } from "../../machinery/testing/harness.ts";

const SCRIPT = "src/entrypoints/tools/hooks/shell-guard.ts";

/**
 * The same rules, in the wording of a delegated sub-run.
 *
 * Driven through the wrapper rather than through `main("delegate")` in process, because
 * the wrapper is the thing a sub-run's tools file names and the only place the scope is
 * chosen. A test that called `main` itself would pass while the guard a sub-run actually
 * gets still ran the agent's wording.
 */
const DELEGATE_SCRIPT = "src/entrypoints/tools/hooks/delegate-shell-guard.ts";

/**
 * Run a guard the way the `before_tool` hook does: JSON on stdin.
 *
 * The ambient environment is not passed through. Inside an Atomaton run it carries
 * `ATOMATON_OPS_LOG`, which points at the RUN's own directory -- so a guard spawned
 * with it reads and writes the run's live search streak instead of a fresh one. That
 * makes which of these tests pass depend on how much searching the agent had already
 * done (measured: with the run's streak at 18, "a path that merely contains a routed
 * name is not the program" fails), and it advances the agent's own streak from inside
 * the suite. See `hermeticEnv`; CI is unaffected because the variable is unset there.
 */
function run(script: string, args: Record<string, unknown>, env?: Record<string, string>): string {
  return spawnSync("bun", ["run", script], {
    input: JSON.stringify({ arguments: args }),
    encoding: "utf8",
    env: { ...hermeticEnv(), ...env },
  }).stdout;
}

function guard(args: Record<string, unknown>, env?: Record<string, string>): string {
  return run(SCRIPT, args, env);
}

/** The guard a sub-run's `shell` server gets. */
function delegateGuard(args: Record<string, unknown>, env?: Record<string, string>): string {
  return run(DELEGATE_SCRIPT, args, env);
}

/**
 * A run of its own, for the rule that keeps a count.
 *
 * The hook is a fresh process per call, so the streak lives in a file beside the run's
 * ops log. Each of these gets its own directory, or one test's streak would decide
 * another's verdict.
 */
function ownRun(): (command: string) => string {
  const dir = mkdtempSync(join(tmpdir(), "streak-"));
  return (command: string) => guard({ command }, { ATOMATON_OPS_LOG: join(dir, "atomaton_ops.log") });
}

describe("shell-guard.ts", () => {
  /**
   * The measured failure this exists for: three sessions searched 124-188 times while
   * opening almost nothing, one of them 85 times in a row. See
   * `domain/work/search-streak.ts` for the table and for why repetition was not the
   * signal.
   */
  /**
 * Every test here drives the guard a dozen or more times, and each of those is a
 * process. Bun's default 5s does not cover that on Windows, so they all carry a
 * timeout -- the cost of the fake finally being reachable, which is a trade worth
 * making: the alternative was a suite that never ran this code at all.
 */
  describe("searching without opening anything", () => {
    test("an ordinary amount of searching is allowed", () => {
      const run = ownRun();
      // The measured p99 is 8, so this is already an unusual run and still fine.
      for (let n = 0; n < 8; n += 1) {
        expect(run(`grep -rn pattern${n} src/`), `search ${n}`).toContain('"allow":true');
      }
    }, 60_000);

    test("at the limit the search is refused, and the run is not", () => {
      const run = ownRun();
      for (let n = 0; n < MAX_SEARCHES_WITHOUT_OPENING - 1; n += 1) {
        expect(run(`grep -rn pattern${n} src/`), `search ${n}`).toContain('"allow":true');
      }
      const refused = run("grep -rn onemore src/");
      expect(refused).toContain('"allow":false');
      expect(refused).toContain("where something is, not what it is");
    }, 60_000);

    /**
     * Opening something is the act being asked for, so it has to be the act that
     * clears the count -- otherwise the refusal is a dead end.
     */
    test("opening a file clears the count", () => {
      const run = ownRun();
      for (let n = 0; n < MAX_SEARCHES_WITHOUT_OPENING - 1; n += 1) run(`grep -rn p${n} src/`);
      expect(run("cat src/foo.ts")).toContain('"allow":true');
      expect(run("grep -rn afterwards src/"), "the count started again").toContain('"allow":true');
    }, 60_000);

    /**
     * The count is per run. A file left behind by an earlier run must not refuse the
     * first search of the next one -- and each run's directory is its own, so this is
     * really a test that the path is derived from the run's own ops log.
     */
    test("another run's searching does not count against this one", () => {
      const first = ownRun();
      for (let n = 0; n < MAX_SEARCHES_WITHOUT_OPENING; n += 1) first(`grep -rn p${n} src/`);
      const second = ownRun();
      expect(second("grep -rn anything src/")).toContain('"allow":true');
    }, 60_000);

    /**
     * With nowhere to keep a count, the rule does nothing. The hook is fail-closed by
     * contract -- unparseable output is a refusal -- so a guard that cannot find its
     * state must not start guessing.
     */
    test("no run directory means no rule", () => {
      for (let n = 0; n < MAX_SEARCHES_WITHOUT_OPENING + 5; n += 1) {
        const out = guard({ command: `grep -rn p${n} src/` }, { ATOMATON_OPS_LOG: "" });
        expect(out, `search ${n}`).toContain('"allow":true');
      }
    }, 60_000);

    test("work that is not searching neither climbs nor clears the count", () => {
      const run = ownRun();
      for (let n = 0; n < MAX_SEARCHES_WITHOUT_OPENING - 1; n += 1) run(`grep -rn p${n} src/`);
      expect(run("bun test"), "running the tests is allowed").toContain('"allow":true');
      expect(run("grep -rn onemore src/"), "and did not clear the count").toContain('"allow":false');
    }, 60_000);

    /**
     * The same question asked ABOVE the limit, which is where it was answered wrongly.
     *
     * The refusal was returned for whatever the command happened to be, so once the
     * streak was at the limit the agent could not run its tests, could not check
     * `git status`, could not do anything that was neither a search nor an open. And
     * a command that is neither does not move the streak, so the refusal came back
     * word for word -- three of which is what the core stops a run for. The
     * measured run is #706's: four consecutive refusals all reading "18 searches",
     * where searches would have counted 18, 19, 20, 21.
     */
    test("past the limit, work that is not searching is still allowed", () => {
      const run = ownRun();
      for (let n = 0; n < MAX_SEARCHES_WITHOUT_OPENING; n += 1) run(`grep -rn p${n} src/`);
      expect(run("grep -rn refused src/"), "the search itself is refused").toContain('"allow":false');

      for (const command of ["bun test", "git status", "ls src/"]) {
        expect(run(command), `${command} is not a search and must not be refused`).toContain(
          '"allow":true',
        );
      }
      // Still counted, so the refusal is waiting for an open rather than forgotten.
      expect(run("grep -rn still src/"), "the count survived that work").toContain('"allow":false');
      expect(run("sed -n '1,20p' src/foo.ts"), "and opening clears it").toContain('"allow":true');
      expect(run("grep -rn afterwards src/"), "so searching resumes").toContain('"allow":true');
    }, 60_000);
  });

  // The guard is a routing mechanism, not a boundary — see the file header. So
  // these tests check that the agent is pointed at the right tool, not that a
  // determined caller cannot get past. Tests asserting evasion resistance were
  // removed with the machinery that provided it.
  describe("routing to the MCP tool that does the job", () => {
    test("names the replacement for each disabled CLI", () => {
      const cases: [string, string][] = [
        ["gh issue list", ""],
        ["curl example.com", "fetch"],
        ["wget https://example.com", "fetch"],
        ["ssh host", "repository"],
        ["scp a host:b", "repository"],
        ["rsync -a a b", "repository"],
      ];
      for (const [command, expected] of cases) {
        const out = guard({ command });
        expect(out, command).toContain('"allow":false');
        expect(out, command).toContain(expected);
      }
    });

    /**
     * The rules used to match `\bgh\b` anywhere in the command string, and this
     * repository keeps its shared `gh` wrapper in `../../../adapters/github/gh.ts`. Reading that file was
     * refused as though it were the GitHub CLI; an agent hit it three times running and
     * the repeated-call guard ended the run. Reading a file is not invoking a program.
     */
    test("a path that merely contains a routed name is not the program", () => {
      for (const command of [
        "grep -n dispatchWorkflow ../../../adapters/github/gh.ts",
        "cat src/entrypoints/machinery/testing/bin/gh",
        "ls src/entrypoints/machinery/testing/bin",
        "wc -l src/lib/curl-helper.ts",
        "git log --oneline | grep gh",
      ]) {
        expect(guard({ command }), command).toContain('"allow":true');
      }
    });

    /** Invoking it is still invoking it, including after a wrapper or a pipe. */
    test("the routed programs are still refused where they are run", () => {
      for (const command of [
        "gh pr merge 12",
        "/usr/bin/gh issue list",
        "sudo gh pr view 3",
        "GH_TOKEN=x gh pr list",
        "echo hi | gh pr comment 4 --body-file -",
        "curl https://example.com",
      ]) {
        expect(guard({ command }), command).toContain('"allow":false');
      }
    });
    /**
     * The one routed name with no replacement tool. The binary is here for atoma's
     * claude-code provider, so the refusal names the provider rather than sending the
     * agent through its tool set for something that is not there.
     */
    test("the claude CLI is refused, naming the provider it belongs to", () => {
      for (const command of [
        "claude --version",
        "/usr/local/bin/claude -p hi",
        "sudo claude -p hi",
        "echo hi | claude -p hi",
        "x=$(claude -p hi)",
      ]) {
        const out = guard({ command });
        expect(out, command).toContain('"allow":false');
        expect(out, command).toContain("claude-code provider");
      }
    });

    /** And the same reading as every other name: an argument or a path is not a call. */
    test("the claude CLI named rather than run is allowed", () => {
      for (const command of ["grep -rn claude src/", "ls -l /usr/local/bin/claude"]) {
        expect(guard({ command }), command).toContain('"allow":true');
      }
    });

    /**
     * #389: one run, one agent, one loop, four allows and then a refusal. The difference
     * between the spellings was where the `;` fell -- `for n in 1; do curl ...` put `do`
     * where the guard read the program, and the fifth call happened to have a `;` between
     * `do` and the `curl`. A network rule that fires on the fifth invocation of the same
     * pattern is a rule nobody can reason about, so every construct that runs a command
     * has to answer the same way.
     */
    test("a routed program is refused whatever shell construct invokes it", () => {
      for (const command of [
        "cd /tmp && for n in 363; do curl -s https://example.com -o ev.json; done",
        "cd /tmp && for n in 348 371; do sha=$(jq -r .head.sha pr.json); curl -s https://example.com/$sha; done",
        "for n in 1; do echo hi; curl -s https://example.com; done",
        "until false; do curl -s https://example.com; done",
        "if true; then curl -s https://example.com; fi",
        "if false; then :; else curl -s https://example.com; fi",
        "{ curl -s https://example.com; }",
        "( curl -s https://example.com )",
        "sleep 1 & curl -s https://example.com",
        "cd /tmp\ncurl -s https://example.com",
        "echo start && sudo env A=1 curl -s https://example.com",
        // A substitution is run for its output, so running it is running it.
        "x=$(curl -s https://example.com)",
        "sha=$(curl -s https://example.com | jq -r .sha)",
        "x=`curl -s https://example.com`",
      ]) {
        expect(guard({ command }), command).toContain('"allow":false');
      }
    }, 60_000);

    /**
     * The other half: a name is not an invocation. Skipping the shell's own words is the
     * fix above, and it must not turn the word after one -- or an argument anywhere -- into
     * a program, which is the trap the position rules were written for in the first place.
     */
    test("a routed name in a loop header or an argument is still just a name", () => {
      for (const command of [
        "for f in curl wget; do echo $f; done",
        "grep -rn 'curl -s' src/",
        "echo 'use fetch, not curl'",
        "printf '%s\\n' gh curl",
        "ls in do then done",
        // Single quotes are the one place the shell runs nothing: these are searches for
        // a sentence, and reading the backticks in them as substitutions refused them.
        "grep -rn 'use `curl` instead' src/",
        "grep -rn 'the `gh` wrapper' src/adapters",
        // Double quotes are NOT that place -- a substitution in them does run.
      ]) {
        expect(guard({ command }), command).toContain('"allow":true');
      }
    }, 60_000);

    test("a substitution inside double quotes still runs", () => {
      expect(guard({ command: 'echo "$(curl -s https://example.com)"' })).toContain('"allow":false');
    });

    /**
     * A heredoc body is data; a command after one is a command. Both halves are one
     * reading of the same text, and the body matters here because newlines now separate
     * commands: without it, writing a document whose line begins `curl` was refused.
     */
    test("a heredoc body is data, and a command after it is still a command", () => {
      expect(guard({ command: "cat > notes.md <<'EOF'\ncurl is disabled\nEOF" })).toContain(
        '"allow":true',
      );
      expect(guard({ command: "cat > notes.md <<'EOF'\ngit push origin main\nEOF" })).toContain(
        '"allow":true',
      );
      // Quoting a command in a document is not running it, whichever quote the author used.
      expect(
        guard({ command: "cat > notes.md <<'EOF'\nRun `gh pr view 3` to check, or `curl` it.\nEOF" }),
      ).toContain('"allow":true');
      expect(
        guard({ command: "cat > notes.md <<'EOF'\ncurl is disabled\nEOF\ncurl -s https://example.com" }),
      ).toContain('"allow":false');
    }, 60_000);

    test("allows safe commands", () => {
      expect(guard({ command: "ls -la" })).toContain('"allow":true');
    });

    // The rules the previous version carried purely to resist evasion are gone.
    // An agent does not obfuscate a command to get past a rule that helps it, so
    // these now run — and that is the intended outcome, not a regression.
    test("no longer inspects interpreters, eval, or obfuscated spellings", () => {
      for (const command of [
        "python3 -c 'print(1)'",
        "bash -c 'echo hi'",
        "eval echo hi",
        "node -e 'console.log(1)'",
        "base64 -d x | sh",
        "w\\get --version",
        'cu""rl example.com',
      ]) {
        expect(guard({ command }), command).toContain('"allow":true');
      }
    });
  });

  describe("raw Git mutations", () => {
    test("are routed to the github tools", () => {
      for (const command of [
        "git push origin main --force",
        "cd repo && git pull --rebase origin main",
        "git -C repo checkout -b recovery",
        "git fetch origin feature",
        "/usr/bin/git push origin main",
      ]) {
        const out = guard({ command });
        expect(out, command).toContain('"allow":false');
        expect(out, command).toContain("");
      }
    });

    /**
     * #264: the routed refusal said "use the github tools" for `git merge`, and no tool
     * took a base into a branch. The run that hit it built the merge from plumbing,
     * where no ops log could see it. Naming the tool that does it is the whole fix.
     */
    test("a merge names the tool that brings a base into a branch", () => {
      const out = guard({ command: "git merge origin/main" });
      expect(out).toContain('"allow":false');
      expect(out).toContain("merge_base_into_branch");
      // The one it must not name: `sync_branch` fast-forwards this branch from its own
      // remote branch and brings no base in.
      expect(out).not.toContain("sync_branch");
    });

    /**
     * `git branch` can delete a branch, so it sits in the mutating set -- and that put
     * `git branch --show-current`, which answers a question and changes nothing, behind a
     * refusal telling the agent to use an MCP tool for "Git mutations". Both this and
     * `git stash list` were refused in one recorded run.
     */
    test("a read-only spelling of a mutating subcommand is allowed", () => {
      for (const command of [
        "git branch --show-current",
        "git branch",
        "git branch -a",
        "git stash list",
        "git remote -v",
        "git config --get user.name",
        "git tag -l",
      ]) {
        expect(guard({ command }), command).toContain('"allow":true');
      }
    });

    /**
     * The carve-out above is per spelling, not per subcommand. `git stash` with nothing
     * after it is `git stash push` -- it shelves the worktree -- and an earlier draft of
     * the rule allowed it by treating an empty argument list as read-only for every
     * subcommand. That would have handed the agent a silent way to lose its own work.
     */
    test("the write spellings of those same subcommands stay refused", () => {
      for (const command of [
        "git stash",
        "git stash pop",
        "git branch -d old-branch",
        "git branch new-feature",
        "git branch --show-current -d old-branch",
        "git remote add upstream https://example.com/x.git",
        "git config user.name bob",
        "git tag v1.0.0",
      ]) {
        expect(guard({ command }), command).toContain('"allow":false');
      }
    });
    /**
     * A substitution is run for its output, so a mutation inside one is a mutation. The two
     * rules disagreed here: `x=$(curl ...)` was refused while `x=$(git push origin main)`
     * was allowed, because the git rule read the segments only and the segment's token is
     * `x=$(git`. Two rules answering one command differently is #389 one layer up.
     */
    test("a mutating git command inside a substitution is refused", () => {
      for (const command of ["x=$(git push origin main)", "echo `git commit -m x`"]) {
        expect(guard({ command }), command).toContain('"allow":false');
      }
      // The read-only spelling in the same position stays allowed.
      expect(guard({ command: "sha=$(git rev-parse HEAD)" })).toContain('"allow":true');
    }, 60_000);

    test("read-only Git inspection stays allowed", () => {
      for (const command of [
        "git status --short",
        "git diff --check",
        "git log -1 --oneline",
        "git rev-parse HEAD",
      ]) {
        expect(guard({ command }), command).toContain('"allow":true');
      }
    });
  });

  // The one rule that is not routing. It stops an accident, not an intent — the
  // structural fix is a separate UID per server. These tests pin the
  // accident cases and, just as importantly, the honest uses it must not break.
  describe("reading another process's environment", () => {
    test("is refused whatever reads it", () => {
      for (const command of [
        "cat /proc/1234/environ",
        "head -c 200 /proc/self/environ",
        "xxd /proc/999/environ",
        "tr '\\0' '\\n' < /proc/42/environ",
        "find /proc -name environ -exec cat {} +",
      ]) {
        expect(guard({ command }), command).toContain('"allow":false');
      }
    });

    // Refusing /proc wholesale would cost honest diagnostics. `environ` is the
    // part that matters, and the word boundary keeps `environment` out of it.
    test("leaves the rest of /proc alone", () => {
      for (const command of ["cat /proc/cpuinfo", "grep MemTotal /proc/meminfo", "ls /proc/self/fd"]) {
        expect(guard({ command }), command).toContain('"allow":true');
      }
    });

    test("does not catch the word environment", () => {
      expect(guard({ command: "grep -rn environment src/ /proc/cpuinfo" })).toContain('"allow":true');
    });
  });

  describe("working_directory", () => {
    test("outside the repository is refused", () => {
      const out = guard({ command: "ls", working_directory: "/proc/1" });
      expect(out).toContain('"allow":false');
      expect(out).toContain("working_directory");
    });

    test("inside the repository is fine", () => {
      expect(guard({ command: "ls", working_directory: "src/domain" })).toContain('"allow":true');
    });
  });

  // `environment_variables` and `input_data` are no longer inspected. They were
  // read only to keep the denylist from being walked around, and the file no
  // longer claims to prevent that.
  describe("the arguments the guard no longer inspects", () => {
    test("declared variables and stdin text are passed through", () => {
      expect(guard({ command: "ls", environment_variables: { PATH: "/tmp/evil" } })).toContain('"allow":true');
      expect(guard({ command: "bash", input_data: "echo hello" })).toContain('"allow":true');
      expect(guard({ command: "grep -c foo", input_data: "foo\nbar\n" })).toContain('"allow":true');
    });
  });

  /**
   * A delegated sub-run's shell, which runs the same rules and reads a different
   * surface: it holds no `github` tool and no `fetch`, so the agent's wording would
   * send it to tools that are not there — the worst refusal there is.
   */
  describe("a delegated sub-run's shell", () => {
    test("raw git changes are refused, and the files tools and the caller are named", () => {
      for (const command of [
        "git push origin main --force",
        "git commit -m x",
        "git checkout -b x",
        "git merge origin/main",
      ]) {
        const out = delegateGuard({ command });
        expect(out, command).toContain('"allow":false');
        expect(out, command).toContain("files tools");
        expect(out, command).toContain("caller commits");
        // Not the agent's answer: a sub-run has none of these, and naming them is a
        // refusal that ends in a tool search with nothing at the end of it.
        for (const agentOnly of ["github tools", "commit_and_push", "merge_base_into_branch"]) {
          expect(out, `${command} must not name ${agentOnly}`).not.toContain(agentOnly);
        }
      }
    });

    test("the routing refusals name no tool the sub-run lacks", () => {
      const cases: [string, string][] = [
        ["gh pr view 3", "GitHub tool"],
        ["curl https://example.com", "fetch tool"],
        ["wget https://example.com", "fetch tool"],
        ["claude -p hi", "claude-code provider"],
        ["ssh host", "other hosts"],
        ["scp a host:b", "other hosts"],
        ["rsync -a a b", "other hosts"],
      ];
      for (const [command, expected] of cases) {
        const out = delegateGuard({ command });
        expect(out, command).toContain('"allow":false');
        expect(out, command).toContain(expected);
        for (const agentOnly of ["Use fetch, which returns the page as text.", "Use the github tools"]) {
          expect(out, `${command} must not carry the agent's wording`).not.toContain(agentOnly);
        }
      }
    });

    test("read-only Git inspection stays allowed", () => {
      for (const command of ["git status --short", "git diff --check", "git log -1 --oneline"]) {
        expect(delegateGuard({ command }), command).toContain('"allow":true');
      }
    });

    /**
     * The streak belongs to the caller's run: it is kept beside that run's ops log, and
     * a sub-run that is searching without opening anything is what its own ten-minute
     * limit answers. So this guard is handed a run directory and leaves nothing in it —
     * neither the counter nor a refusal naming it.
     */
    test("searching is not counted, and leaves nothing on disk", () => {
      const dir = mkdtempSync(join(tmpdir(), "delegate-streak-"));
      const opsLog = join(dir, "atomaton_ops.log");
      for (let n = 0; n < MAX_SEARCHES_WITHOUT_OPENING + 5; n += 1) {
        const out = delegateGuard({ command: `grep -rn pattern${n} src/` }, { ATOMATON_OPS_LOG: opsLog });
        expect(out, `search ${n}`).toContain('"allow":true');
      }
      expect(readdirSync(dir), "the sub-run's guard keeps no state").toEqual([]);
    }, 60_000);

    /** The one hardening rule and the working-directory rule are not about scope. */
    test("the rules that are not routing still hold", () => {
      expect(delegateGuard({ command: "cat /proc/1234/environ" })).toContain('"allow":false');
      const out = delegateGuard({ command: "ls", working_directory: "/proc/1" });
      expect(out).toContain('"allow":false');
      expect(out).toContain("working_directory");
      expect(delegateGuard({ command: "ls -la" })).toContain('"allow":true');
    });
  });

  test("unparseable input is refused", () => {
    const out = spawnSync("bun", ["run", SCRIPT], { input: "not json", encoding: "utf8", env: hermeticEnv() }).stdout;
    expect(out).toContain('"allow":false');
  });
});
