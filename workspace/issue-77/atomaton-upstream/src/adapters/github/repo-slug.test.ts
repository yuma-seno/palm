/**
 * repo-slug.test.ts — one parser for a clone URL, and one precedence between the
 * environment and the checkout.
 *
 * The parser is asserted directly: it is the part the two servers disagreed about,
 * and the disagreement had a direction — the wider pattern accepted a host that
 * merely ends in `github.com`. That case is a test, not a comment, because it is
 * the behaviour a later "simplification" would most plausibly put back.
 *
 * The precedence is asserted through a child process: `resolveRepoSlug` reads
 * `process.env` and runs `git` in its own working directory, so the only honest
 * way to ask what it answers is to spawn it somewhere the answer is known. A real
 * repository is built for that, because the fallback is `git remote get-url origin`
 * and nothing else — a faked `git` would assert this file's own idea of it.
 */
import { afterEach, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  hermeticEnv,
  importable,
  removeTemp,
  runWithFakeGh,
} from "../../entrypoints/machinery/testing/harness.ts";
import { repoSlugFromRemoteUrl } from "./repo-slug.ts";

const HERE = import.meta.dir;

const temps: string[] = [];

afterEach(() => {
  for (const dir of temps) removeTemp(dir);
  temps.length = 0;
});

function temp(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  temps.push(dir);
  return dir;
}

function git(cwd: string, ...args: string[]): void {
  execFileSync("git", args, { cwd, encoding: "utf8", env: hermeticEnv() });
}

/** A repository whose `origin` is `remote`, or no `origin` at all. */
function makeRepo(remote?: string): string {
  const dir = temp("atomaton-repo-slug-git-");
  git(dir, "init", "--initial-branch=main");
  if (remote !== undefined) git(dir, "remote", "add", "origin", remote);
  return dir;
}

/**
 * `resolveRepoSlug()` as the module answered it in `cwd`.
 *
 * `GITHUB_REPOSITORY` starts empty rather than inherited: `hermeticEnv` keeps it on
 * purpose (it is the same value in CI and in a run), so a remote case that left it
 * alone would pass by reading the ambient repository and assert nothing.
 */
function resolveIn(cwd: string, env: Record<string, string> = {}): string | undefined {
  const shim = join(temp("atomaton-repo-slug-shim-"), "resolve.ts");
  writeFileSync(
    shim,
    [
      `const { resolveRepoSlug } = await import(${JSON.stringify(importable(join(HERE, "repo-slug.ts")))});`,
      "process.stdout.write(JSON.stringify(resolveRepoSlug() ?? null));",
    ].join("\n"),
  );
  const r = runWithFakeGh(shim, [], { cwd, env: { GITHUB_REPOSITORY: "", ...env } });
  if (r.status !== 0) throw new Error(`shim failed: ${r.stderr || r.stdout}`);
  return (JSON.parse(r.stdout) as string | null) ?? undefined;
}

describe("repoSlugFromRemoteUrl", () => {
  test("reads both shapes a normal origin has, with or without .git", () => {
    const cases: [string, string][] = [
      ["https://github.com/yuma-seno/atomaton.git", "yuma-seno/atomaton"],
      ["https://github.com/yuma-seno/atomaton", "yuma-seno/atomaton"],
      ["git@github.com:yuma-seno/atomaton.git", "yuma-seno/atomaton"],
      ["git@github.com:yuma-seno/atomaton", "yuma-seno/atomaton"],
      ["  https://github.com/yuma-seno/atomaton.git\n", "yuma-seno/atomaton"],
    ];
    for (const [url, slug] of cases) expect(repoSlugFromRemoteUrl(url)).toBe(slug);
  });

  test("answers undefined for anything that is not one of those two shapes", () => {
    // `ssh://git@github.com/...` is the documented cost of unifying on the narrow
    // parser: `mcp/attachments.ts` used to resolve it and now refuses instead.
    const cases = [
      "ssh://git@github.com/yuma-seno/atomaton.git",
      "http://example.github.com/yuma-seno/atomaton",
      "https://gitlab.com/yuma-seno/atomaton.git",
      "https://github.com/",
      "https://github.com/.git",
      "/tmp/atomaton-fixture/remote.git",
      "",
    ];
    for (const url of cases) expect(repoSlugFromRemoteUrl(url)).toBeUndefined();
  });
});

describe("resolveRepoSlug", () => {
  test("takes GITHUB_REPOSITORY first, trimmed, over the checkout's origin", () => {
    const repo = makeRepo("git@github.com:remote/name.git");
    expect(resolveIn(repo, { GITHUB_REPOSITORY: "  env/name  " })).toBe("env/name");
  });

  test("reads the checkout's origin when the environment names none", () => {
    expect(resolveIn(makeRepo("https://github.com/remote/name.git"))).toBe("remote/name");
    expect(resolveIn(makeRepo("git@github.com:remote/name.git"))).toBe("remote/name");
    // Whitespace is not a name: the environment is trimmed before it is believed.
    expect(resolveIn(makeRepo("https://github.com/remote/name.git"), { GITHUB_REPOSITORY: "   " })).toBe(
      "remote/name",
    );
  });

  test("answers undefined when neither the environment nor the remote names one", () => {
    expect(resolveIn(makeRepo())).toBeUndefined();
    expect(resolveIn(makeRepo("ssh://git@github.com/remote/name.git"))).toBeUndefined();
    expect(resolveIn(makeRepo("/tmp/atomaton-fixture/remote.git"))).toBeUndefined();
  });
});
