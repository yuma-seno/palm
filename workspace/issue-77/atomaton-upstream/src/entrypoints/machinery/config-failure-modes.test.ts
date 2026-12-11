/**
 * config-failure-modes.test.ts — every script that reads a config.yaml itself answers
 * the same two questions the same way.
 *
 * ## The failure
 *
 * `loadConfig` was not the only way in. Five scripts parse a config.yaml of their own,
 * because the file they must read is not the one this process would resolve — a
 * pull request may not decide which credentials reach it — and each had invented its
 * own answer for a file that is not there and a file that is there and broken:
 *
 *   - `merge-tool-packages.ts` warned, for both, and went on with nothing;
 *   - `read-secret-names.ts` declared no credentials for both, so a broken line in the
 *     default branch's config silently narrowed what the agent could reach;
 *   - `write-tools-file.ts` failed both, with one sentence that said neither;
 *   - `write-metrics-report.ts` reported "could not check" for both;
 *   - `validate-deliverable.ts` reported one line naming which, and parsed by hand.
 *
 * A warning about a missing file and a warning about a corrupt one are the same words
 * to whoever reads the log, and the two have different fixes.
 *
 * ## The two meanings
 *
 * `missing` is the absence of a file, which is the ordinary state of a project that
 * configures nothing: it is an answer, and each script keeps the one it had. `broken`
 * is a file that is there and will not parse: it fails the step, with the file named
 * and the parse error quoted. `readConfigFile` in `adapters/runner/config.ts` is the one
 * place that tells them apart.
 *
 * The fixture is conflict markers rather than arbitrary nonsense, because that is how a
 * config.yaml really breaks here: the update machinery reads the file it has just
 * merged, and #638 is that run.
 */
import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { CONFIG_FILE, RELEASE_MANIFEST } from "../../domain/machinery/machinery-layout.ts";
import { hermeticEnv, removeTemp, scriptPath } from "./testing/harness.ts";

const MARKERS = "<<<<<<< HEAD\nbase_branch: main\n=======\nbase_branch: next\n>>>>>>> origin/main\n";

/**
 * A temp directory holding `text` at the config path a tree keeps, plus that path.
 *
 * The tree's own path rather than a file wherever it lands, because two of these
 * scripts resolve the config themselves (`write-metrics-report.ts` through
 * `machineryPath`, `validate-deliverable.ts` under `--root`), and a fixture that
 * put it elsewhere would test the flag rather than the failure.
 */
function withConfig(text: string): { dir: string; config: string } {
  const dir = mkdtempSync(join(tmpdir(), "atomaton-config-mode-"));
  const config = join(dir, CONFIG_FILE);
  mkdirSync(dirname(config), { recursive: true });
  writeFileSync(config, text);
  return { dir, config };
}

/** A temp directory with nothing in it: the tree of a project that configures nothing. */
function emptyDir(): string {
  return mkdtempSync(join(tmpdir(), "atomaton-config-mode-empty-"));
}

/**
 * The release manifest an adopted tree carries, added to a fixture tree.
 *
 * A tree being validated says which release it is, and `validate-deliverable.ts` decides
 * whose rules judge it from that — so a fixture without one is not an adopted tree but
 * one whose rules cannot be chosen, and it stops at "cannot check" before reading the
 * config. The version is this checkout's own, which is the release the copy of the script
 * these tests run was built from: the same-release path, where the config failure is what
 * the test then sees.
 */
function withManifest(dir: string): void {
  const version = (JSON.parse(readFileSync(RELEASE_MANIFEST, "utf8")) as { version: string }).version;
  const path = join(dir, RELEASE_MANIFEST);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify({ version, files: [] }));
}

function run(name: string, args: string[], cwd = process.cwd()) {
  return spawnSync("bun", ["run", scriptPath(name), ...args], {
    encoding: "utf8",
    cwd,
    env: hermeticEnv(),
  });
}

describe("merge-tool-packages.ts", () => {
  /** The shipped list alone is the right answer for a project that declares nothing. */
  test("a missing config installs the shipped packages and says nothing", () => {
    const dir = emptyDir();
    const out = join(dir, "merged.json");
    const shipped = join(dir, "packages.json");
    writeFileSync(shipped, JSON.stringify({ bun: ["@resvg/resvg-js"] }));
    try {
      const r = run("merge-tool-packages.ts", [
        "--shipped",
        shipped,
        "--config",
        join(dir, "config.yaml"),
        "--out",
        out,
      ]);
      expect(r.status, r.stderr).toBe(0);
      expect(JSON.parse(readFileSync(out, "utf8"))).toEqual({ npm: [], bun: ["@resvg/resvg-js"], pip: [] });
    } finally {
      removeTemp(dir);
    }
  });

  // It used to warn and continue with `{}`: the packages the project declared were
  // installed by nobody, and the run failed much later as a server that would not start.
  test("a broken config fails the step, naming the file and the parse error", () => {
    const { dir, config } = withConfig(MARKERS);
    const shipped = join(dir, "packages.json");
    writeFileSync(shipped, "{}");
    try {
      const r = run("merge-tool-packages.ts", ["--shipped", shipped, "--config", config, "--out", join(dir, "m.json")]);
      expect(r.status).toBe(1);
      expect(r.stderr).toContain("::error::");
      expect(r.stderr).toContain("tools.packages");
      expect(r.stderr).toContain("YAML Parse error");
    } finally {
      removeTemp(dir);
    }
  });
});

describe("read-secret-names.ts", () => {
  function secretsRun(config: string, dir: string) {
    const output = join(dir, "github_output");
    writeFileSync(output, "");
    const r = spawnSync("bun", ["run", scriptPath("read-secret-names.ts"), "--config", config], {
      encoding: "utf8",
      cwd: dir,
      env: { ...hermeticEnv(), GITHUB_OUTPUT: output },
    });
    return { ...r, output: readFileSync(output, "utf8") };
  }

  // Fails closed: the run continues with no credentials rather than stopping, which is
  // the direction that matters for the list this publishes.
  test("a config that is not there declares nothing and does not fail", () => {
    const dir = emptyDir();
    try {
      const r = secretsRun(join(dir, "not-there.yaml"), dir);
      expect(r.status, r.stderr).toBe(0);
      expect(r.stderr).toContain("::warning::");
      expect(r.output).toContain("names=[]");
    } finally {
      removeTemp(dir);
    }
  });

  // It used to be the same "declaring none" as the case above. The names it could not
  // read are the credentials the agent's own process may reach, so a broken file is
  // the one case where guessing "none" is a decision nobody made.
  test("a broken config fails the step instead of declaring nothing", () => {
    const { dir, config } = withConfig(MARKERS);
    try {
      const r = secretsRun(config, dir);
      expect(r.status).toBe(1);
      expect(r.stderr).toContain("::error::");
      expect(r.stderr).toContain("YAML Parse error");
      expect(r.output).not.toContain("names=");
    } finally {
      removeTemp(dir);
    }
  });
});

describe("write-tools-file.ts", () => {
  function toolsRun(config: string, dir: string) {
    return run("write-tools-file.ts", [
      "--config",
      config,
      "--defaults",
      join(dir, "defaults.yaml"),
      "--out",
      join(dir, "tools.yaml"),
      "--hook-base",
      dir,
    ]);
  }

  // Both directions fail here, and they have to: every server an agent uses is in this
  // file, so a run started without it has no tools at all.
  test("a missing config fails with its own sentence", () => {
    const dir = emptyDir();
    try {
      const r = toolsRun(join(dir, "config.yaml"), dir);
      expect(r.status).toBe(1);
      expect(r.stderr).toContain("::error::");
      expect(r.stderr).toContain("is missing");
    } finally {
      removeTemp(dir);
    }
  });

  test("a broken config fails with a different sentence", () => {
    const { dir, config } = withConfig(MARKERS);
    try {
      const r = toolsRun(config, dir);
      expect(r.status).toBe(1);
      expect(r.stderr).toContain("::error::");
      expect(r.stderr).toContain("is not valid YAML");
      expect(r.stderr).not.toContain("is missing");
    } finally {
      removeTemp(dir);
    }
  });

  // The state that is neither of the two above: the file is there, it parses, and it
  // declares no servers. The shipped defaults are the answer here, and the document that
  // is not a mapping is the boundary's to report rather than this script's to fail on.
  test("a config that parses to nothing writes the shipped tools and exits 0", () => {
    const { dir, config } = withConfig("");
    try {
      writeFileSync(join(dir, "defaults.yaml"), "servers:\n  shell:\n    command: ['true']\n");
      const r = toolsRun(config, dir);
      expect(r.status, r.stderr).toBe(0);
      expect(r.stderr).not.toContain("::error::");
      const written = Bun.YAML.parse(readFileSync(join(dir, "tools.yaml"), "utf8")) as Record<string, unknown>;
      expect(Object.keys(written)).toContain("shell");
    } finally {
      removeTemp(dir);
    }
  });
});

describe("write-metrics-report.ts", () => {
  function reportRun(cwd: string) {
    return run("write-metrics-report.ts", [], cwd);
  }

  // The state of a tree with no config: the report says it cannot name unused tools and
  // goes on, because a report missing one section is still the report.
  test("a missing config does not fail the report", () => {
    const dir = emptyDir();
    try {
      const r = reportRun(dir);
      expect(r.status, r.stderr).toBe(0);
      expect(r.stderr).not.toContain("::error::");
    } finally {
      removeTemp(dir);
    }
  });

  // It used to be read as an absence, so the report said "could not check" — which is
  // true of a missing file and false of this one, on the one record read afterwards.
  test("a broken config fails the step", () => {
    const { dir } = withConfig(MARKERS);
    try {
      const r = reportRun(dir);
      expect(r.status).toBe(1);
      expect(r.stderr).toContain("::error::");
      expect(r.stderr).toContain("YAML Parse error");
    } finally {
      removeTemp(dir);
    }
  });
});

describe("validate-deliverable.ts", () => {
  // The checker's own report is unchanged: one line, in the pull request's problem
  // list, saying which of the two it is. Only the parse behind it moved.
  /**
   * A tree that cannot say which release it is cannot be judged at all.
   *
   * Not the same as an empty tree being consistent: the rules a config is judged by are
   * the release's, and the release is what the tree says it is. The one tree this
   * happens to is one that is not an adoption — a `cp -r` that missed the manifest, or a
   * copy of a subset of the files — and the exit that says the check did not happen is
   * the only honest answer for it.
   */
  test("a tree with no release manifest cannot be checked", () => {
    const dir = emptyDir();
    try {
      const r = run("validate-deliverable.ts", ["--root", dir]);
      expect(r.status).toBe(2);
      expect(r.stderr).toContain("cannot check:");
      expect(r.stderr).toContain(RELEASE_MANIFEST);
    } finally {
      removeTemp(dir);
    }
  });

  test("reports a tree with no config.yaml as missing it", () => {
    const dir = emptyDir();
    withManifest(dir);
    try {
      const r = run("validate-deliverable.ts", ["--root", dir]);
      expect(r.status).toBe(1);
      expect(r.stderr).toContain("is missing. Every workflow reads it.");
    } finally {
      removeTemp(dir);
    }
  });

  test("reports a broken config.yaml as invalid YAML", () => {
    const { dir } = withConfig(MARKERS);
    withManifest(dir);
    try {
      const r = run("validate-deliverable.ts", ["--root", dir]);
      expect(r.status).toBe(1);
      expect(r.stderr).toContain("is not valid YAML: ");
      expect(r.stderr).toContain("YAML Parse error");
    } finally {
      removeTemp(dir);
    }
  });

  // The same tree the read boundary refuses: a file where the agent definitions belong.
  // There is no listing to judge config.yaml against, so the answer is the exit that says
  // the check did not happen — not a problem line about the config, and not a raw ENOTDIR
  // escaping from the helper past `collect`.
  /**
   * "The check did not happen" has to be a sentence somebody can put on the thread (#1185).
   *
   * The exit code alone says not-checked; the pull request's next question is why, and the
   * verdict script can only say it if this one wrote it down. Written before the exit, and
   * onto the path the caller named rather than into the log.
   */
  test("a check that could not be performed writes down why, and still writes the report", () => {
    const dir = emptyDir();
    const reason = join(dir, "cannot-check");
    const report = join(dir, "problems");
    try {
      const r = run("validate-deliverable.ts", ["--root", dir, "--report", report, "--cannot-check", reason]);
      expect(r.status).toBe(2);
      const written = readFileSync(reason, "utf8");
      expect(written).toContain(RELEASE_MANIFEST);
      expect(written).toContain("is missing");
      // One line: the caller puts it in a sentence, and a log's line breaks are not a
      // sentence's.
      expect(written.trim().split("\n")).toHaveLength(1);
      // And the report exists and is empty. It is the file the next step refuses to run
      // without, so a reason written alone would move this failure one step later — where
      // nothing is written on the thread at all (#1185).
      expect(readFileSync(report, "utf8")).toBe("");
    } finally {
      removeTemp(dir);
    }
  });

  // The other answer, and the one that must never be confused with the above: the check ran,
  // found problems, and has nothing to say about why it could not be performed.
  test("a check that ran leaves the reason empty", () => {
    const dir = emptyDir();
    withManifest(dir);
    const reason = join(dir, "cannot-check");
    try {
      const r = run("validate-deliverable.ts", ["--root", dir, "--cannot-check", reason]);
      expect(r.status).toBe(1);
      expect(readFileSync(reason, "utf8")).toBe("");
    } finally {
      removeTemp(dir);
    }
  });

  test("reports a tree whose agent definitions are not a directory as one it cannot check", () => {
    const { dir } = withConfig("base_branch: main\n");
    withManifest(dir);
    const agentDir = join(dir, ".github", "atomaton", "agent-definitions");
    writeFileSync(agentDir, "not a directory\n");
    try {
      const r = run("validate-deliverable.ts", ["--root", dir]);
      expect(r.status).toBe(2);
      expect(r.stderr).toContain("cannot check:");
      expect(r.stderr).toContain(agentDir);
      expect(r.stderr).toContain("is not a directory");
      expect(r.stderr).not.toContain("ENOTDIR");
    } finally {
      removeTemp(dir);
    }
  });
});
