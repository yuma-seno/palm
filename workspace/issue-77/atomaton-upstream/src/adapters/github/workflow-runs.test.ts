/**
 * workflow-runs.test.ts — which run a dispatch started, now that the ref is no longer
 * on the run.
 *
 * `--branch` used to answer it. It stopped being an answer when the shipped workflows
 * began to be dispatched at the default branch (#813): every run of `atomaton-deploy`
 * records the default branch, whatever ref it deploys, so the only value still saying
 * which tree a run is about is the name `run-name` gives it.
 */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { newestDispatchRunNamed, waitForDispatchRunNamed } from "./workflow-runs.ts";

/** One page of `gh run list`, newest first, as the API orders it. */
const named = (title: string, id = 1, status = "in_progress") => ({
  databaseId: id,
  status,
  conclusion: null,
  displayTitle: title,
});

/**
 * Run `body` with a fake `gh` that answers every listing with `runs`.
 *
 * The listing is a file the fake prints rather than an argument, the way `gh.test.ts`
 * hands its fake what it needs: the JSON is not something to quote into a script.
 */
function withListing<T>(runs: unknown, body: () => T): T {
  const dir = mkdtempSync(join(tmpdir(), "workflow-runs-"));
  const listing = join(dir, "runs.json");
  writeFileSync(listing, JSON.stringify(runs));
  const impl = join(dir, "fake-gh.ts");
  writeFileSync(
    impl,
    `import { readFileSync } from "node:fs";\n` +
      `process.stdout.write(readFileSync(${JSON.stringify(listing)}, "utf8"));\n`,
  );
  const before = process.env.ATOMATON_FAKE_GH;
  process.env.ATOMATON_FAKE_GH = impl;
  try {
    return body();
  } finally {
    process.env.ATOMATON_FAKE_GH = before;
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("finding the run a dispatch started, by name", () => {
  test("the run whose name ends at the ref is the one", () => {
    const title = "Atomaton Deploy tag refs/tags/v1.0.0";
    const found = withListing([named("Atomaton Deploy merge refs/heads/main", 9), named(title, 7)], () =>
      newestDispatchRunNamed("o/r", "atomaton-deploy.yml", "refs/tags/v1.0.0"),
    );
    expect(found?.id).toBe(7);
  });

  /**
   * The distinction `endsWith` makes and `contains` does not. `refs/tags/v1.0.0` sits
   * inside the name for `refs/tags/v1.0.0-rc1`, and a branch called `release/v1.0.0`
   * ends in the tag's name -- either would have the wait watching a deployment it did
   * not start, and the wait is what turns green into "published".
   */
  test("a longer ref that merely contains this one is not this run", () => {
    const found = withListing(
      [
        named("Atomaton Deploy tag refs/tags/v1.0.0-rc1", 1),
        named("Atomaton Deploy merge refs/heads/release/v1.0.0", 2),
      ],
      () => newestDispatchRunNamed("o/r", "atomaton-deploy.yml", "refs/tags/v1.0.0"),
    );
    expect(found).toBeNull();
  });

  test("the wait keeps asking until the run appears", () => {
    const found = withListing([named("Atomaton Deploy tag refs/tags/v1.0.0", 7)], () =>
      waitForDispatchRunNamed("o/r", "atomaton-deploy.yml", "refs/tags/v1.0.0", {
        attempts: 2,
        intervalMs: 1,
      }),
    );
    expect(found?.id).toBe(7);
  });

  test("a name that never appears spends the bound and answers null", () => {
    const found = withListing([named("Atomaton Deploy merge refs/heads/main", 9)], () =>
      waitForDispatchRunNamed("o/r", "atomaton-deploy.yml", "refs/tags/v1.0.0", {
        attempts: 2,
        intervalMs: 1,
      }),
    );
    expect(found).toBeNull();
  });
});
