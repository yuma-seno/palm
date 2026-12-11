import { describe, expect, test } from "bun:test";
import { atomatonRunner } from "./atomaton-runner.wac.ts";

/**
 * The runner's privilege split, checked where it is written.
 *
 * These are facts about the shell the generator emits, so they cannot be stated as a
 * property of a job and step graph — which is why they moved here from
 * `tests/contract/generated-workflows.test.ts` when that file stopped matching bash
 * fragments. Reading them off the generator rather than off the generated YAML also
 * means this test does not depend on `bun run synth` having run.
 *
 * The promise being held: two operating-system users, exactly one privilege between
 * them, and it points downward. A sudoers rule whose target were `(ALL)` would be the
 * same as giving the tool user root, and write access to the run directory would let a
 * shell command rewrite the tools file the next turn starts from — neither of which a
 * tool server could notice from inside its own process.
 */

type GeneratedStep = { name?: string; run?: string };

/** The steps of the agent's job, as the generator emits them. */
function runnerSteps(): GeneratedStep[] {
  const job = atomatonRunner.workflow.jobs?.run as unknown as { steps?: GeneratedStep[] } | undefined;
  return job?.steps ?? [];
}

function runOf(name: string): string {
  const found = runnerSteps().find((step) => step.name === name);
  expect(found, `no step named "${name}" in the generated runner`).toBeDefined();
  return found?.run ?? "";
}

/**
 * The names are typed here rather than imported. They are the contract with
 * `/etc/passwd` and with the sudoers file, so a rename is a thing this test should
 * have to be told about.
 */
const TOOL_USER = "atomaton-tools";
const UNTRUSTED_USER = "atomaton-untrusted";
const RUN_DIR = "${RUNNER_TEMP}/atomaton-run";

describe("the runner's two users and the one privilege between them", () => {
  test("both users exist, with no home and no shell", () => {
    const run = runOf("Put the tool servers on users without sudo");
    for (const user of [TOOL_USER, UNTRUSTED_USER]) {
      expect(run, `${user} must be created without a home or a login shell`).toContain(
        `sudo useradd -M -U -s /usr/sbin/nologin "${user}"`,
      );
    }
  });

  test("there is one sudoers rule, and it reaches downward only", () => {
    const run = runOf("Put the tool servers on users without sudo");
    // One rule, and it asks for nothing environment-shaped: the wrapper carries a
    // server's environment by spelling each entry on the env that sudo runs (#777),
    // and the parenthesised target is what keeps the privilege downward.
    expect(run, "the one rule, naming the user it may become").toContain(
      `${TOOL_USER} ALL=(${UNTRUSTED_USER}) NOPASSWD: ALL`,
    );
    expect(run, "nothing may target every user").not.toMatch(/\(ALL\)/);
    expect(run, "and the untrusted user gets no rule of its own").not.toMatch(
      new RegExp(`${UNTRUSTED_USER} ALL=`),
    );
  });

  test("the sudoers rule is validated before it is installed", () => {
    const run = runOf("Put the tool servers on users without sudo");
    const validatedAt = run.indexOf('sudo visudo -cf "$SUDOERS_TMP"');
    const installedAt = run.indexOf(`/etc/sudoers.d/${UNTRUSTED_USER}`);
    expect(validatedAt, "the rule is validated before it takes effect").toBeGreaterThan(-1);
    // A malformed line in `/etc/sudoers.d/` breaks sudo for the whole machine, so the
    // file is checked while it is still a temporary one.
    expect(installedAt, "and installed only after that check").toBeGreaterThan(validatedAt);
    expect(run, "as a root-owned file sudo will not refuse").toContain("-o root -g root");
  });

  test("the run's own directory is readable for the shell user, never writable", () => {
    const run = runOf("Put the tool servers on users without sudo");
    // It holds the tools file, which the runner re-reads for a second turn.
    expect(run, "the run directory must be traversable and readable").toContain(
      `sudo setfacl -R -m "u:${UNTRUSTED_USER}:rX" "${RUN_DIR}"`,
    );
    expect(run, "and not writable, or a command chooses what the next turn starts").not.toMatch(
      new RegExp(`u:${UNTRUSTED_USER}:rwX[^\\n]*atomaton-run"`),
    );
  });

  test("the work tree and the tool cache are shared, the machinery is not", () => {
    const run = runOf("Put the tool servers on users without sudo");
    // The shell writes work the trusted servers read, and package managers on either
    // side write the same caches; the machinery is programs and a wrapper, which
    // nothing but the runner may change.
    for (const shared of ['"$GITHUB_WORKSPACE"', '"${RUNNER_TEMP}/atomaton-tool-cache"']) {
      for (const [who, recursive] of [
        [`u:${UNTRUSTED_USER}`, true],
        // The runner owns both directories already; what it needs is the default ACL,
        // for the files the tool user creates after this step runs.
        ["u:$(id -un)", false],
      ] as const) {
        if (recursive) {
          expect(run, `${who} must be able to write ${shared} now`).toContain(
            `sudo setfacl -R -m "${who}:rwX" ${shared}`,
          );
        }
        expect(run, `${who} must be able to write what is created later in ${shared}`).toContain(
          `sudo setfacl -R -d -m "${who}:rwX" ${shared}`,
        );
      }
    }
    for (const user of [TOOL_USER, UNTRUSTED_USER]) {
      expect(run, `${user} must only read the machinery`).toContain(
        `sudo setfacl -R -m "u:${user}:rX" "$ATOMATON_MACHINERY_ROOT"`,
      );
    }
  });

  test("gh's configuration tree is created here, one install per directory and before the ACL pass", () => {
    const run = runOf("Put the tool servers on users without sudo");
    const cache = '"${RUNNER_TEMP}/atomaton-tool-cache"';
    const config = '"${RUNNER_TEMP}/atomaton-tool-cache/config"';
    const ghConfig = '"${RUNNER_TEMP}/atomaton-tool-cache/config/gh"';
    // The agent step sets XDG_CONFIG_HOME to this cache's config directory and gh
    // reads gh/config.yml under it. Created by the setup as the tool user, the tree
    // no longer takes the umask of whichever process would have made it first, which
    // is what made reading it depend on the order of two users.
    const configAt = run.indexOf(`sudo install -d -o "${TOOL_USER}" -m 0700 ${config}`);
    const ghAt = run.indexOf(`sudo install -d -o "${TOOL_USER}" -m 0700 ${ghConfig}`);
    expect(configAt, "config is its own install, so the mode reaches it").toBeGreaterThan(-1);
    expect(ghAt, "and config/gh is its own install, not a deeper path on the first").toBeGreaterThan(-1);

    // install -d -m applies the mode to the last component only, so a single line
    // naming config/gh would leave config at the umask's 0755. And a default ACL on
    // the parent narrows the mask of a restrictive mode here, leaving named-user
    // entries ineffective -- the recursive pass below is what widens it, and it must
    // therefore come after both directories exist.
    const firstAclAt = run.indexOf(`sudo setfacl -R -m "u:${TOOL_USER}:rwX" ${cache}`);
    expect(firstAclAt, "the tool cache's recursive ACL pass").toBeGreaterThan(-1);
    expect(configAt, "config exists before the ACL pass that widens its mask").toBeLessThan(firstAclAt);
    expect(ghAt, "and so does config/gh").toBeLessThan(firstAclAt);
  });

  test("both drops are preflighted, so a missing rule is named rather than surfacing as a dead server", () => {
    const run = runOf("Run agent");
    expect(run, "the first drop").toContain(`sudo -n -u "${TOOL_USER}" true`);
    expect(run, "and the downward one the wrapper uses").toContain(
      `sudo -n -u "${TOOL_USER}" sudo -n -u "${UNTRUSTED_USER}" true`,
    );
    // The carry preflight asserts a VALUE crossed, not an exit code: sudo's -E
    // there warns and exits 0, so status alone read a stripped environment as
    // healthy and every wrapped server started without its env block (#777).
    expect(run, "and what the grant does with a value").toContain(
      'printf %s "$ATOMATON_PREFLIGHT_CARRY"',
    );
    expect(run, "and nothing of the drop leans on -E").not.toMatch(/^[^#]*sudo [^#\n]*-E\b/);
  });
});

describe("the agent step's exit, and the flag that says whose failure it was", () => {
  /**
   * The shell the agent step emits, stripped of the comments it carries.
   *
   * The comments rest on the same strings as the code — one of them spells
   * `|| EXIT_CODE=$?` while explaining why the launch is not a stdout capture — so a
   * containment asserted on the raw step would pass on prose alone.
   */
  function bashOf(name: string): string {
    return runOf(name)
      .split("\n")
      .filter((line) => !line.trimStart().startsWith("#"))
      .join("\n");
  }

  test("the agent's exit is carried off the invocation with ||, not accepted from a stdout capture", () => {
    expect(bashOf("Run agent"), "the capture survives the generator").toContain("|| EXIT_CODE=$?");
  });

  test("atoma_failed is written only in the arm that rules success and the soft stop out", () => {
    const code = bashOf("Write the turn's ending");
    // The ending step judges the last turn's exit code, whatever turn that was; 0
    // and 2 both reach the ending reader as ending facts, and a code outside them
    // is atoma's own failure. A sudo that passed the preflight and failed inside the
    // real invocation arrives as one of those too, which the log says and this cannot.
    //
    // An `if` of its own rather than an `elif`, because the step now reads the run's
    // facts BEFORE this arm and a failed run has to reach both: the read publishes
    // `changed` from the ops log (a crashed run still pushed commits), and the arm
    // publishes whose failure it was. See `tests/contract/limit-notice.test.ts` for the
    // ordering, which is the half a bash `elif` got wrong.
    const arm = code.indexOf('if [ "$EXIT_CODE" != "0" ] && [ "$EXIT_CODE" != "2" ]');
    const write = code.indexOf('echo "atoma_failed=true" >> "$GITHUB_OUTPUT"');
    for (const [at, what] of [
      [code.indexOf('[ "$EXIT_CODE" = "0" ]'), "the success arm"],
      [code.indexOf('[ "$EXIT_CODE" = "2" ]'), "the soft-stop arm"],
      [arm, "the unhandled-failure arm"],
      [write, "the atoma_failed write"],
    ] as const) {
      expect(at, `${what} is there — silently none of them would say whose failure it was`).toBeGreaterThan(-1);
    }
    expect(write, "the flag is published after both guarded exits are ruled out").toBeGreaterThan(arm);
  });
});

/**
 * The binary atoma's claude-code provider starts, which no project declares.
 *
 * It is machinery, not a project's environment: `environment.setup_commands` is what a
 * project declares for its own tree, and a run that reached its first inference without
 * this would fail in a message about the provider rather than about the environment.
 * The shipped npm list is empty, so the step's own PATH entry is the only thing that
 * puts the global bin where the shell that starts atoma looks.
 */
describe("the Claude Code CLI the provider starts", () => {
  test("every agent run installs it and finds it on PATH", () => {
    const run = runOf("Install MCP server packages");
    expect(run, "the provider's binary is installed by the runner").toContain(
      "npm install -g @anthropic-ai/claude-code",
    );
    expect(run, "and the npm global bin is on PATH").toContain(
      'echo "$NPM_BIN" >> "$GITHUB_PATH"',
    );
  });
});
