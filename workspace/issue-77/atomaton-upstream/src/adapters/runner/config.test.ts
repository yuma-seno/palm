/**
 * config.test.ts — the one read boundary: what a config.yaml can mean, how often it is
 * judged, and what it does with what it finds.
 *
 * ## What this holds
 *
 * `configProblems` used to run only from `validate-deliverable.ts`, at pull-request
 * time, so a config.yaml changed without one — by hand, by the update machinery — met
 * no check at all. It runs at this boundary now, once per process, and the two things
 * worth pinning are the ones a log cannot show: that it runs ONCE (a second reader must
 * reuse the first answer) and that finding problems is not an exception (a reader that
 * took its default because a key was misspelled is bad; a run that refuses to start is
 * worse, and `getNewReleaseMode`'s comment is the argument).
 *
 * ## Why every case runs in a child process
 *
 * The cache is per process, and a bun test file is one process with one module
 * instance: a first test that loaded a config leaves the second one looking at its
 * answer. A child of its own is also the only way to count what `loadConfig` wrote to
 * `console.error`.
 */
import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { CONFIG_FILE } from "../../domain/machinery/machinery-layout.ts";
import { hermeticEnv, importable, removeTemp } from "../../entrypoints/machinery/testing/harness.ts";
import { readConfigFile } from "./config.ts";

/** The shape git leaves in a file both sides changed, which is how a real config breaks. */
const MARKERS = "<<<<<<< HEAD\nbase_branch: main\n=======\nbase_branch: next\n>>>>>>> origin/main\n";

/** A key nothing reads, which `configProblems` reports by name. */
const UNKNOWN_KEY = "merge:\n  governed_path: ['.github/**']\n";

/**
 * A tree with a config and the agent definitions `configProblems` resolves names against.
 *
 * No `.github/workflows/`: an absent directory is the ordinary state of a tree this
 * process was not given, and `configProblems` skips the workflow check when it has no
 * listing rather than reporting every name as missing.
 */
function tree(config: string): string {
  const root = mkdtempSync(join(tmpdir(), "atomaton-boundary-"));
  mkdirSync(join(root, dirname(CONFIG_FILE)), { recursive: true });
  writeFileSync(join(root, CONFIG_FILE), config);
  mkdirSync(join(root, ".github", "atomaton", "agent-definitions"), { recursive: true });
  for (const name of ["atomaton", "reviewer"]) {
    writeFileSync(join(root, ".github", "atomaton", "agent-definitions", `${name}.md`), "---\nname: x\n---\n");
  }
  return root;
}

/** `tree()`, with a regular file where the agent definitions directory belongs. */
function treeWithFileAtAgentDefinitions(config: string): string {
  const root = mkdtempSync(join(tmpdir(), "atomaton-boundary-file-"));
  mkdirSync(join(root, dirname(CONFIG_FILE)), { recursive: true });
  writeFileSync(join(root, CONFIG_FILE), config);
  writeFileSync(join(root, ".github", "atomaton", "agent-definitions"), "not a directory\n");
  return root;
}

/** Run a snippet that imports this module, against `root` as the machinery tree. */
function inChild(root: string, body: string): { status: number | null; stdout: string; stderr: string } {
  const dir = mkdtempSync(join(tmpdir(), "atomaton-boundary-child-"));
  const script = join(dir, "probe.ts");
  const module = importable(join(import.meta.dir, "config.ts"));
  writeFileSync(script, `import * as config from ${JSON.stringify(module)};\n${body}\n`);
  try {
    return spawnSync("bun", ["run", script], {
      encoding: "utf8",
      cwd: dir,
      env: { ...hermeticEnv(), ATOMATON_MACHINERY_ROOT: root },
    });
  } finally {
    removeTemp(dir);
  }
}

describe("readConfigFile", () => {
  test("reads a config that is there", () => {
    const root = tree("base_branch: next\n");
    try {
      expect(readConfigFile(join(root, CONFIG_FILE))).toEqual({
        status: "read",
        path: join(root, CONFIG_FILE),
        config: { base_branch: "next" },
      });
    } finally {
      removeTemp(root);
    }
  });

  // The first of the two meanings, and the ordinary one: a project that configures
  // nothing has no file, and that is an answer rather than a failure to report.
  test("a file that is not there is `missing`, not an exception", () => {
    const root = mkdtempSync(join(tmpdir(), "atomaton-boundary-none-"));
    try {
      expect(readConfigFile(join(root, CONFIG_FILE)).status).toBe("missing");
    } finally {
      removeTemp(root);
    }
  });

  // The second meaning. It carries the parse error's own words, which is what every
  // caller puts in front of a person.
  test("a file that will not parse is `broken`, with the reason", () => {
    const root = tree(MARKERS);
    try {
      const read = readConfigFile(join(root, CONFIG_FILE));
      expect(read.status).toBe("broken");
      expect(read.status === "broken" && read.reason).toContain("YAML Parse error");
    } finally {
      removeTemp(root);
    }
  });
});

describe("the boundary", () => {
  /**
   * Once per process, and the report is the cached list.
   *
   * `afterFirst` counts the lines written, so "one per problem" and "not again" are
   * both measured rather than assumed. `sameArray` is the other half: a second reader
   * that re-ran the check would produce an equal list, and only identity says it did not.
   */
  test("judges the config once, and the next reader reads the same answer", () => {
    const root = tree(`base_branch: next\n${UNKNOWN_KEY}checks:\n  jobs: not-a-list\n`);
    try {
      const r = inChild(
        root,
        `
const written = [];
const original = console.error;
console.error = (...args) => written.push(args.join(" "));
config.loadConfig();
const first = config.configProblemsFound();
const afterFirst = written.length;
config.getMergePolicy();
config.getBaseBranch();
console.error = original;
console.log(JSON.stringify({
  afterFirst,
  afterReaders: written.length,
  problems: first,
  sameArray: first === config.configProblemsFound(),
}));
`,
      );
      expect(r.status, r.stderr).toBe(0);
      const out = JSON.parse(r.stdout) as {
        afterFirst: number;
        afterReaders: number;
        problems: string[];
        sameArray: boolean;
      };
      expect(out.problems.length, "the fixture must produce problems, or this checks nothing").toBeGreaterThan(0);
      expect(out.afterFirst).toBe(out.problems.length);
      expect(out.afterReaders).toBe(out.afterFirst);
      expect(out.sameArray).toBe(true);
    } finally {
      removeTemp(root);
    }
  });

  /**
   * A problem is a sentence, not a refusal.
   *
   * Both arms in one fixture: a key nothing reads, and a resolver that cannot make
   * sense of its value. Neither may cost the run its start — the readers below take
   * their own defaults and say so themselves.
   */
  test("reports an unknown key and a resolver problem without throwing", () => {
    const root = tree(`base_branch: next\nmerge:\n  governed_path: ['.github/**']\n  gates: not-a-list\n`);
    try {
      const r = inChild(root, "config.loadConfig(); console.log(JSON.stringify(config.configProblemsFound()));");
      expect(r.status, r.stderr).toBe(0);
      const problems = JSON.parse(r.stdout) as string[];
      expect(problems).toContain("`merge.governed_path` in config.yaml is not a setting Atomaton reads. Check the spelling.");
      expect(problems.length).toBeGreaterThan(1);
      expect(r.stderr).toContain("::warning::");
    } finally {
      removeTemp(root);
    }
  });

  /**
   * The reachable one-throw failure the boundary used to hide.
   *
   * `agent-definitions` is a file, so the listing `configProblems` judges names against
   * cannot be read. The boundary cached the parsed config before validating, so this one
   * throw left the process holding a config nothing had judged and `configProblemsFound`
   * answering an empty list. Asserted together because one repair covers all three: the
   * failure names the path instead of an errno, the next reader retries the read rather
   * than reusing the cache, and the unfinished read is not reportable as a clean one.
   */
  test("a facts source that is a file fails the read, and nothing is cached", () => {
    const root = treeWithFileAtAgentDefinitions("base_branch: next\n");
    try {
      const r = inChild(
        root,
        `
const messageOf = (call) => { try { call(); return null; } catch (error) { return error.message; } };
const first = messageOf(() => config.loadConfig());
const problems = config.configProblemsFound();
const second = messageOf(() => config.getLabel("sub_issue"));
console.log(JSON.stringify({ first, second, problems: problems ?? null }));
`,
      );
      expect(r.status, r.stderr).toBe(0);
      const out = JSON.parse(r.stdout) as { first: string; second: string; problems: string[] | null };
      const agentDir = join(root, ".github", "atomaton", "agent-definitions");
      expect(out.first).toContain(agentDir);
      expect(out.first).toContain("is not a directory");
      expect(out.first).not.toContain("ENOTDIR");
      expect(out.second).toBe(out.first);
      expect(out.problems).toBeNull();
    } finally {
      removeTemp(root);
    }
  });

  // The shape `getBaseBranch` and `getDocsBranch` were already written to: no file
  // means no setting, and the caller's fallback is the answer.
  test("a missing config leaves the readers that tolerate absence on their fallback", () => {
    const root = mkdtempSync(join(tmpdir(), "atomaton-boundary-none-"));
    try {
      const r = inChild(root, "console.log(JSON.stringify({ branch: config.getBaseBranch('main') }));");
      expect(r.status, r.stderr).toBe(0);
      expect(JSON.parse(r.stdout)).toEqual({ branch: "main" });
      expect(r.stderr).not.toContain("::error::");
    } finally {
      removeTemp(root);
    }
  });

  // The other half of the model, and the reason the two are different facts: a config
  // that is there and broken is not an absence to guess around, even for a reader
  // whose answer to a missing file is a fallback.
  test("a broken config still throws, even for a reader that tolerates absence", () => {
    const root = tree(MARKERS);
    try {
      const r = inChild(root, "config.getBaseBranch('main'); console.log('no');");
      expect(r.status).not.toBe(0);
      expect(r.stdout).not.toContain("no");
    } finally {
      removeTemp(root);
    }
  });

  /**
   * `pr-agent` asking for a run while naming no agent.
   *
   * This is the validation-bypass state: `configProblems` refuses the pair, so a tree
   * that reaches a run with it was changed outside a pull request. The update reads the
   * policy AFTER it has applied, committed and pushed the plan, so the thing that must
   * hold is that the read answers rather than throws -- `readable: true` with no agent
   * -- and the caller's empty-agent arm then leaves the pull request for a person.
   * Treating it as unreadable would stop the same way but lose the distinction; a throw
   * would end the run between the push and the pull request (#638).
   */
  test("`pr-agent` with no agent named is readable, and names nobody", () => {
    const root = tree("update:\n  on_new_release: pr-agent\n");
    try {
      const r = inChild(root, "console.log(JSON.stringify(config.tryGetUpdateConflictPolicy()));");
      expect(r.status, r.stderr).toBe(0);
      expect(JSON.parse(r.stdout)).toEqual({ agent: "", readable: true });
    } finally {
      removeTemp(root);
    }
  });

  /**
   * The third state: a file that is there, parses, and declares nothing.
   *
   * Both halves are one case because they hold each other up. The readers reach their
   * fallbacks BECAUSE the document was handed to them as `{}`, and that is not a silent
   * success only because the boundary reported the document as it parsed. A test of
   * either half alone would stay green after an edit that deleted the other.
   */
  test("a document that parses to nothing declares nothing, and is still reported", () => {
    const root = tree("");
    try {
      const r = inChild(
        root,
        `
config.loadConfig();
console.log(JSON.stringify({
  loaded: config.loadConfig(),
  problems: config.configProblemsFound(),
  branch: config.getBaseBranch("main"),
}));
`,
      );
      expect(r.status, r.stderr).toBe(0);
      const out = JSON.parse(r.stdout) as { loaded: unknown; problems: string[]; branch: string };
      expect(out.loaded).toEqual({});
      expect(out.problems).toEqual(["`config.yaml` must be a YAML mapping."]);
      expect(out.branch).toBe("main");
      expect(r.stderr).toContain("::warning::");
    } finally {
      removeTemp(root);
    }
  });
});
