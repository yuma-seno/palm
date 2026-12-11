/**
 * own-pipeline.test.ts — this repository's own `deploy` entries, held to what a
 * runner actually needs of them.
 *
 * ## The failure this exists for
 *
 * Splitting the release into `tag-release.sh` and `publish-release.sh` created two
 * new files, `chmod +x` was run on them, and the mode never reached git: this
 * repository is developed on Windows, where `core.fileMode` is false and a mode
 * change is simply not recorded. Everything passed — typecheck, 1137 tests, every
 * check on the pull request — and the deployment failed on the merge with
 *
 *     bash: line 1: ./scripts/tag-release.sh: Permission denied
 *
 * A command written as `./script` is one the runner executes rather than interprets,
 * so the bit is part of the contract and nothing else was checking it. The mode is
 * invisible in a diff on this platform, which is what makes it worth a test rather
 * than a habit.
 */
import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { resolveDeployJobs } from "../../src/domain/delivery/deploy-jobs.ts";
import { hermeticEnv } from "../../src/entrypoints/machinery/testing/harness.ts";

const RELEASE = ".github/atomaton/scripts/publish-release.sh";

/** The live configuration, which is what the runner reads. */
function deployCommands(): string[] {
  const config = Bun.YAML.parse(readFileSync(".github/atomaton/config.yaml", "utf8")) as { deploy?: unknown };
  const { jobs, problems } = resolveDeployJobs(config.deploy);
  expect(problems, "this repository's own deploy section does not resolve").toEqual([]);
  return jobs.flatMap((job) => job.commands);
}

/** The mode git records for `path`, or "" when git does not track it. */
function recordedMode(path: string): string {
  const result = spawnSync("git", ["ls-files", "-s", "--", path], { encoding: "utf8", env: hermeticEnv() });
  return (result.stdout ?? "").trim().split(/\s+/)[0] ?? "";
}

describe("this repository's own deployments", () => {
  /**
   * `./script` is executed, not interpreted — no `bash` in front of it — so the file
   * has to carry the bit. `bash scripts/x.sh` does not, which is why this looks at
   * how the command is written rather than at every file in the directory.
   */
  test("every script a command executes directly is executable in git", () => {
    const direct = deployCommands()
      .map((command) => /^\.\/(\S+)/.exec(command.trim())?.[1])
      .filter((path): path is string => Boolean(path));

    expect(direct.length, "no deployment executes a script, so this checks nothing").toBeGreaterThan(0);
    for (const path of direct) {
      expect(recordedMode(path), `${path} is executed as a command but is not executable in git`).toBe("100755");
    }
  });
});

/**
 * A release script's idea of where the repository root is.
 *
 * `check-live-tools.sh` derived it as `dirname "${BASH_SOURCE[0]}"/..`, which was
 * right while it sat in `scripts/` at the repository root and wrong the moment it
 * moved to `.github/atomaton/scripts/`. The parent of its directory became
 * `.github/atomaton/`, the `cd` landed there, and the first line that reads `src/`
 * failed — in the publish, after the tag had already been created.
 *
 * Nothing caught it. Every REFERENCE to the script was updated with the move; what
 * moved silently was the path it derives FROM ITSELF, which no reference names and
 * no type mentions.
 *
 * A count of `..` is a claim about where a file lives. `git rev-parse
 * --show-toplevel` is a question, and it has the same answer from anywhere in the
 * checkout.
 */
describe("the release scripts and where they think they are", () => {
  const scripts = readdirSync(".github/atomaton/scripts")
    .filter((name) => name.endsWith(".sh"))
    .map((name) => join(".github/atomaton/scripts", name));

  test("there are scripts to check", () => {
    expect(scripts.length).toBeGreaterThan(0);
  });

  test.each(scripts)("%s does not count its way to the repository root", (path) => {
    // Comment lines dropped first. The script that caused this explains the old
    // form in its own header, and a test that reads a warning as the thing it
    // warns about is a test nobody can satisfy.
    const code = readFileSync(path, "utf8")
      .split("\n")
      .filter((line) => !line.trimStart().startsWith("#"))
      .join("\n");
    const derived = /BASH_SOURCE\[0\][^\n]*\.\./.exec(code)?.[0];
    expect(
      derived,
      `${path} works out the repository root by counting \`..\` from its own location, ` +
        `so it breaks the next time it moves. Ask git: \`git rev-parse --show-toplevel\``,
    ).toBeUndefined();
  });
});

/** A checkout the publish is run against, and what it asked GitHub for. */
interface Checkout {
  dir: string;
  /** Every `gh` invocation the run made, as argv joined by a space. */
  ghCalls: () => string[];
}

/**
 * A checkout of `version`'s tree, at `tag` when one is given.
 *
 * `gh` and `bun` are stubs on the PATH: `gh` refuses every request (there is no
 * release) and logs what it was asked, and `bun` fails, which stops the script at the
 * first line after the tag it resolved and leaves the build itself out of this.
 */
function checkout(options: { version: string; tag?: string }): Checkout {
  const dir = mkdtempSync(join(tmpdir(), "atomaton-publish-"));
  const bin = join(dir, "bin");
  const log = join(dir, "gh.log");
  mkdirSync(bin);
  writeFileSync(log, "");
  writeFileSync(join(bin, "gh"), `#!/usr/bin/env bash\necho "$*" >> ${JSON.stringify(log)}\nexit 1\n`, {
    mode: 0o755,
  });
  writeFileSync(join(bin, "bun"), "#!/usr/bin/env bash\nexit 1\n", { mode: 0o755 });
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "fixture", version: options.version }));
  for (const args of [
    ["init", "-q"],
    ["add", "-A"],
    ["-c", "user.email=fixture@example.com", "-c", "user.name=fixture", "commit", "-qm", "fixture"],
    ...(options.tag ? [["tag", options.tag]] : []),
  ]) {
    const done = spawnSync("git", args, { cwd: dir, encoding: "utf8", env: hermeticEnv() });
    if (done.status !== 0) throw new Error(`git ${args.join(" ")} in the fixture failed: ${done.stderr}`);
  }
  return {
    dir,
    ghCalls: () =>
      readFileSync(log, "utf8")
        .split("\n")
        .filter((line) => line !== ""),
  };
}

/** Run the publish in `dir`, with the ref the run started at as its environment. */
function publish(dir: string, env: Record<string, string>) {
  return spawnSync("bash", [resolve(RELEASE)], {
    cwd: dir,
    encoding: "utf8",
    env: { ...hermeticEnv(), PATH: `${join(dir, "bin")}:${process.env.PATH ?? ""}`, ...env },
  });
}

/**
 * Which tag a publish builds for, run rather than read.
 *
 * The v0.34.0 release failed here with `'main' is not a release tag`: the deploy
 * workflow is always started at the default branch and carries the tag as an input, so
 * `GITHUB_REF_NAME` inside a tag deployment is `main`. The tag is the tree the job
 * checked out. That is a fact about a checkout, so these tests make one and run the
 * script against it — a source-text assertion would have to name `git describe` and
 * would pass for a script that asked it and then threw the answer away.
 */
describe("the tag a publish builds for", () => {
  test("it is the tag the tree is at, not the ref the run was started at", () => {
    const fixture = checkout({ version: "1.2.3", tag: "v1.2.3" });
    try {
      // What the deploy job's run actually holds: the default branch, with the tag
      // travelling as the `ref` input rather than as the run's own ref.
      const run = publish(fixture.dir, { GITHUB_REF: "refs/heads/main", GITHUB_REF_NAME: "main" });
      expect(`${run.stdout}${run.stderr}`).toContain("v1.2.3 has no release yet; building it.");
      expect(fixture.ghCalls()[0], "the release it looks for is the tag's").toBe("release view v1.2.3");
    } finally {
      rmSync(fixture.dir, { recursive: true, force: true });
    }
  });

  test("a tree that is at no tag has nothing to publish, whatever the run's ref says", () => {
    const fixture = checkout({ version: "1.2.3" });
    try {
      // The ref is the tag, which is the one thing that would be true of a run
      // started at it — and it is not what decides.
      const run = publish(fixture.dir, { GITHUB_REF: "refs/tags/v1.2.3", GITHUB_REF_NAME: "v1.2.3" });
      expect(run.status, "a checkout with no tag behind it must not reach a release").toBe(1);
      expect(`${run.stdout}${run.stderr}`).toContain("is not at a tag");
      expect(fixture.ghCalls(), "nothing was asked about a release").toEqual([]);
    } finally {
      rmSync(fixture.dir, { recursive: true, force: true });
    }
  });
});
