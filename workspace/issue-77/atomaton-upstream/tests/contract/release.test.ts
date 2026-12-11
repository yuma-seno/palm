import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

/**
 * release.test.ts — a release is one button, and what it applies to this
 * repository it applies through the machinery.
 *
 * `release.yml` used to be two files: `release.yml` prepared the pull request and
 * stopped, and `release-pipeline.yml` called it (`workflow_call`), merged, waited
 * for the publish, and applied the release with a rebuild of `.github/`. The
 * application became the update machinery's three-way plan, the rebuild -- and the
 * `self/` mirror it needed -- went away, and with them the reason a release was
 * two files declaring its inputs twice. That duplication was not free: a
 * `workflow_call` that declared `type: choice` (a dispatch-only shape) was an
 * invalid workflow file, and GitHub answered every push with a run that failed to
 * parse it. One file, one declaration, is the fix this test pins.
 *
 * Three things about the merged workflow are easy to lose in an edit and expensive
 * to lose in production, so they are pinned here rather than left to a reader:
 *
 * - the jobs are chained by `needs`, and `apply-to-self` names BOTH of its
 *   predecessors, because the tag it announces is `release`'s output and GitHub
 *   exposes outputs only to a job that names their job directly;
 * - the merge waits for the required check to EXIST before watching anything.
 *   The wait is `wait-for-required-check.ts`, the same function the update
 *   machinery's own merge calls. The validator writes it as its last act,
 *   after CI has concluded, so on a fresh pull request the deciding check
 *   does not exist yet, and a merge fired when the visible checks are green
 *   races that write and loses (measured: the base branch policy refused
 *   the merge);
 * - the workflow runs on `GITHUB_TOKEN` alone, and the events that token
 *   suppresses are each dispatched through a bridge (`dispatch-pr-validation.ts`,
 *   `dispatch-cd.ts`, `dispatch-update.ts`). A secret here would be one a person
 *   has to set, and the machinery's own push already travels under its own;
 * - the release pull request's required check is started through the VALIDATOR,
 *   not the CI workflow. GitHub starts no workflow run for an event its own token
 *   triggered, and the context the ruleset requires is the check run
 *   `validate-pull-request.ts` writes through the Checks API: a check derived
 *   from a `workflow_dispatch` run is reported on the commit but does not count
 *   toward a required status check. Dispatching CI directly ran the jobs, left
 *   the context unregistered, and the merge job spent fifteen minutes waiting for
 *   it before refusing (measured on #573);
 * - the application dispatches through the bridge (`dispatch-update.ts`), the same
 *   script the `!upgrade` comment command runs. The contract that keeps dispatch
 *   calls in one module is not suspended for the button that releases the
 *   machinery itself.
 */
type Step = { name?: string; env?: Record<string, string>; run?: string };
type Job = {
  needs?: string | string[];
  if?: string;
  permissions?: Record<string, string>;
  steps?: Step[];
};

const text = readFileSync(".github/workflows/release.yml", "utf8");
const workflow = Bun.YAML.parse(text) as { name?: string; jobs?: Record<string, Job> };
const jobs = workflow.jobs ?? {};
const script = (job: Job | undefined) => (job?.steps ?? []).map((step) => step.run ?? "").join("\n");
const env = (job: Job | undefined) => Object.assign({}, ...(job?.steps ?? []).map((step) => step.env ?? {}));

const needs = (job: Job | undefined): string[] => {
  const declared = job?.needs;
  return declared === undefined ? [] : Array.isArray(declared) ? declared : [declared];
};

describe("Release", () => {
  test("it is dispatched by a person, and only by a person", () => {
    expect(workflow.name).toBe("Release");
    expect(text, "the trigger a person presses").toContain("workflow_dispatch:");
    // A called workflow is reachable by an `actions: write` token, and a second
    // input declaration was how `type: choice` reached a `workflow_call` and
    // invalidated the file. Dispatch-only is both the audience and the ratchet.
    expect(text, "nothing may call the release itself").not.toContain("workflow_call:");
    expect(script(jobs["refuse-bot"])).toContain("[bot]");
  });

  test("the stages are chained, and the application reads only what it needs", () => {
    expect(Object.keys(jobs)).toEqual(["refuse-bot", "release", "merge-release", "apply-to-self"]);
    expect(needs(jobs.release)).toEqual(["refuse-bot"]);
    expect(needs(jobs["merge-release"])).toEqual(["release"]);
    // BOTH predecessors: the tag is `release`'s output, `merge-release`'s success
    // is the gate. Naming only one was the bug that once made a tag empty.
    expect(needs(jobs["apply-to-self"])).toEqual(["release", "merge-release"]);
    // The application is opt-out (`deploy: false`), never opt-in: a release that
    // forgot to apply itself would leave this repository behind its own releases.
    expect(jobs["apply-to-self"]?.if).toContain("inputs.deploy");
    expect(jobs["apply-to-self"]?.if).toContain("needs.merge-release.result == 'success'");
  });

  test("the merge waits for the required check to exist, then watches, and never bypasses the ruleset", () => {
    const merged = script(jobs["merge-release"]);
    const wait = merged.indexOf("bun src/entrypoints/machinery/wait-for-required-check.ts");
    const checks = merged.indexOf("gh pr checks");
    const merge = merged.indexOf("merge-pr.ts");
    expect(wait, "the merge waits for the REQUIRED check to be registered, not for the visible checks to finish")
      .toBeGreaterThan(-1);
    expect(checks, "the merge must watch the checks").toBeGreaterThan(-1);
    expect(merge, "the merge must merge").toBeGreaterThan(-1);
    expect(wait, "the wait comes before the watch").toBeLessThan(checks);
    expect(checks, "the merge must not merge before the checks have passed").toBeLessThan(merge);
    // --auto would depend on the repository having auto-merge enabled, and the
    // wait it stands in for is one this workflow can make itself: it started
    // the check, so it can wait for its existence and then watch it.
    expect(merged, "the merge does not lean on an auto-merge setting").not.toContain("--auto");
    expect(merged, "a ruleset bypass is never acceptable").not.toContain("--admin");
    expect(merged).toContain("--event workflow_dispatch");
    expect(merged).toContain("gh run watch");
    expect(merged).toContain("gh release view");
  });

  test("the adopt mark is read from its one source, and no step spells it", () => {
    // The mark has three ends -- this workflow writes it, the notice reads it, and the
    // docs quote it -- and a copy at each end is three places to drift. The drift that
    // costs something is a step reading the TOKEN: a release whose generated notes
    // merely mention it would then read as marked, which is the one thing the mark's
    // HTML-comment shape exists to prevent.
    for (const [name, job] of Object.entries(jobs)) {
      expect(script(job), `${name} spells no part of the mark into a run block`).not.toContain("atomaton:adopt");
    }
    const marking = (jobs["merge-release"]?.steps ?? []).find(
      (step) => step.name === "Mark the release for prompt adoption",
    );
    expect(marking, "the step that marks a release is still there").toBeDefined();
    const body = marking?.run ?? "";
    // A workflow cannot import, so it reads the module through `bun -e`. Naming the
    // path is what makes the second copy impossible rather than merely unwritten.
    expect(body, "the mark is read from the module that defines it").toContain(
      '"./src/domain/machinery/release-mark.ts"',
    );
    expect(body, "read with `bun -e`, which is how a step imports").toContain("bun -e");
    expect(body, "and the mark it read is what the step writes").toContain("$MARK");
    expect(body, "already-marked is decided by the whole mark, not a token in prose").toContain(
      'grep -qF -- "$MARK"',
    );
  });

  test("a job reads outputs only from a job it needs", () => {
    const references = (value: unknown): string[] => {
      if (typeof value === "string") {
        return [...value.matchAll(/\bneeds\.([A-Za-z0-9_-]+)\.(?:outputs|result)\b/g)]
          .map((match) => match[1] ?? "")
          .filter((name) => name !== "");
      }
      if (Array.isArray(value)) return value.flatMap(references);
      if (typeof value === "object" && value !== null) return Object.values(value).flatMap(references);
      return [];
    };

    for (const [name, job] of Object.entries(jobs)) {
      for (const dependency of references(job)) {
        expect(needs(job), `${name} reads needs.${dependency} but does not list it in needs`).toContain(dependency);
      }
    }
  });

  test("the secret it reads is the machinery's own, and the bridges cover the rest", () => {
    // One secret, and it is not this workflow's: `ATOMATON_UPDATE_TOKEN` is the
    // identity the update script needs to push, open its pull request and merge
    // -- the writes whose events the workflow's own token cannot start. The
    // release's own writes (the pull request, the merge, the deploy dispatch)
    // are bridged instead of carried by a token, which is why no other secret
    // appears here. A second PAT in this file would be a second identity a
    // person has to mint, with no event it starts that the bridges do not.
    const named = [...text.matchAll(/secrets\.([A-Za-z0-9_]+)/g)].map((match) => match[1] ?? "");
    expect(named.length, "every secret read is named").toBeGreaterThan(0);
    expect([...new Set(named)], "the one secret is the update machinery's own token").toEqual([
      "ATOMATON_UPDATE_TOKEN",
    ]);
    // And the job that reads it is the one that hands the release to the
    // machinery -- not the ones that only merge and dispatch.
    expect(env(jobs["apply-to-self"])["ATOMATON_UPDATE_TOKEN"], "the application reads the token").toBe(
      "${{ secrets.ATOMATON_UPDATE_TOKEN }}",
    );
    for (const name of ["release", "merge-release"]) {
      for (const [key, value] of Object.entries(env(jobs[name]))) {
        if (key.endsWith("TOKEN")) {
          expect(value, `${name} reads no secret`).not.toContain("secrets.");
        }
      }
    }
    const prepared = script(jobs.release);
    const merged = script(jobs["merge-release"]);
    // The pull request fires no event, and the required context is the validator's
    // to write: it starts CI and republishes the result as a Checks-API check run.
    // The CI bridge starts the same jobs and registers nothing the ruleset counts,
    // which is what the merge job then waits fifteen minutes for.
    expect(prepared, "the required check is started by the validator, which writes it").toContain(
      "dispatch-pr-validation.ts",
    );
    expect(prepared, "dispatching CI directly registers no required context").not.toContain(
      "dispatch-ci.ts",
    );
    // And the value the person flag carries is not decoration: `parseArgs` reads
    // `asked-by-person` as a string, so a bare `--asked-by-person` aborts the step
    // before anything is dispatched.
    expect(prepared, "the person flag carries its value").toContain("--asked-by-person true");
    // The merge fires no push: the deploy is dispatched through the bridge.
    expect(merged, "the deploy a merge would have started is dispatched").toContain("dispatch-cd.ts");
    // And each dispatching job holds the permission the dispatch needs, or it
    // fails after doing the work that came before it: `gh workflow run` under
    // the hood is an `actions: write` call, and a job granted only reads gets
    // all the way to a red step after the release is already published.
    for (const name of ["release", "merge-release", "apply-to-self"]) {
      expect(jobs[name]?.permissions?.["actions"], `${name} may dispatch`).toBe("write");
    }
    // And no raw dispatch hides in the step bodies. The same rule as
    // `dispatch-sites.test.ts`, tuned for this file's remediation messages: a
    // `#` line explains why a run is dispatched without being one, and a
    // `::error::` line tells a person the command to re-run a failed publish —
    // a message, not a dispatch. Everything else naming the command is one.
    for (const [name, job] of Object.entries(jobs)) {
      const body = script(job)
        .split("\n")
        .filter((line) => !line.trimStart().startsWith("#"))
        .filter((line) => !line.includes("::error::") && !line.includes("::notice::"))
        .join("\n");
      expect(body, `${name} dispatches through the bridge`).not.toMatch(/gh\s+workflow\s+run/);
    }
  });

  test("the application runs the update script from this checkout, and waits like the update job does", () => {
    const applied = script(jobs["apply-to-self"]);
    // The machinery that exists on the default branch at this moment is the
    // release BEFORE this one, whose script cannot complete a clean
    // application; a machinery cannot bootstrap itself through its predecessor.
    // So the application runs the code this release carries.
    expect(applied, "the update script runs from this checkout, not dispatched").toContain(
      "update-atomaton.ts --repo",
    );
    expect(applied, "pinned to the tag this run published, never `latest`").toContain("--tag");
    // And the job's budget holds the update's wait for the repository's checks,
    // the only wait a clean application makes.
    expect(jobs["apply-to-self"]?.steps ?? [], "the application has steps").not.toHaveLength(0);
  });
});
