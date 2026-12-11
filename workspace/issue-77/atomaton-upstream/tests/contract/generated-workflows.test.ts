import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import {
  SECRET_NAMES_VAR,
  SECRET_SLOT_PREFIX,
  SECRET_SLOTS,
} from "../../src/domain/delivery/declared-secrets.ts";
import { SCRIPTS_DIR } from "../../src/domain/machinery/machinery-layout.ts";
import { MODEL_CACHE_DIR } from "../../src/domain/machinery/model-cache.ts";
import { toolDefaults } from "../../src/domain/machinery/shipped-servers.ts";
import { buildAgentEnv } from "../../src/entrypoints/machinery/lib/agent-env.ts";
import { hermeticEnv } from "../../src/entrypoints/machinery/testing/harness.ts";
import { CHECK_JOB_NAME } from "../../src/domain/delivery/required-check.ts";
import { mainRuleset } from "../../src/domain/delivery/main-ruleset.ts";

/**
 * These tests read the workflows `bun run synth` writes, PARSE them, and check
 * invariants of the job and step graph: which job exists, what it waits for, what a
 * step is given, what it may reach, and the order steps run in.
 *
 * Nothing here matches a fragment of bash. A command line is the one thing YAML
 * keeps as text, so where a step hands a value to a script the test reads the
 * ARGUMENT (see `argument()` below) and asserts the value. How the shell around it
 * is quoted, spaced or wrapped is asserted nowhere, so reworking a step cannot fail
 * a test while a changed argument still does.
 */

type Step = {
  name?: string;
  id?: string;
  if?: string;
  uses?: string;
  with?: Record<string, unknown>;
  env?: Record<string, string>;
  run?: string;
  "continue-on-error"?: boolean;
};

type Job = {
  name?: string;
  if?: string;
  needs?: string[];
  "runs-on"?: unknown;
  "timeout-minutes"?: number;
  permissions?: Record<string, string>;
  env?: Record<string, string>;
  outputs?: Record<string, string>;
  strategy?: { "fail-fast"?: boolean; "max-parallel"?: number; [key: string]: unknown };
  with?: Record<string, unknown>;
  steps?: Step[];
};

type Workflow = {
  name?: string;
  "run-name"?: string;
  on?: Record<string, any>;
  concurrency?: { group?: string; "cancel-in-progress"?: boolean };
  permissions?: Record<string, string>;
  jobs?: Record<string, Job>;
};

const WORKFLOWS = "dist/.github/workflows";

function load(file: string): Workflow {
  return Bun.YAML.parse(readFileSync(`${WORKFLOWS}/${file}`, "utf8")) as Workflow;
}

function files(): string[] {
  return readdirSync(WORKFLOWS).filter((name) => name.endsWith(".yml")).sort();
}

function stepsIn(file: string, job: string): Step[] {
  return load(file).jobs?.[job]?.steps ?? [];
}

/** The one step with this name; a missing one fails naming what is missing. */
function step(steps: Step[], name: string): Step {
  const found = steps.find((candidate) => candidate.name === name);
  expect(found, `no step named "${name}"`).toBeDefined();
  return found as Step;
}

/** Where that step runs, so an ordering can be stated without an index literal. */
function at(steps: Step[], name: string): number {
  const index = steps.findIndex((candidate) => candidate.name === name);
  expect(index, `no step named "${name}"`).toBeGreaterThanOrEqual(0);
  return index;
}

/**
 * The values a step passes to a script under `flag`.
 *
 * `--number "${{ inputs.number }}"`, `--number='${{ inputs.number }}'` and a flag
 * whose value is wrapped onto the next line all read the same here. The assertion
 * is on the value; the shell around it is not this test's business.
 */
function flagValues(target: Step | undefined, flag: string): string[] {
  const escaped = flag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`${escaped}(?:=|\\s+)(?:"([^"]*)"|'([^']*)'|([^\\s"']+))`, "g");
  return [...(target?.run ?? "").matchAll(pattern)].map((match) => match[1] ?? match[2] ?? match[3] ?? "");
}

function argument(target: Step | undefined, flag: string): string | undefined {
  return flagValues(target, flag)[0];
}

/** Whether a step reads a value another step published, wherever it names it. */
function reads(target: Step | undefined, expression: string): boolean {
  const texts = [
    target?.run ?? "",
    target?.if ?? "",
    JSON.stringify(target?.env ?? {}),
    JSON.stringify(target?.with ?? ""),
  ];
  return texts.some((text) => text.includes(expression));
}

/** The deployed scripts a step runs, by the name the build put them under. */
function scriptsOf(target: Step | undefined): string[] {
  return [...(target?.run ?? "").matchAll(/([a-z0-9_-]+\.(?:ts|sh))/g)].map((match) => match[1] as string);
}

/**
 * The step's command with its shell comments removed.
 *
 * A generated step carries the reasoning that was written beside it, and that
 * prose names files a step does not open. Only what the shell runs is a read.
 */
function executed(target: Step | undefined): string {
  return (target?.run ?? "")
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("#"))
    .join("\n");
}

/** Every string a parsed workflow holds, so a scan follows the structure rather than the layout. */
function stringsIn(node: unknown): string[] {
  if (typeof node === "string") {
    return [
      node
        .split("\n")
        .filter((line) => !line.trimStart().startsWith("#"))
        .join("\n"),
    ];
  }
  if (Array.isArray(node)) return node.flatMap(stringsIn);
  if (node && typeof node === "object") return Object.values(node).flatMap(stringsIn);
  return [];
}

/** Every `env:` value in a parsed workflow, with where it sits. */
function envValues(node: unknown, where = "workflow"): { where: string; value: string }[] {
  const found: { where: string; value: string }[] = [];
  if (Array.isArray(node)) {
    node.forEach((entry, index) => found.push(...envValues(entry, `${where}[${index}]`)));
    return found;
  }
  if (!node || typeof node !== "object") return found;
  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    if (key === "env" && value && typeof value === "object" && !Array.isArray(value)) {
      for (const [name, entry] of Object.entries(value as Record<string, unknown>)) {
        found.push({ where: `${where}.env.${name}`, value: String(entry) });
      }
      continue;
    }
    found.push(...envValues(value, `${where}.${key}`));
  }
  return found;
}

describe("generated workflows", () => {
  /**
   * The model cache has to be the same directory in places that cannot see each
   * other: the input `actions/cache` keeps, and the cache root the tool servers are
   * given. A disagreement is silent — the weights download again every run, or fail
   * to and reranking falls back to an order that looks like a good answer.
   *
   * `MODEL_CACHE_DIR` is imported rather than typed out here, so this test cannot
   * agree with a stale copy of the name.
   */
  test("the reranker cache lies inside the cache root the tool servers are given", () => {
    const steps = stepsIn("atomaton-runner.yml", "run");
    const cachedPath = String(step(steps, "Cache the reranker model").with?.path ?? "");
    expect(cachedPath, "the cached path names the shared directory").toContain(MODEL_CACHE_DIR);
    // An action input is not a shell: `${RUNNER_TEMP}` there is a directory of that
    // literal name, and the cache would keep an empty one.
    expect(cachedPath, "an action input cannot read a shell variable").not.toContain("${RUNNER_TEMP}");
    expect(cachedPath, "it reads the runner context instead").toContain("${{ runner.temp }}");

    const cacheRoot = (argument(step(steps, "Run agent"), "--tool-cache") ?? "").replace(
      "${RUNNER_TEMP}",
      "${{ runner.temp }}",
    );
    expect(cacheRoot, "the cache root the servers are told to use").toBeTruthy();
    expect(
      cachedPath.startsWith(cacheRoot),
      `the cached path ${cachedPath} must lie inside the servers' ${cacheRoot}`,
    ).toBe(true);
  });

  /**
   * One trigger, one job, one group per watched node.
   *
   * The watch learns its node from the watched run's title, because a
   * `workflow_run` event carries no inputs — so the triggers and the titles are the
   * only channel, and every workflow whose completion can leave a turn unreported
   * has to be in the list. A comment on a pull request takes no turn, so its title
   * must not read as a node; that run dispatches validation and a `#N` title would
   * draw a "run ended without reporting" notice while validation was still to come.
   */
  test("one watched run's completion wakes one watch, grouped by its node", () => {
    const watch = load("atomaton-run-watch.yml");
    expect(watch.on?.workflow_run?.workflows, "every run whose ending a watch reconciles").toEqual([
      "Atomaton Runner",
      "Atomaton Entry",
      "Atomaton Manual Comment",
    ]);
    expect(watch.on?.workflow_run?.types).toEqual(["completed"]);
    expect(watch.on?.schedule, "the scheduled sweep is gone; heal-on-read covers what it did").toBeUndefined();
    expect(Object.keys(watch.jobs ?? {}), "one job, no sweep half").toEqual(["watch"]);
    expect(watch.concurrency?.group, "two watches of one node serialize").toContain(
      "github.event.workflow_run.display_title",
    );
    expect(watch.concurrency?.group, "and the event keeps a run-less trigger off a node's group").toContain(
      "github.event_name",
    );
    expect(watch.concurrency?.["cancel-in-progress"]).toBe(false);

    expect(load("atomaton-entry.yml")["run-name"], "an entry run is named after its node").toBe(
      "#${{ github.event.issue.number }}",
    );
    const manual = load("atomaton-manual-comment.yml")["run-name"] ?? "";
    expect(manual, "a comment on a pull request is not a node").toContain(
      "github.event.issue.pull_request == null",
    );
    expect(manual, "and anything else is").toContain("format('#{0}', github.event.issue.number)");
  });

  /** A recover command has to reach the runner as a session mode, and one that cannot be read has to say so. */
  test("the manual comment routes a recover command and reports one it cannot read", () => {
    const manual = load("atomaton-manual-comment.yml");
    expect(manual.jobs?.parse?.outputs?.session_mode, "the parse publishes the mode").toBe(
      "${{ steps.command.outputs.session_mode }}",
    );
    expect(manual.jobs?.run?.with?.session_mode, "and the runner is started with it").toBe(
      "${{ needs.parse.outputs.session_mode }}",
    );
    step(stepsIn("atomaton-manual-comment.yml", "parse"), "Report invalid slash command");

    const runner = load("atomaton-runner.yml");
    expect(runner.on?.workflow_call?.inputs?.session_mode, "the runner declares the input it is handed").toBeDefined();
    const restore = step(stepsIn("atomaton-runner.yml", "run"), "Restore agent session from atomaton-data");
    expect(argument(restore, "--session-mode"), "and the restore is given the mode the dispatch named").toBe(
      "${{ inputs.session_mode }}",
    );
  });

  /**
   * The "CI is running" notice does not belong to the workflow that hands a command
   * to validation: validation reuses a CI run that already finished, so the most
   * common case promised a wait that was already over. It lives in the script that
   * knows whether CI actually runs.
   */
  test("the manual comment promises nothing validation will decide", () => {
    const manual = load("atomaton-manual-comment.yml");
    const all = Object.values(manual.jobs ?? {}).flatMap((job) => job.steps ?? []);
    expect(
      all.find((candidate) => candidate.name === "Say the run is waiting for CI"),
      "the waiting notice is gone",
    ).toBeUndefined();
    expect(
      all.some((candidate) => scriptsOf(candidate).includes("notify_unattended.ts")),
      "and nothing hands a person the removed answer",
    ).toBe(false);
  });

  /**
   * Every notice a script posts states whether the next run should read it.
   *
   * What is required is a DECISION: `exclude` for a notice addressed to a person,
   * `include` for something the agent has to read. The bug is a comment with no tag
   * at all, because that is included by omission — nobody chose it. An untagged
   * notice joins the next run's context, and the cost is measured: three failed runs
   * left a 425-message session, and the fourth spent 348k prompt tokens and then
   * abandoned its instructions.
   *
   * A turn comment satisfies this by calling `turnCommentBody` / `turnHeader`, which
   * write the tag from the `audience` argument — the decision is still made at the
   * call site, as a word rather than as a tag.
   *
   * This reads the scripts rather than the generated YAML, because a notice written
   * into a script is invisible to the workflow it runs from.
   */
  test("every script that posts a comment says whether the agent should read it", () => {
    const dir = "src/entrypoints/machinery";
    const scripts = readdirSync(dir).filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts"));

    // `post-result-comment.ts` is the one comment that IS the agent's own output.
    const exempt = new Set(["post-result-comment.ts"]);

    const DECIDES_INCLUSION =
      /LLM_CONTEXT_TAG\.write\("(include|exclude)"\)|withLLMContext\(\s*"(include|exclude)"|(turnCommentBody|turnHeader)\(\{/;

    const posters: string[] = [];
    for (const file of scripts) {
      if (exempt.has(file)) continue;
      const source = readFileSync(`${dir}/${file}`, "utf8");
      // Whitespace-normalised, because these calls are written both on one line and
      // across five.
      const flat = source.replace(/\s+/g, " ");
      // A close carries a comment too: `issue close --comment` writes a body the next
      // run reads just as much as a `comment` call does.
      if (!/gh\( ?"issue", ?"(comment|close)"/.test(flat)) continue;
      posters.push(file);
      expect(
        DECIDES_INCLUSION.test(source),
        `${file} posts a comment with no llm-context tag, so it joins the next run's ` +
          "context because nobody said otherwise. Write exclude for a notice addressed " +
          "to a person, or include for something the agent has to read — or, for a comment " +
          "that ends the turn, call turnCommentBody/turnHeader, which write the tag from " +
          "`audience` and the ending from `ended`",
      ).toBe(true);
    }

    expect(posters.length, "scripts that post a comment").toBeGreaterThan(0);
  });

  /**
   * The same rule for a notice posted from a step's own command rather than from a
   * script: it states whether the next run should read it.
   *
   * Both halves matter, because notices keep moving between the two. A step that
   * posts with no tag leaves the choice to the default, and the default is that the
   * next run carries the notice — the failure warning, the loop-limit notice and the
   * limit-reached notice all did, and a run that keeps appending notices to its own
   * context is a run that fails faster each time.
   *
   * The tag is a value here, not a shell shape: the assertion is that the step names
   * one, not how the `gh` call around it is written.
   */
  test("every step that posts a comment inline tags it for the next run", () => {
    const POSTS = /gh issue comment|issue close --comment/;
    const posters: string[] = [];
    for (const file of files()) {
      for (const [job, definition] of Object.entries(load(file).jobs ?? {})) {
        for (const candidate of definition.steps ?? []) {
          const run = executed(candidate);
          if (!POSTS.test(run)) continue;
          posters.push(`${file}:${job}: ${candidate.name ?? "?"}`);
          expect(
            run,
            `${file}:${job}: "${candidate.name}" posts a comment with no llm-context tag, so it joins the ` +
              "next run's context because nobody said otherwise. Write llm-context=exclude for a notice " +
              "addressed to a person, or llm-context=include for something the agent has to read",
          ).toContain("llm-context=");
        }
      }
    }
    // A floor, not a census: zero would mean the filter stopped matching anything.
    expect(posters.length, "steps that post a comment inline").toBeGreaterThan(0);
  });

  /**
   * One step writes a run's ending, in every shape the agent step can leave.
   *
   * It has to run on `always()`, because GitHub ANDs `success()` into any `if:` that
   * does not say otherwise and a dead steps loop is exactly the ending worth
   * reporting. It names the two outcomes it posts for, because `cancelled` is a
   * person's decision and `skipped` is a death the watch covers. It keeps the gates
   * the claim was taken under, because a run that never took the turn owes the
   * thread nothing. And it is given the step's own outcome and whose failure it was,
   * which is what lets the script tell a crash from a soft stop.
   */
  test("one step posts a run's ending, whatever the agent's step did", () => {
    const steps = stepsIn("atomaton-runner.yml", "run");
    expect(steps.filter((candidate) => candidate.id === "post-result"), "one writer of a run's ending").toHaveLength(1);

    const post = step(steps, "Post result comment");
    const condition = post.if ?? "";
    expect(condition, "a step that died leaves success() false, so this must override it").toContain("always()");
    expect(condition, "the run's own failure is a shape that must be reported").toContain(
      "steps.finish.outcome == 'failure'",
    );
    expect(condition, "and its success still is").toContain("steps.finish.outcome == 'success'");
    for (const excluded of ["'cancelled'", "'skipped'"]) {
      expect(condition, `no ending is posted for a step that was ${excluded}`).not.toContain(excluded);
    }
    expect(condition, "a run that never took the turn owes the thread nothing").toContain(
      "steps.claim.outputs.claimed == 'true'",
    );
    expect(condition, "the gate the claim was taken under stays with it").toContain(
      "steps.context.outputs.new_event_count != '0'",
    );

    expect(argument(post, "--outcome"), "the step's own outcome tells a crash from a soft stop").toBe(
      "${{ steps.finish.outcome }}",
    );
    expect(argument(post, "--atoma-failed"), "and whose the failure was decides the run's colour").toBe(
      "${{ steps.finish.outputs.atoma_failed }}",
    );
  });

  /**
   * Who a run may call is read where there is a token, and reaches the checks as a
   * file.
   *
   * `check-ending` is called from "Run agent", a step that carries no credentials on
   * purpose, so reading the participants there returned nothing and the only
   * callable login was the owner — the rule stopped existing for everybody else,
   * with nothing failing.
   */
  test("who a run may call is read in the one step that holds the token", () => {
    const steps = stepsIn("atomaton-runner.yml", "run");
    const read = step(steps, "Read who this run may call");
    expect(read.env?.GH_TOKEN, "the step that reads the participants holds the token").toBe(
      "${{ github.token }}",
    );
    expect(scriptsOf(read), "and writes them where the rest of the run can read them").toContain("read-callees.ts");

    const agent = step(steps, "Run agent");
    expect(
      agent.env?.GH_TOKEN,
      "the agent's step keeps no credentials: its bash lives for the whole run",
    ).toBeUndefined();
    expect(scriptsOf(agent), "the step runs the decision").toContain("decide-reask.ts");
    expect(scriptsOf(agent), "and not the ending check, which needs the file this step cannot have").not.toContain(
      "check-ending.ts",
    );

    for (const name of ["Tell the run who it may call", "Post result comment"]) {
      expect(argument(step(steps, name), "--people-file"), `${name} reads the same list`).toBeTruthy();
    }
  });

  /**
   * The second turn is launched by a script, which builds the argv and the tool
   * servers' environment out of its own process. Every name the first turn's step
   * carries has to be on the step that asks again, or the second turn is a different
   * run: an empty `AGENT` sends `--agent-def` at a file named `.md`, and an empty
   * `NUMBER` leaves every server unable to name its node.
   *
   * Stated as "the asking step carries what the agent step carries" rather than as a
   * list, because a name added to the first turn's env is exactly the one nobody
   * would think to add twice.
   */
  test("the step that asks again carries the first turn's environment", () => {
    const steps = stepsIn("atomaton-runner.yml", "run");
    const agent = step(steps, "Run agent");
    const ask = step(steps, "Ask the run for one more turn");
    const first = Object.keys(agent.env ?? {});
    expect(first.length, "the first turn's step declares an environment at all").toBeGreaterThan(0);
    expect(
      first.filter((name) => !Object.keys(ask.env ?? {}).includes(name)),
      "these reach the first turn's process and not the second's",
    ).toEqual([]);
    expect(ask.env?.GH_TOKEN, "only the second turn can write the credentials file atoma reads").toBe(
      "${{ github.token }}",
    );
    expect(agent.env?.GH_TOKEN, "and the first turn still must not hold it").toBeUndefined();
  });

  /**
   * One first turn, one re-ask, one ending — in that order, and the ending reads the
   * LAST turn's exit code.
   *
   * The first turn's ending is not the run's when a second turn was asked for, so
   * the code the ending step judges is the re-ask's, which publishes one whether or
   * not it asked. The step that holds it keeps no credential, and atoma is spawned
   * once from the first turn's step: a launch captured into a variable takes its
   * stdout, which is empty by design, so a green run would read as an empty code.
   */
  test("the turn, the re-ask and the ending are one ordered chain", () => {
    const steps = stepsIn("atomaton-runner.yml", "run");
    const agent = at(steps, "Run agent");
    const again = at(steps, "Ask the run for one more turn");
    const finish = at(steps, "Write the turn's ending");
    expect(agent, "the re-ask follows the turn it continues").toBeLessThan(again);
    expect(again, "and the ending is read after both turns").toBeLessThan(finish);

    expect(
      scriptsOf(steps[agent]).filter((name) => name === "launch-atoma.ts"),
      "the first turn launches atoma once, through the one launch script",
    ).toHaveLength(1);
    expect(scriptsOf(steps[again]), "the second turn belongs to the script that can write its credentials").toContain(
      "ask-again.ts",
    );
    expect(
      reads(steps[finish], "steps.reask.outputs.exit_code"),
      "the exit code the ending judges is the re-ask's, not the first turn's",
    ).toBe(true);
    expect(steps[finish]?.env, "and the ending is read with no credential in the step").toBeUndefined();
  });

  /**
   * A failure the run managed to report must not also turn the run red.
   *
   * `continue-on-error` leaves the failure in the step's `outcome` while the
   * conclusion goes success, so the steps that report it still run and the colour is
   * decided by the notice's own exit code. Without it, a failure already written
   * onto the thread filed a second red run — the same news twice, drowning the runs
   * whose red is their only signal.
   */
  test("an agent failure the run reported does not have to turn the run red", () => {
    const steps = stepsIn("atomaton-runner.yml", "run");
    for (const name of ["Run agent", "Write the turn's ending"]) {
      expect(
        step(steps, name)["continue-on-error"],
        `a failure in "${name}" must reach the step that decides the colour, not stop the job red`,
      ).toBe(true);
    }
  });

  /**
   * A stop has to cross a boundary nothing else does: the person deciding is outside
   * the job, atoma is inside it and busy. The watcher has to be looking before there
   * is anything to stop, and atoma has to be told the same path it writes.
   */
  test("the stop watcher looks before the agent starts, at the same file", () => {
    const steps = stepsIn("atomaton-runner.yml", "run");
    expect(
      at(steps, "Watch for a stop request"),
      "a stop typed while the agent is already running would otherwise never be looked for",
    ).toBeLessThan(at(steps, "Run agent"));
    const watched = argument(step(steps, "Watch for a stop request"), "--stop-file");
    expect(watched, "the watcher writes a stop file").toBeTruthy();
    expect(argument(step(steps, "Run agent"), "--stop-file"), "and atoma is told the same one").toBe(watched);
  });

  /**
   * A `pr` run has to end up on the pull request's head branch, or its tools have
   * nothing to push to.
   *
   * `actions/checkout` checks `refs/pull/N/head` out DETACHED, so `git rev-parse
   * --abbrev-ref HEAD` answers `HEAD`; the step that used to sit here wrote exactly
   * that into `BRANCH`, and `commit_and_push` died on `fatal: invalid refspec '(HEAD
   * detached at pull/802/head)'`. So the branch is asked for from the pull request,
   * fed into the checkout by its own output, and never taken from git.
   */
  test("a pr run is put on the pull request's head branch", () => {
    const steps = stepsIn("atomaton-runner.yml", "run");
    const resolve = step(steps, "Resolve the pull request's head branch");
    expect(resolve.if, "an issue run's branch is decided by its own step").toBe("inputs.type == 'pr'");
    expect(scriptsOf(resolve), "the head branch is asked for, not read off git").toContain("resolve-pr-branch.ts");
    expect(argument(resolve, "--number"), "from the pull request this run is about").toBe("${{ inputs.number }}");
    expect(resolve.env, "the credential the neighbouring steps already carry, and no other").toEqual({
      GH_TOKEN: "${{ github.token }}",
    });

    const checkout = step(steps, "Check out the pull request's head branch");
    expect(checkout.if).toBe("inputs.type == 'pr'");
    expect(checkout.env?.BRANCH_NAME, "fed by the resolution, and unset means stay detached").toContain(
      "steps.pr-branch.outputs.branch",
    );
    expect(at(steps, "Resolve the pull request's head branch")).toBeLessThan(
      at(steps, "Check out the pull request's head branch"),
    );
    expect(at(steps, "Check out the pull request's head branch"), "before any tool reads BRANCH").toBeLessThan(
      at(steps, "Run agent"),
    );

    for (const candidate of steps) {
      expect(
        executed(candidate),
        `${candidate.name} must not take BRANCH from git's description of a detached HEAD`,
      ).not.toContain("rev-parse --abbrev-ref HEAD");
    }
  });

  /**
   * A run may resume a branch but never create one: a run that only reports or
   * closes something would otherwise leave a branch behind, which is how the
   * repository accumulated 72 of them. Creation belongs to the first commit.
   */
  test("the runner resumes a branch and never creates one", () => {
    for (const file of files()) {
      for (const [jobName, job] of Object.entries(load(file).jobs ?? {})) {
        for (const candidate of job.steps ?? []) {
          expect(
            executed(candidate),
            `${file}:${jobName}: ${candidate.name} must not create a branch`,
          ).not.toMatch(/git (checkout|switch)\s+-[bc]\b/);
        }
      }
    }
  });

  /**
   * Atoma spawns a `before_tool` hook as a program, so a repository committed from a
   * filesystem without a POSIX exec bit records it as non-executable — and the hook
   * is fail-closed, so losing the bit disables the tool rather than degrading it.
   */
  test("tool hooks are executable before the agent runs", () => {
    const steps = stepsIn("atomaton-runner.yml", "run");
    expect(at(steps, "Make tool hooks executable"), "hooks must be executable before a tool is called").toBeLessThan(
      at(steps, "Run agent"),
    );
  });

  /**
   * The deliverable's own consistency is checked on every validation run, and three
   * properties each are a way for the check to be present and useless.
   *
   * It must be unconditional: an `if:` would put our own integrity check under an
   * adopter's `checks.pull_request_runs.commands`. It must read the PULL REQUEST's
   * tree — this job runs on the default branch, so validating the first checkout
   * would pass every time by construction. And the verdict must reach the script
   * that acts on it: an absent report is "we did not check", which must never look
   * like "there was nothing wrong".
   */
  test("every validation run checks the deliverable the pull request would merge", () => {
    const steps = stepsIn("atomaton-validate-pr.yml", "validate");
    const head = steps.find(
      (candidate) => candidate.uses?.startsWith("actions/checkout@") && candidate.with?.path !== undefined,
    );
    expect(head, "the pull request's own tree is checked out as data").toBeDefined();
    expect(String(head?.with?.ref), "and it is the branch the command named").toContain("inputs.branch");

    const check = steps.find((candidate) => scriptsOf(candidate).includes("validate-deliverable.ts"));
    expect(check, "no step runs validate-deliverable.ts").toBeDefined();
    expect(check?.if, "the deliverable check must not be conditional").toBeUndefined();
    expect(argument(check, "--root"), "the check reads the tree the checkout brought").toBe(
      String(head?.with?.path),
    );

    const validate = steps.find((candidate) => scriptsOf(candidate).includes("validate-pull-request.ts"));
    expect(argument(validate, "--deliverable-report"), "the verdict never reaches the script that acts on it").toBe(
      "${RUNNER_TEMP}/atomaton-deliverable-problems.txt",
    );
    expect(argument(validate, "--head-tree"), "the marker scan reads the pull request's tree too").toBe(
      String(head?.with?.path),
    );
  });

  /**
   * A check that could not be performed is a verdict, not a dead job (#1185).
   *
   * The job dying on it is what the reporter measured: the reason went to the log, nothing
   * was written on the pull request — no check, no comment — and a person's `/reviewer`
   * stayed there looking like a request still waiting for its turn. So the reason travels to
   * the script that acts on it, and the step fails only when there is no reason at all:
   * "the check did not happen" is an answer once it can say why, and an answer nobody can act
   * on when it cannot.
   */
  test("the reason a deliverable could not be checked reaches the verdict script", () => {
    const steps = stepsIn("atomaton-validate-pr.yml", "validate");
    const check = steps.find((candidate) => scriptsOf(candidate).includes("validate-deliverable.ts"));
    const validate = steps.find((candidate) => scriptsOf(candidate).includes("validate-pull-request.ts"));
    expect(check, "no step runs validate-deliverable.ts").toBeDefined();

    const reason = "${RUNNER_TEMP}/atomaton-deliverable-cannot-check.txt";
    expect(argument(check, "--cannot-check"), "the check writes down why it could not").toBe(reason);
    expect(argument(validate, "--cannot-check"), "and the verdict reads it").toBe(reason);

    // The step still fails when the script exited saying the check did not happen and wrote
    // no reason: that is a broken job rather than a verdict, and there is nothing to say.
    expect(executed(check), "a reason that was written must not kill the job").toContain(
      `[ ! -s "${reason}" ]`,
    );
    expect(executed(check), "and no reason at all still fails it").toContain("exit 1");
  });

  /**
   * The two states with an empty conclusion are not the same absence.
   *
   * `no-conclusion` is a run that never finished, and the workflow hands the node to a person
   * for it. `deliverable-unchecked` is CI that was never asked for — the verdict script says
   * so on the thread itself — and the hand-back's sentence ("the checks this wait was for
   * never concluded") would be about the wrong thing.
   */
  test("the no-conclusion hand-back is not run for a check that was never performed", () => {
    const steps = stepsIn("atomaton-validate-pr.yml", "validate");
    const handBack = steps.find((candidate) => scriptsOf(candidate).includes("expire-checks-wait.ts"));
    expect(handBack, "no step hands back a wait that never concluded").toBeDefined();
    expect(handBack?.if, "the verdict says which absence it is").toContain(
      "steps.validate.outputs.cannot_check != 'true'",
    );
  });

  /**
   * A person's command names the agent it wants, and validation reads that name from
   * the pull request's THREAD rather than its body alone.
   *
   * The body carries a `/<agent>` line too, and it is a different request: a person
   * commenting `/reviewer` on a pull request whose body says `/engineer` asked for
   * the reviewer. The body is the oldest entry in its own thread, so reading the
   * thread newest-first lets the person's later comment win.
   */
  test("validation takes the agent's name from the thread, not the body", () => {
    const validate = stepsIn("atomaton-validate-pr.yml", "validate").find((candidate) =>
      scriptsOf(candidate).includes("validate-pull-request.ts"),
    );
    expect(validate, "the step that dispatches the result").toBeDefined();
    expect(argument(validate, "--number"), "the script reads the thread itself, so it is given the number").toBe(
      "${{ inputs.number }}",
    );
    expect(argument(validate, "--def-dir"), "and the definitions to resolve a name against").toBeTruthy();
  });

  /**
   * The validation workflow ends at the dispatch. Nothing tells a person that
   * validation finished without starting an agent — that answer was removed with the
   * step that gated it, and a regression that brings either back must fail here
   * rather than on a live thread. What a person is told about a failure is the brief
   * the script posts, which is the script's, not a step's.
   */
  test("no step tells a person that validation finished without starting an agent", () => {
    const steps = stepsIn("atomaton-validate-pr.yml", "validate");
    expect(steps.find((candidate) => candidate.name === "Tell a person nobody was dispatched")).toBeUndefined();
    expect(steps.some((candidate) => scriptsOf(candidate).includes("notify_unattended.ts"))).toBe(false);
    expect(steps.some((candidate) => (candidate.if ?? "").includes("unattended"))).toBe(false);
  });

  /**
   * A green verdict with nobody to start hands the pull request to a person, and the
   * label says so (#821).
   *
   * Two conditions gate the label write, and both are read off the verdict rather
   * than re-derived in bash: nobody was dispatched (`next_agent` empty), and the
   * script's own answer was green-with-no-agent-on-a-free-or-parked-thread
   * (`hand_to_person`). The second is where red is excluded — and red has to be
   * excluded, because `manage-turn-labels --phase with-person` runs the hand-off
   * check (#632), which dispatches a validation for a required check failing on the
   * head. On red that is every time, and that validation's verdict lands back here:
   * a loop with CI at the bottom of it.
   */
  test("a green verdict with nobody dispatched moves the turn labels to a person", () => {
    const steps = stepsIn("atomaton-validate-pr.yml", "validate");
    const label = steps.find((candidate) => scriptsOf(candidate).includes("manage-turn-labels.ts"));
    expect(label, "no step moves the turn labels on a validation verdict").toBeDefined();
    expect(argument(label, "--phase"), "the turn goes to a person").toBe("with-person");
    expect(argument(label, "--number"), "on the pull request this verdict judged").toBe("${NUMBER}");
    expect(label?.env?.NUMBER, "which is the number the validation was dispatched for").toBe(
      "${{ inputs.number }}",
    );
    // The anchor (#1043): without `--ask` the shared handover judgment never runs, so the
    // label move could not see a person's `/reviewer` written while the dispatch step was
    // deciding, or a parallel validation claiming the same ask — and `waiting-for-person`
    // landed under a run already going. The ask is the comment this validation was started
    // for; the run id is this workflow run's own, the other half of the claim identity.
    expect(argument(label, "--ask"), "the judgment gets the turn's identity").toBe("${ASK}");
    expect(label?.env?.ASK, "which is the ask this validation was started for").toBe("${{ inputs.ask }}");
    expect(argument(label, "--run-id"), "and the run that made this move").toBe("${RUN_ID}");
    expect(label?.env?.RUN_ID).toBe("${{ github.run_id }}");
    expect(reads(label, "steps.validate.outputs.hand_to_person"), "only a verdict that says so").toBe(true);
    expect(label?.if, "and only when the verdict dispatched nobody").toContain(
      "steps.validate.outputs.next_agent",
    );
    // The two are complements: the dispatch step runs exactly where this one does not.
    const dispatch = steps.find((candidate) => candidate.name === "Dispatch the agent the result calls for");
    expect(dispatch?.if, "the dispatch is the other half of the same pair").toContain(
      "steps.validate.outputs.next_agent",
    );
    expect(at(steps, "Dispatch the agent the result calls for")).toBeLessThan(
      at(steps, String(label?.name)),
    );
  });

  /**
   * The dispatch a green verdict makes names the request it answers, and cannot name none
   * (#1230).
   *
   * The `--ask` it used to carry came from `inputs.ask` — what STARTED the validation —
   * which is empty whenever a merge, a `commit_and_push` push, or a pull request whose
   * own body names the reviewer armed it. An empty ask was a silent refusal downstream:
   * green CI, no reviewer, and no comment anywhere saying why. The identity comes from
   * the verdict now, which read it off the pull request's own thread — a comment by id,
   * or the body — and a verdict that names no agent runs no dispatch step at all.
   */
  test("the verdict's dispatch names the request it answers (#1230)", () => {
    const steps = stepsIn("atomaton-validate-pr.yml", "validate");
    const dispatch = step(steps, "Dispatch the agent the result calls for");

    expect(argument(dispatch, "--claim-kind"), "the carrier comes from the verdict").toBe("${CLAIM_KIND}");
    expect(argument(dispatch, "--claim-id"), "and so does the comment's id").toBe("${CLAIM_ID}");
    expect(dispatch.env?.CLAIM_KIND, "a comment's id, or the body").toBe(
      "${{ steps.validate.outputs.next_claim_kind }}",
    );
    expect(dispatch.env?.CLAIM_ID).toBe("${{ steps.validate.outputs.next_claim_id }}");
    // The old pair, and the state it allowed — "answers a request" with no request named.
    expect(dispatch.run).not.toContain("--answers-request");
    expect(dispatch.run, "the workflow's own input is not what the run claims").not.toMatch(/--ask[\s=]/);
    // `inputs.ask` is still the take-down's and the label anchor's identity, which is a
    // different fact about a different question: what STARTED this validation.
    const label = step(steps, "Move the turn labels: a green verdict with nobody to start hands the pull request to a person");
    expect(argument(label, "--ask")).toBe("${ASK}");
  });

  /**
   * Everything a tool server reads from the environment is passed to the agent.
   *
   * `sudo` resets the environment, so the step enumerates what to pass and the list
   * used to be assembled from the step's own `env:` block rather than from what the
   * servers read: `GITHUB_REPOSITORY` was missing, which makes every
   * `search_remote_code` call answer "there is no repository to search" and stops
   * `request_close_issue` outright. Both mistakes are invisible until an agent runs.
   *
   * The servers inherit atoma's environment, so "passed to atoma" is the same
   * question as "reachable by a server".
   */
  test("every environment variable a tool server reads is passed to the agent", () => {
    const roots = ["src/entrypoints/tools", "src/adapters", "src/domain", "src/shared"];
    const sources: string[] = [];
    const walk = (directory: string): void => {
      for (const entry of readdirSync(directory, { withFileTypes: true })) {
        const path = join(directory, entry.name);
        if (entry.isDirectory()) walk(path);
        else if (entry.name.endsWith(".ts") && !entry.name.endsWith(".test.ts")) sources.push(path);
      }
    };
    for (const root of roots) walk(root);
    expect(sources.length, "the walk found no sources").toBeGreaterThan(20);

    const read = new Set<string>();
    for (const file of sources) {
      const source = readFileSync(file, "utf8");
      for (const match of source.matchAll(/process\.env\.([A-Za-z_][A-Za-z0-9_]*)/g)) read.add(match[1]!);
      for (const match of source.matchAll(/process\.env\["([A-Za-z_][A-Za-z0-9_]*)"\]/g)) read.add(match[1]!);
    }
    expect(read.size, "no environment reads found, so this test checks nothing").toBeGreaterThan(3);

    /**
     * Names a server may read that the runner deliberately does not set.
     *
     * Each needs a reason, because the default for anything a server reads is that
     * it must be passed — an entry here is a claim that the code works without it.
     */
    const NOT_PASSED = new Map([
      [
        // A credential, and the one name on this list that is deliberate twice over.
        // The agent step keeps credentials out of its own environment on purpose —
        // its bash lives for the whole run, and anything there is readable from
        // `/proc` by every tool server — so GH_TOKEN travels by the credentials file
        // atoma reads before it starts a server, and the servers that hold it get it
        // through their `env:` entries.
        "GH_TOKEN",
        "the run's own token; it reaches servers through the credentials file and their `env:` entries, never the agent step's environment",
      ],
      ["ATOMATON_DISPATCH_WORKFLOW", "an override nothing sets; the reader has a default"],
      [
        // A test seam, and the one variable whose absence in a run is the point. Set,
        // it sends every `gh` call to a fake; that is what a test wants and what a run
        // must never have.
        "ATOMATON_FAKE_GH",
        "the fake-gh seam; a run must never have it set, so it is deliberately not carried",
      ],
    ]);

    // The environment a server sees is what `buildAgentEnv` produces — the generated
    // YAML no longer spells the list, the lib does.
    const entries = buildAgentEnv(
      {
        ...Object.fromEntries(
          [...read].filter((name) => !NOT_PASSED.has(name)).map((name) => [name, `value-of-${name}`]),
        ),
        HOME: "/home/runner",
        PATH: "/usr/bin",
        AGENT: "engineer",
        ATOMATON_MACHINERY_ROOT: "/machinery",
        ATOMATON_UNTRUSTED_USER: "atomaton-untrusted",
        GITHUB_REPOSITORY: "o/r",
        GITHUB_RUN_ID: "123",
        ATOMATON_OPS_LOG: "/run/atomaton_ops.log",
        GITHUB_SERVER_URL: "https://github.com",
        OPENAI_BASE_URL_IN: "",
        ATOMA_PROVIDER_IN: "",
      },
      { toolCache: "/cache", runDir: "/run" },
    );
    const passed = new Set(entries.map((entry) => entry.slice(0, entry.indexOf("="))));

    for (const name of [...read].sort()) {
      if (NOT_PASSED.has(name)) continue;
      expect(
        passed.has(name),
        `a tool server reads ${name} and the agent environment does not carry it. ` +
          `sudo resets the environment, so it arrives as unset — add it to buildAgentEnv, ` +
          `or to NOT_PASSED in this test with the reason it is safe to omit.`,
      ).toBe(true);
    }

    // And the generated step hands the lib its inputs: the tool cache and the run
    // directory the entries are built from are the constants the ACLs and the cache
    // action use.
    const agent = step(stepsIn("atomaton-runner.yml", "run"), "Run agent");
    expect(scriptsOf(agent), "the step calls the environment builder").toContain("launch-atoma.ts");
    expect(argument(agent, "--tool-cache"), "and passes it the tool cache the ACLs grant").toBeTruthy();
    expect(argument(agent, "--run-dir"), "and the run directory the tools write to").toBeTruthy();
  });

  /**
   * The drop to the second uid carries the server's environment across by spelling
   * it: `sudo -E` is ignored on the runner (measured, #777), and the `-E` the wrapper
   * used to lean on was both the whole transport and invisible to the preflight,
   * which checked the same command's exit status.
   *
   * Two pieces to hold together: the runner has to hand atoma an empty
   * `ATOMATON_UNTRUSTED_USER` never again -- the name reaches `buildAgentEnv` from the
   * step's own `env:`, spelled from the constant rather than looked up -- and the
   * carry preflight has to see what the grant does with a VALUE, which is the one
   * thing an exit status cannot report (`sudo -E` there warns and exits 0).
   */
  test("the untrusted drop carries the environment by name and the preflight checks the carry", () => {
    const steps = stepsIn("atomaton-runner.yml", "run");
    const agent = executed(step(steps, "Run agent"));
    // The carry check asks for the value, not an exit code: a pass that arrives
    // empty means the grant dropped the entry, which is the failure that strips
    // every wrapped server of the names its own env: block declares.
    expect(agent, "the preflight asserts the value arrives").toContain("ATOMATON_PREFLIGHT_CARRY");
    expect(agent, "and names the drop of what arrived as the failure").toContain(
      "did not carry an explicit environment entry across",
    );
    // No `-E` anywhere in the drop: it is ignored with a warning and would pass it.
    expect(agent, "the runner's own preflight does not lean on sudo -E").not.toMatch(
      /sudo -n -E/,
    );
    // The wrapper's transport is entries spelled on argv; nothing reaches the
    // wrapper's exec through `-E` either.
    const wrapper = readFileSync("dist/.github/atomaton-runtime/tools/run_as_untrusted.sh", "utf8");
    expect(wrapper, "the wrapper execs sudo with the entries on the command").toMatch(
      /exec sudo -n -u "\$ATOMATON_UNTRUSTED_USER" -- env /,
    );
    expect(wrapper, "and never leans on -E, which sudo here ignores").not.toMatch(/^[^#]*sudo [^#\n]*-E\b/);
    expect(wrapper, "and it reads the user from the shipped name").toContain("ATOMATON_UNTRUSTED_USER");
    // The runner spells the name into the environment atoma receives, so the
    // wrapper's guard has a value to read and the drop happens by construction.
    const buildAgentStep = step(steps, "Run agent").env ?? {};
    expect(buildAgentStep.ATOMATON_UNTRUSTED_USER, "the wrapper's user is in the agent step's env").toBe(
      "atomaton-untrusted",
    );
  });

  /**
   * Closing the world-writable PATH directories has to come after everything that
   * installs into one and before any tool server starts.
   *
   * It did not, and the run failed: `curl: (23) Failure writing output to
   * destination` from "Install Atoma CLI" writing into `/usr/local/bin`, which this
   * step had just made unwritable. No agent could start. The ordering is
   * load-bearing in both directions and neither is visible from reading either step.
   *
   * An installer is recognised by what it does, not by its name: a step that names a
   * directory on PATH, one of the package managers that installs into one, and the
   * step that runs a project's own setup commands — which is why a step nobody
   * thought of as an installer still has to run before the directories close. The
   * closer itself has no name of its own either: it is the step that runs
   * `chmod go-w`.
   */
  test("PATH directories are closed after every installer and before the agent", () => {
    const steps = stepsIn("atomaton-runner.yml", "run");
    const closer = steps.findIndex((candidate) => executed(candidate).includes("chmod go-w"));
    expect(closer, "the step that closes world-writable PATH entries").toBeGreaterThanOrEqual(0);
    expect(closer, "the directories must be closed before any tool server starts").toBeLessThan(
      at(steps, "Run agent"),
    );

    /** Anything that writes a program somewhere on PATH. */
    const writesOntoPath =
      /\/usr\/local\/bin|\/usr\/bin|\b(?:apt-get|apt) install\b|\bnpm install -g\b|\bbun (?:add|install) -g\b|\bpipx install\b|\bcargo install\b|\bgo install\b/;

    const installers = steps
      .map((candidate, index) => ({ candidate, index }))
      .filter(
        ({ candidate, index }) =>
          index !== closer &&
          ((candidate.uses ?? "").includes("setup-") ||
            writesOntoPath.test(executed(candidate)) ||
            scriptsOf(candidate).includes("run-environment-setup.ts")),
      );
    expect(installers.length, "at least one installer should be recognised").toBeGreaterThan(1);
    for (const { candidate, index } of installers) {
      expect(
        index,
        `"${candidate.name ?? candidate.uses}" writes onto PATH, so it must run BEFORE the directories are ` +
          `closed -- closing them first is what broke v0.1.62 with "curl: (23) Failure writing output to destination"`,
      ).toBeLessThan(closer);
    }
  });

  /**
   * The run's own files stay out of the work tree, and the directory holding them is
   * made before anything writes into it.
   *
   * The session, the fetched events, the ops log and the agent's output used to be
   * written to the repository root, which cost an adopter five `.gitignore` lines as
   * a precondition: skip them and `git add -A` committed the session, then
   * `create_pr` refused for a dirty worktree with nothing naming the cause.
   */
  test("the run's own files are written outside the work tree, in a directory made first", () => {
    const steps = stepsIn("atomaton-runner.yml", "run");
    expect(steps.length, "atomaton-runner has steps").toBeGreaterThan(0);
    expect(at(steps, "Make a place for this run's own files"), "made before the first write into it").toBeLessThan(
      at(steps, "Fetch GitHub events"),
    );

    const names = ["session.json", "events.json", "atomaton_ops.log", "atomaton_output.txt", "atomaton_logs.txt"];
    for (const candidate of steps) {
      const text = [executed(candidate), ...Object.values(candidate.env ?? {}), candidate.if ?? ""].join("\n");
      for (const name of names) {
        for (const match of text.matchAll(new RegExp(`(.{0,24})${name.replace(".", "\\.")}`, "g"))) {
          const before = match[1] ?? "";
          expect(
            /RUNNER_TEMP|atomaton-run\//.test(before),
            `"${candidate.name ?? "?"}" mentions ${name} at "...${before}${name}" with no directory before it. ` +
              `A bare name lands in the repository root, where git add -A commits it and create_pr then ` +
              `refuses for a dirty worktree`,
          ).toBe(true);
        }
      }
    }
  });

  /**
   * No script opens one of the run's own files by a bare relative name.
   *
   * The companion to the test above, and the one that was missing when it counted:
   * `post-result-comment.ts` had `existsSync("atomaton_output.txt")`, correct only
   * while the run's files sat in the repository root. They moved to
   * `$RUNNER_TEMP/atomaton-run`, `existsSync` went false, and the branch it falls
   * into reports "session ended via a tool call" — which reads like a normal
   * outcome. **Two releases went out where no agent's report reached anyone.**
   */
  test("no script opens the run's own files by a bare name", () => {
    const names = ["session.json", "events.json", "atomaton_ops.log", "atomaton_output.txt", "atomaton_logs.txt"];
    const CALLS = ["existsSync", "readFileSync", "writeFileSync", "appendFileSync", "unlinkSync", "statSync"];
    const scripts: string[] = [];
    // The whole tree, not its entries alone: a file the run's code lives in is under
    // inspection whatever directory it sits in. The entries were split into `lib/`
    // modules (`lib/post-result/` and the rest), and a flat `readdirSync` here lost
    // the code that moved -- the same slip `ops-log` was corrected for below.
    const walkScripts = (dir: string): void => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (entry.isDirectory()) walkScripts(join(dir, entry.name));
        else if (entry.isFile() && entry.name.endsWith(".ts") && !entry.name.endsWith(".test.ts")) {
          scripts.push(join(dir, entry.name));
        }
      }
    };
    walkScripts("src/entrypoints/machinery");
    expect(scripts.length, "there should be scripts to check").toBeGreaterThan(5);

    for (const file of scripts) {
      // Comments stripped first: prose may name the file freely, and has to, since
      // the header of `post-result-comment.ts` explains this very defect by quoting
      // the call that caused it.
      const text = readFileSync(file, "utf8")
        .split("\n")
        .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line))
        .join("\n");
      for (const name of names) {
        // `indexOf` on a fixed string cannot be mis-escaped, which a regular
        // expression written into a template literal can.
        const opened = `("${name}"`;
        const bare = CALLS.some(
          (call) => text.includes(`${call}${opened}`) || text.includes(`${call} ${opened}`),
        );
        expect(
          bare,
          `${file} opens "${name}" by a bare name. The run's files live outside the ` +
            `work tree, so a relative path resolves to nothing — take the path as an argument instead`,
        ).toBe(false);
      }
    }
  });

  /**
   * The machinery is read from the default branch and kept outside the work tree.
   *
   * A pull request run checks out the pull request, so anything this job reads from
   * the workspace is the pull request's own — which once let a pull request decide
   * how the agent reviewing it behaves: which agent, which iteration budget, which
   * credentials. And while the machinery checkout stayed in the work tree,
   * `git status` was never clean, so `git add -A` committed it as a dangling gitlink
   * and `create_pr` refused for a dirty worktree, on every adopter.
   *
   * The agent's definition, template and skills are resolved inside the machinery
   * root by `lib/atoma-launch.ts`, so naming a path for them in a step would be a
   * second answer to the same question.
   */
  test("the machinery is read from the default branch, outside the work tree", () => {
    const job = load("atomaton-runner.yml").jobs?.run;
    const steps = job?.steps ?? [];
    expect(
      job?.env?.ATOMATON_MACHINERY_ROOT,
      "one source for the value, not a job default plus an override",
    ).toBeUndefined();

    const checkout = steps.find((candidate) => candidate.with?.path === "atomaton-machinery");
    expect(checkout, "a checkout into atomaton-machinery").toBeDefined();
    expect(String(checkout?.with?.ref), "of the default branch, not the pull request under review").toContain(
      "default_branch",
    );

    const move = at(steps, "Move the machinery out of the work tree");
    expect(move, "the move comes after the checkout it moves").toBeGreaterThan(steps.indexOf(checkout as Step));
    expect(move, "and before anything runs a script from it").toBeLessThan(at(steps, "Setup Bun"));

    for (const [index, candidate] of steps.entries()) {
      if (index < move) {
        expect(
          executed(candidate),
          `${candidate.name} reads ATOMATON_MACHINERY_ROOT before the move sets it, so it looks in the repository root`,
        ).not.toContain("ATOMATON_MACHINERY_ROOT");
      }
      expect(
        executed(candidate),
        `${candidate.name}: a script must be read from the machinery root, not the pull request's tree`,
      ).not.toMatch(/(?<![\w/$}])\.github\/scripts\//);
    }

    const agent = step(steps, "Run agent");
    for (const flag of ["--agent-def", "--template", "--skills-dir"]) {
      expect(
        executed(agent).includes(flag),
        `${flag} is resolved inside the machinery root by the launch library, so the step must not spell it`,
      ).toBe(false);
    }
  });

  /**
   * The runner decides whether a run changed anything by grepping the ops log for op
   * names, and the ops log is written somewhere else entirely. If
   * `commit_and_push` were renamed, every run would report changing nothing, the
   * no-progress limit would fire on work that was going fine, and nothing anywhere
   * would fail.
   */
  test("every op the runner treats as progress is one something actually writes", () => {
    // The progress grep lives in `changedSoFar` (`lib/agent-env.ts`), which the re-ask
    // decision and the run summary both call, so it is the one place the names are
    // spelled.
    const lib = readFileSync("src/entrypoints/machinery/lib/agent-env.ts", "utf8");
    const grep = lib.split("\n").find((line) => line.includes('"op":"(commit_and_push'));
    expect(grep, "the runner must read what the run changed out of the ops log").toBeDefined();

    const ops = /"op":"\(([a-z_|]+)\)"/.exec(grep ?? "")?.[1]?.split("|") ?? [];
    expect(ops.length, "and must name at least one op").toBeGreaterThan(0);

    // The whole tool server, not its entry alone: the ops-log writes live in the family
    // modules `lib/github/` the entry was split into.
    const github = readdirSync("src/entrypoints/tools/mcp/lib/github")
      .map((name) => readFileSync(join("src/entrypoints/tools/mcp/lib/github", name), "utf8"))
      .concat(readFileSync("src/entrypoints/tools/mcp/github.ts", "utf8"))
      .join("\n");
    for (const op of ops) {
      expect(github, `nothing writes an ops-log entry for "${op}"`).toContain(`logOp("${op}"`);
    }

    // The op that pushes without a commit of the run's own: a clean
    // `merge_base_into_branch` commits and pushes a merge commit, and calls no
    // commit_and_push because there is nothing left to commit. Left out of the
    // progress grep, that run is recorded as having changed nothing and two of them
    // stop the chain. Guarded, though: only `merged` pushed anything.
    expect(grep, "a clean merge into a branch is progress").toContain(
      '"op":"merge_base_into_branch".*"status":"merged"',
    );
    expect(github, 'nothing writes an ops-log entry for "merge_base_into_branch"').toContain(
      'logOp("merge_base_into_branch"',
    );

    for (const consumer of ["decide-reask.ts", "summarize-run.ts"]) {
      const source = readFileSync(join("src/entrypoints/machinery", consumer), "utf8");
      expect(source, `${consumer} must read progress through changedSoFar`).toContain("changedSoFar(");
    }
  });

  /** A script run before the repository is checked out runs from whatever was there. */
  test("the repository is checked out before a workflow runs its scripts", () => {
    for (const name of files()) {
      for (const [jobName, job] of Object.entries(load(name).jobs ?? {})) {
        const steps = job.steps ?? [];
        const firstScript = steps.findIndex((candidate) => (candidate.run ?? "").includes(`${SCRIPTS_DIR}/`));
        if (firstScript === -1) continue;
        const checkout = steps.findIndex((candidate) => candidate.uses?.startsWith("actions/checkout@"));
        expect(checkout, `${name}:${jobName} must checkout before running repository scripts`).toBeGreaterThanOrEqual(0);
        expect(checkout, `${name}:${jobName} checkout order`).toBeLessThan(firstScript);
      }
    }
  });

  /**
   * Declared credentials reach a step by a computed key, never by dumping the secrets
   * context.
   *
   * `toJSON(secrets)` is refused by the malicious-workflow detector: a run whose
   * workflow contains it never starts, it queues for approval instead, and the block
   * is per FILE rather than per job. A computed key is allowed, and is the whole
   * reason a project can declare a tool credential in `config.yaml` without editing
   * generated YAML.
   */
  test("declared credentials reach a step by a computed key", () => {
    for (const name of files()) {
      expect(readFileSync(`${WORKFLOWS}/${name}`, "utf8"), `${name} must not dump the secrets context`).not.toContain(
        "toJSON(secrets)",
      );
    }

    // The agent's own list: `tools.secrets` belongs to the whole workflow, so a step
    // resolves it and the slots key off that step's output.
    const runner = stepsIn("atomaton-runner.yml", "run");
    const resolve = runner.findIndex(
      (candidate) => candidate.name === "Resolve which repository secrets may reach this run",
    );
    const consumer = runner.findIndex(
      (candidate) => candidate.name === "Collect this run's credentials into a file",
    );
    expect(resolve, "atomaton-runner.yml secret-names step").toBeGreaterThanOrEqual(0);
    expect(consumer, "atomaton-runner.yml credentials step").toBeGreaterThanOrEqual(0);
    expect(resolve, "names must resolve before the step whose env they key").toBeLessThan(consumer);

    const env = runner[consumer]?.env ?? {};
    for (let slot = 0; slot < SECRET_SLOTS; slot++) {
      expect(env[`${SECRET_SLOT_PREFIX}${slot}`], `slot ${slot}`).toBe(
        `\${{ secrets[fromJSON(steps.secret-names.outputs.names || '[]')[${slot}]] }}`,
      );
    }
    expect(env[SECRET_NAMES_VAR]).toBe("${{ steps.secret-names.outputs.names }}");

    // A check or a deployment declares its credentials per entry, so the slots key
    // off the matrix instead — the same mechanism, one step closer to the thing that
    // named them.
    for (const carrier of [
      { file: "atomaton-check.yml", job: "credentialled-checks", step: "Run this check's commands" },
      { file: "atomaton-deploy.yml", job: "deploy", step: "Run this deployment's commands" },
    ]) {
      const found = step(stepsIn(carrier.file, carrier.job), carrier.step);
      for (let slot = 0; slot < SECRET_SLOTS; slot++) {
        expect(found.env?.[`${SECRET_SLOT_PREFIX}${slot}`], `${carrier.file} slot ${slot}`).toBe(
          `\${{ secrets[matrix.secrets[${slot}]] }}`,
        );
      }
      expect(found.env?.[SECRET_NAMES_VAR], carrier.file).toBe("${{ toJSON(matrix.secrets) }}");
    }
  });

  /**
   * On a pull request run the checkout is `refs/pull/N/head`, so a declaration read
   * from the working tree would let a pull request choose which of the repository's
   * secrets it is handed. `merge.governed_paths` does not cover it: that blocks the
   * merge, and the run happens first.
   *
   * The runner is the only workflow whose credentials are declared in a whole-
   * workflow list; a check or a deployment gets the same guarantee from the job that
   * PLANS it, which checks the default branch out.
   */
  test("the credential declaration comes from the default branch, not the checkout", () => {
    const steps = Object.values(load("atomaton-runner.yml").jobs ?? {}).flatMap((job) => job.steps ?? []);
    const resolve = steps.find((candidate) => candidate.id === "secret-names");
    expect(resolve, "the step that resolves the declaration").toBeDefined();
    expect(resolve?.env?.ATOMATON_DEFAULT_BRANCH, "the branch to read it from").toBe(
      "${{ github.event.repository.default_branch }}",
    );

    const run = executed(resolve);
    // `actions/checkout` writes a FETCH_HEAD for the pull request's own ref before
    // this step runs, so a failed fetch would leave the branch under review in place
    // and the step would succeed over it.
    expect(run, "never FETCH_HEAD, which the checkout has already written").not.toContain("FETCH_HEAD:");
    expect(run, "a ref this step fetched itself").toContain("refs/atomaton/trusted-config");
    expect(run, "and a path outside the workspace, which the checkout controls").toContain(
      "atomaton-declared-secrets.yaml",
    );
  });

  /**
   * The jobs that decide which credentials a matrix entry gets read the DEFAULT
   * BRANCH, not the ref that started the run.
   *
   * For a check, the ref that started it is the pull request being judged. For a
   * deployment it is whichever branch or tag was pushed. Either would be the thing
   * under review choosing its own credentials, and losing this is silent: the run
   * still works, and the declaration simply comes from somewhere else.
   */
  test("the jobs that plan a matrix read the default branch", () => {
    for (const planner of [
      { file: "atomaton-check.yml", job: "plan-checks" },
      { file: "atomaton-deploy.yml", job: "plan-deploy" },
    ]) {
      const checkout = stepsIn(planner.file, planner.job).find((candidate) =>
        candidate.uses?.startsWith("actions/checkout"),
      );
      expect(checkout, `${planner.file} has no checkout in ${planner.job}`).toBeDefined();
      expect(checkout?.with?.ref, `${planner.job} must plan from the default branch`).toBe(
        "${{ github.event.repository.default_branch }}",
      );
    }
  });

  /**
   * Nothing in the shipped `atomaton-tools` job may be this template's own suite, or
   * this repository's own release scripts.
   *
   * The job ships to every adopter, and both of those once assumed otherwise:
   * `bun run test:e2e` named a script of THIS repository's `package.json`, so on a
   * Rust or Go tree the required context went red over a suite the adopter does not
   * have, and `check-live-tools.sh` lived under `.github/atomaton/scripts/`, which
   * is never delivered at all.
   */
  test("the tool job ships nothing that belongs only to this repository", () => {
    const steps = stepsIn("atomaton-check.yml", "atomaton-tools");
    expect(steps.length, "the tool job has no steps, so this checks nothing").toBeGreaterThan(0);

    for (const candidate of steps) {
      expect(
        executed(candidate),
        `${candidate.name}: an adopter receives no .github/atomaton/scripts/ at all`,
      ).not.toContain(".github/atomaton/scripts/");
    }
    expect(
      steps.find((candidate) => executed(candidate).includes("test:e2e")),
      "the end-to-end suite step is gone, so nothing runs tests/e2e",
    ).toBeDefined();
    // And the check that DOES cover an adopter's servers stays: dropping the release
    // script is only safe alongside it, since it is the step that starts them.
    expect(
      steps.some((candidate) => scriptsOf(candidate).includes("check-live-tools.ts")),
      "the shipped servers are checked by the runtime script, which does ship",
    ).toBe(true);
  });

  /**
   * Both of these were gaps found by moving this repository's own pipeline onto the
   * shipped workflows, and both fail silently rather than loudly.
   */
  test("the shipped workflows cover the paths a project's pipeline needs", () => {
    const check = load("atomaton-check.yml");
    // Without this a person's pull request gets no check at all: an agent's is
    // dispatched, and nothing dispatches a person's. What covers it is the entry
    // workflow below rather than a `pull_request` trigger on the check itself -- the
    // check runs from the default branch, and its tree under test arrives as an input.
    expect(
      check.on?.pull_request,
      "atomaton-check reads its own workflow file from the default branch, so it cannot also be started by the pull request it judges",
    ).toBeUndefined();
    const prHead = check.on?.workflow_dispatch?.inputs?.pr_head;
    expect(prHead, "and it is told which commit to judge").toBeDefined();
    // Not required: every machine dispatch names the input -- `ciDispatchArgs` starts
    // the shipped workflow only with `-f pr_head=<sha>` -- so the one dispatch that can
    // arrive without it is a person's, from the Actions tab. Empty has to keep meaning
    // "the ref you dispatched at".
    expect(
      prHead?.required,
      "the machinery always names pr_head; making it required only adds friction to a person's manual dispatch",
    ).not.toBe(true);
    const entry = load("atomaton-pr-entry.yml");
    expect(
      entry.on?.pull_request_target?.types,
      "a person's pull request is handed to validation by the entry workflow",
    ).toEqual(["opened", "synchronize", "reopened"]);
    // A check that cannot talk to GitHub is the only thing in the system that
    // cannot, and the failure reads as a broken command rather than no token.
    expect(step(stepsIn("atomaton-check.yml", "checks"), "Run this check's commands").env?.GH_TOKEN).toBe(
      "${{ github.token }}",
    );

    const deploy = load("atomaton-deploy.yml");
    // Cutting a release is a deployment. Read-only would push every project that
    // ships that way into keeping a personal access token instead.
    expect(deploy.jobs?.deploy?.permissions?.contents).toBe("write");
    expect(
      step(stepsIn("atomaton-deploy.yml", "deploy"), "Run this deployment's commands").env?.GH_TOKEN,
      "`contents: write` alone is a permission nothing can reach",
    ).toBe("${{ github.token }}");
    // `on_merge` has to mean a person's merge into whichever branch the entry named,
    // and a `push` trigger cannot say that -- `on:` takes no configuration. What it
    // also cannot be is a `push` on THIS workflow: a push run takes its workflow file
    // and its scripts from the pushed commit, so a branch could carry a modified
    // deployment with `contents: write`, an OIDC identity and every credential an entry
    // names (#672). The push is received by the entry workflow below, which can reach
    // none of that, and which starts this one at the default branch with the ref as an
    // input.
    expect(
      deploy.on?.push,
      "atomaton-deploy must not be started by the tree it deploys",
    ).toBeUndefined();
    const deployInputs = deploy.on?.workflow_dispatch?.inputs ?? {};
    for (const name of ["ref", "push_before", "push_after"]) {
      expect(deployInputs[name], `atomaton-deploy needs the push as data: ${name}`).toBeDefined();
    }
    // Which ref a run is about, in the run's own name. `dispatchTagDeploy` waits for a
    // deployment it just started, and every run of this workflow holds the default
    // branch -- so the name is the only thing that tells two of them apart.
    expect(deploy["run-name"], "the run says which ref it deploys, last").toMatch(
      /\$\{\{\s*inputs\.ref\s*\|\|\s*github\.ref\s*\}\}$/,
    );

    const deployEntry = load("atomaton-deploy-entry.yml");
    expect(
      deployEntry.on?.push,
      "every branch and every tag: which of them deploys is decided from the configuration",
    ).toEqual({ tags: ["**"], branches: ["**"] });
    const handOff = stepsIn("atomaton-deploy-entry.yml", "hand-off");
    expect(
      handOff.filter((candidate) => candidate.uses?.startsWith("actions/checkout")),
      "one checkout, of the default branch",
    ).toHaveLength(1);
    expect(
      handOff.find((candidate) => candidate.uses?.startsWith("actions/checkout"))?.with?.ref,
      "a push checks the pushed commit out by default, so the default branch has to be named",
    ).toBe("${{ github.event.repository.default_branch }}");
    // One script, from the machinery on the default branch. The whole point of the
    // extra workflow is that a pushed copy of it can run nothing else.
    const scripts = handOff
      .map((candidate) => executed(candidate))
      .join("\n")
      .match(/atomaton-runtime\/scripts\/[\w.-]+\.ts/g) ?? [];
    expect(new Set(scripts), "the entry runs one merged script and nothing else").toEqual(
      new Set(["atomaton-runtime/scripts/dispatch-deploy-entry.ts"]),
    );
    // The one push that finds no script: the update pull request that puts this file on
    // the default branch runs it out of a branch that has the workflow file and not yet
    // `dispatch-deploy-entry.ts`, which arrives with the same pull request. A bare `bun
    // run` there fails the job, and `update-atomaton.ts` reads any failed check on that
    // pull request as "do not merge" -- so the release that ships this would leave
    // `.github/` on the previous one. It warns and exits green, as the deploy's own plan
    // step does.
    const handOffRun = executed(handOff.find((candidate) => candidate.run) ?? {});
    expect(handOffRun, "the step checks the script is there before running it").toContain(
      'if [ ! -f "$SCRIPT" ]',
    );
    expect(handOffRun, "and a missing script is one push during one upgrade, not a failure").toContain(
      "exit 0",
    );
    // Read-only, and dispatching is the one write it needs. Every key left out is one a
    // doctored copy of a `push`-triggered file cannot reach.
    expect(deployEntry.permissions, "the entry can start a run and read the repository").toEqual({
      contents: "read",
      actions: "write",
    });
  });

  /**
   * The guarding step, RUN rather than read.
   *
   * The update pull request that puts `atomaton-deploy-entry.yml` on the default branch is
   * pushed, and a push runs the pushed commit's copy of every workflow file — so that push
   * starts the entry out of a branch that has the workflow and not yet
   * `dispatch-deploy-entry.ts`, which arrives with the same pull request. The checkout is
   * the default branch, which has neither until that pull request merges.
   *
   * A bare `bun run` there fails the job, and `update-atomaton.ts` takes any failed check
   * on that pull request as "do not merge" — so the release that ships this would leave
   * `.github/` on the previous one and wait for a person. Nothing in the suite could see
   * that before this: pinning the `if [ -f ]` text says the guard is written, not that it
   * holds. This runs the generated script against an empty machinery root, which is
   * exactly the tree that push has.
   */
  test("a deploy entry whose script is not on the default branch yet is green", () => {
    const step = stepsIn("atomaton-deploy-entry.yml", "hand-off").find((candidate) => candidate.run);
    expect(step?.run, "the hand-off step runs a script").toBeDefined();
    const root = mkdtempSync(join(tmpdir(), "deploy-entry-guard-"));
    try {
      const r = spawnSync("bash", ["-e", "-o", "pipefail", "-c", step?.run ?? ""], {
        encoding: "utf8",
        // The path is relative to the checkout, which the job pins to the default
        // branch; so the tree that lacks the script is the working directory, not a
        // variable. An empty one is exactly what that push has.
        cwd: root,
        env: { PATH: process.env.PATH ?? "" },
      });
      expect(r.status, "the update pull request's checks must not go red for this").toBe(0);
      expect(r.stdout).toContain("::warning::");
      expect(r.stdout).toContain("dispatch-deploy-entry.ts");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  /**
   * No credential may sit in the agent step's environment.
   *
   * That step lives for the whole of `atoma run`, so anything in its `env:` sits in
   * `/proc/<pid>/environ` for minutes, readable by every tool server the agent
   * starts — and `unsetenv` cannot take it back, because that file reflects what was
   * on the stack at exec. Losing this is silent: the run works, the confinement is
   * simply gone.
   */
  test("the agent step carries no credentials, and the step that posts the ending carries one", () => {
    const steps = stepsIn("atomaton-runner.yml", "run");
    const agentAt = at(steps, "Run agent");
    expect(
      at(steps, "Collect this run's credentials into a file"),
      "credentials must be written to a file before the agent runs",
    ).toBeLessThan(agentAt);

    const agentEnv = steps[agentAt]?.env ?? {};
    for (const [name, value] of Object.entries(agentEnv)) {
      expect(value, `${name} in the agent step must not reference a secret`).not.toContain("secrets.");
      expect(name, `${name} must not be a credential slot`).not.toStartWith(SECRET_SLOT_PREFIX);
    }
    // `github.token` counts too: it is the credential three tool servers use.
    expect(JSON.stringify(agentEnv)).not.toContain("github.token");
    expect(argument(steps[agentAt], "--credentials-file"), "and the agent is told where to read them").toBeTruthy();

    expect(
      steps.find((candidate) => candidate.id === "post-result")?.env?.GH_TOKEN,
      "the step that posts the ending authenticates its call",
    ).toBe("${{ github.token }}");
  });

  /**
   * A tool server shipped in the machinery is started from the machinery root.
   *
   * The tool servers were the last part still read from the workspace, which let a
   * pull request replace the code of the very tools that review it. The filesystem
   * servers are the deliberate exception — their `.` argument IS the workspace.
   */
  test("a tool server shipped in the machinery is read from the machinery root", () => {
    const servers = Object.entries(toolDefaults().servers);
    expect(servers.length, "Atomaton must ship some servers").toBeGreaterThan(0);

    for (const [name, server] of servers) {
      for (const arg of Array.isArray(server.args) ? server.args : []) {
        if (typeof arg === "string" && arg.includes("tools/scripts/")) {
          expect(arg, `${name}: a server shipped here must be read from the machinery root`).toContain(
            "ATOMATON_MACHINERY_ROOT",
          );
        }
      }
    }
  });

  /**
   * The shipped ruleset is WRITTEN now, not copied, and this is what keeps the write
   * in place.
   *
   * `dist/` is gitignored, so a build that stopped writing the file would not delete
   * anything: an earlier build's copy would sit in `dist/.github/atomaton/rulesets/`
   * and ship, describing whatever the required check was called then. The orphan sweep
   * in `build-dist.ts` cannot catch it either — it walks the files directly under
   * `.github/atomaton/`, and this one is inside a subdirectory.
   */
  test("the shipped ruleset is the build's output, written from the required check's name", () => {
    expect(readFileSync("dist/.github/atomaton/rulesets/main.json", "utf8")).toBe(mainRuleset());
  });

  /**
   * The two files are joined by a string and nothing else. A ruleset requires a
   * status check by `context`, which for an Actions job is the job's name — so
   * renaming the job leaves the ruleset waiting for a check that will never report
   * again, and every pull request sits at "expected" forever. It does not fail, it
   * hangs, and an agent reads that as CI still running.
   */
  test("the shipped ruleset requires exactly the check the shipped workflow produces", () => {
    const ruleset = JSON.parse(readFileSync("dist/.github/atomaton/rulesets/main.json", "utf8")) as {
      rules?: { type?: string; parameters?: { required_status_checks?: { context?: string }[] } }[];
    };
    const contexts = (ruleset.rules ?? [])
      .filter((rule) => rule.type === "required_status_checks")
      .flatMap((rule) => rule.parameters?.required_status_checks ?? [])
      .map((entry) => entry.context)
      .filter((context): context is string => typeof context === "string");
    expect(contexts, "the shipped ruleset must require a check").not.toEqual([]);

    const jobs = load("atomaton-check.yml").jobs ?? {};
    expect(Object.keys(jobs)).toContain(CHECK_JOB_NAME);
    for (const context of contexts) {
      expect(Object.keys(jobs), `ruleset requires "${context}", which no job produces`).toContain(context);
    }

    // No strategy on the job whose name the ruleset requires. A matrix renames the
    // check run to `atomaton-check (ubuntu-latest)` and the bare name stops existing,
    // so the required context would refer to nothing and every pull request would
    // wait forever. `runs_on` is configurable without one: it is a job OUTPUT read
    // through `fromJSON`.
    for (const context of [...contexts, CHECK_JOB_NAME]) {
      expect(
        (jobs[context] as { strategy?: unknown } | undefined)?.strategy,
        `"${context}" is the context the ruleset requires, so it must not have a matrix`,
      ).toBeUndefined();
    }
  });

  /**
   * Every job that runs a project's own commands takes its runner from
   * `config.yaml`, and the job that reads the configuration does not.
   *
   * `runs-on` accepts no expression that can read a file, so the value has to be a
   * job output before the real job starts — which is why a job goes first, and why it
   * is pinned to `ubuntu-latest`: it is the job that finds out what the configured
   * runner is, so it cannot itself be on it.
   */
  test("every job that runs a project's commands takes its runner from configuration", () => {
    for (const [file, workJob, planJob] of [
      ["atomaton-check", "checks", "plan-checks"],
      ["atomaton-check", "credentialled-checks", "plan-checks"],
      ["atomaton-deploy", "deploy", "plan-deploy"],
    ] as const) {
      const jobs = load(`${file}.yml`).jobs ?? {};
      const work = jobs[workJob];
      expect(work, `${file}.yml must have a ${workJob} job`).toBeDefined();
      expect(String(work?.["runs-on"] ?? ""), `${workJob} takes the runner its entry declared`).toBe(
        "${{ fromJSON(matrix.runs_on) }}",
      );
      expect(work?.needs, `${workJob} must wait for the job that read the configuration`).toEqual([planJob]);
      expect(jobs[planJob]?.["runs-on"], `${planJob} finds out what the runner is, so it cannot be on it`).toBe(
        "ubuntu-latest",
      );
    }
  });

  /**
   * A deployment that cuts a release tags with GITHUB_TOKEN, and GitHub starts no
   * workflow run for its own token's events — so the run that made the tag dispatches
   * for it.
   *
   * Dispatching needs `actions: write`, and the job that runs a project's deployment
   * commands must not have it: those commands are the project's own, and `actions:
   * write` would let one start any workflow in the repository. The dispatching job
   * then waits for the run it started, so its bound has to outlast that run; a
   * shorter one turns a slow publish into a reported timeout.
   */
  test("only the job that runs nothing a project wrote may start a workflow, and it outlasts what it waits for", () => {
    const deploy = load("atomaton-deploy.yml");
    expect(deploy.jobs?.["dispatch-new-tags"]?.permissions?.actions, "the dispatching job needs it").toBe("write");
    expect(
      deploy.jobs?.deploy?.permissions?.actions,
      "the job running a project's commands must not be able to start workflows",
    ).toBeUndefined();
    expect(deploy.jobs?.["plan-deploy"]?.permissions?.actions).toBeUndefined();

    const waiting = deploy.jobs?.["dispatch-new-tags"]?.["timeout-minutes"] as number;
    const publishing = deploy.jobs?.deploy?.["timeout-minutes"] as number;
    expect(waiting, "dispatch-new-tags declares its bound").toBeGreaterThan(0);
    expect(publishing, "deploy declares its bound").toBeGreaterThan(0);
    expect(waiting, "waiting for a run must not time out before the run does").toBeGreaterThan(publishing);
  });

  /**
   * Deployments run one at a time, in declared order, and stop at the first failure.
   *
   * That is what the single job provided by running them in a bash loop, and the one
   * thing a matrix takes away by default: two deployments racing, or the rest of an
   * estate shipped after one of them broke.
   */
  test("the deploy matrix keeps the order and the stop the loop used to give", () => {
    const deploy = load("atomaton-deploy.yml");
    expect(deploy.jobs?.deploy?.strategy?.["max-parallel"], "one deployment at a time").toBe(1);
    expect(deploy.jobs?.deploy?.strategy?.["fail-fast"], "and none after one fails").toBe(true);
  });

  /**
   * A shell variable in an `env:` mapping is six literal characters.
   *
   * Actions substitutes `${{ }}` there and nothing else, so
   * `ATOMATON_OPS_LOG: ${RUNNER_TEMP}/atomaton-run/atomaton_ops.log` set the variable
   * to that text. Every tool that logged an operation then tried to write into a
   * directory literally named `${RUNNER_TEMP}`, failed with ENOENT, and wrote
   * nothing — and the two signals read back out of that log simply read false
   * forever. A guard that cannot fire looks exactly like a guard with nothing to do.
   *
   * Checked over the PARSED documents rather than over lines, so nesting and
   * formatting cannot hide one, and every workflow is covered because the mistake is
   * available anywhere an `env:` block is written.
   */
  test("no env: value expects a shell to expand it", () => {
    const offenders: string[] = [];
    for (const file of files()) {
      for (const { where, value } of envValues(load(file), file)) {
        // `${{ ... }}` is the Actions form and is fine. `${NAME}` is not.
        if (/\$\{[A-Za-z_][A-Za-z0-9_]*\}/.test(value.replace(/\$\{\{[^}]*\}\}/g, ""))) {
          offenders.push(`${where}: ${value}`);
        }
      }
    }
    expect(offenders, "env: values that only a shell would expand").toEqual([]);
  });

  /**
   * Every script a workflow runs is where the build puts it.
   *
   * `script-ref.ts` held its own copy of the deployed scripts directory, so when the
   * scripts moved under `.github/atomaton-runtime/` the build wrote them to the new
   * path and the workflows went on naming the old one — the first script a deployed
   * run tried was not there. Two literals of one fact; this holds the generated YAML
   * to the constant.
   */
  test("every script a workflow runs is under the deployed scripts directory", () => {
    let named = 0;
    for (const file of files()) {
      for (const text of stringsIn(load(file))) {
        for (const match of text.matchAll(/[\w./${}:-]*\/([a-z0-9_-]+\.(?:ts|sh))/g)) {
          // Only the scripts this repository ships as workflow glue. A tool server or
          // a hook is named from the tools file, not from here.
          if (!existsSync(`src/entrypoints/machinery/${match[1]}`)) continue;
          named += 1;
          expect(match[0], `${file} runs ${match[1]} from outside ${SCRIPTS_DIR}/`).toContain(`${SCRIPTS_DIR}/`);
        }
      }
    }
    expect(named, "the workflows name some scripts at all").toBeGreaterThan(0);
  });

  /**
   * A person closing an issue an agent is working on has to reach the run. The
   * condition is the whole of the subtlety: an agent closing its own issue is a
   * normal path, so only a person's close stops anything.
   */
  test("a person closing an issue stops the run on it, and an agent closing one does not", () => {
    const job = load("atomaton-sub-issue-closed.yml").jobs?.["stop-run"];
    expect(job, "closing an issue must be able to stop the run on it").toBeDefined();
    expect(job?.if ?? "", "an agent closing its own issue is how it finishes").toContain("sender.type != 'Bot'");
    expect((job?.steps ?? []).some((candidate) => scriptsOf(candidate).includes("stop-on-close.ts"))).toBe(true);
    // It depends on nothing: the aggregation half of this workflow is gated on the
    // issue being a tracked sub-issue, and a run is just as live on one that is not.
    expect(job).not.toHaveProperty("needs");
  });

  /**
   * A slash command on a closed issue does not start an agent, and the three ways
   * that guard could fire where it should not are all in its condition: without the
   * parsed-command clause it would answer ordinary comments on every closed issue,
   * without the `/stop` exemption it would take away the only way to stop a run whose
   * agent closed its own issue, and without the in-progress clause a person would get
   * two notices for one comment.
   */
  test("a command on a closed issue is refused, except the one that stops a run", () => {
    const steps = stepsIn("atomaton-manual-comment.yml", "parse");
    const condition =
      steps.find((candidate) => candidate.id === "closed-guard")?.if ?? "";
    expect(condition, "a command on a closed issue must be refused").not.toBe("");
    expect(condition, "an ordinary comment on a closed issue is just a comment").toContain(
      "steps.command.outputs.agent != '' || steps.command.outputs.control != ''",
    );
    expect(condition, "/stop is the one command a closed issue still needs").toContain(
      "steps.command.outputs.control != 'stop'",
    );
    expect(condition, "one comment earns one notice").toContain("steps.guard.outputs.blocked != 'true'");

    // The refusal has to reach the dispatch, which is the thing it suppresses.
    expect(
      steps.find((candidate) => candidate.id === "dispatch")?.env?.CLOSED ?? "",
      "the guard must reach the dispatch",
    ).toContain("closed-guard");
  });

  /**
   * A comment whose first command is `/stop` skips the guard above, so the stop step
   * is the only reader of what else that comment asked for — and it removes the
   * comment, so the text has to travel with the step: a receipt naming a second
   * command cannot read it back from a comment that is already gone.
   */
  test("the stop step carries the comment's own text", () => {
    const stop = stepsIn("atomaton-manual-comment.yml", "parse").find((candidate) =>
      scriptsOf(candidate).includes("request-stop.ts"),
    );
    expect(stop, "the stop path must exist").toBeDefined();
    expect(stop?.env?.ATOMATON_COMMENT_BODY ?? "", "without the body, the receipt has nothing to name").toContain(
      "github.event.comment.body",
    );
  });

  /**
   * A matrix job says which entry it is, and nothing else.
   *
   * Without an explicit `name`, GitHub builds one from EVERY field of the matrix
   * entry — measured: `pull-request-checks (verify, ["ubuntu-latest"], bun run src/…`,
   * truncated by the UI, with the one part a person needs buried among the commands
   * and the runner. That string is also what a failing check reports itself as.
   */
  test("a matrix check names itself by its entry, not by everything in it", () => {
    const jobs = load("atomaton-check.yml").jobs ?? {};
    for (const job of ["checks", "credentialled-checks"]) {
      expect(
        jobs[job]?.name,
        `${job} must name itself, or GitHub names it after every field of the entry`,
      ).toBe(`${job} (\${{ matrix.name }})`);
    }
  });

  /**
   * A job-level `if:` has no `steps` context, and GitHub refuses the WHOLE FILE when
   * one references it: the run fails in zero seconds with no jobs and no log, and the
   * only thing that says why is a validation message on the run's page. Nothing in
   * this repository runs a workflow before it is pushed, so the first execution IS
   * production.
   *
   * The step's value is what the job publishes as its own output, so the two are the
   * same fact — `needs.<job>.outputs.<name>` is the reachable spelling. Only job-level
   * `if:` is checked: a step's own `if:` is exactly where `steps.` belongs.
   */
  test("no job-level if: references steps., which a job cannot see", () => {
    const offenders: string[] = [];
    for (const file of files()) {
      for (const [job, definition] of Object.entries(load(file).jobs ?? {})) {
        const condition = definition.if;
        if (typeof condition === "string" && /\bsteps\./.test(condition)) {
          offenders.push(`${file}: job "${job}" -> ${condition}`);
        }
      }
    }
    expect(
      offenders,
      "a job-level if: cannot read steps. GitHub refuses the whole workflow file, and the run " +
        "fails in zero seconds with no jobs and no log. Read the job's own output instead: " +
        "needs.<job>.outputs.<name>.",
    ).toEqual([]);
  });

  /**
   * The merge method is declared in two places that cannot see each other, and a
   * disagreement is a hard failure rather than a silent one: GitHub blocks a merge
   * outright when the method a caller asks for is not one the ruleset allows, in the
   * one place an agent has no way to work around it.
   *
   * `--merge` is the method that keeps the released commit the reviewed one. It was
   * `--squash`, which wrote a new commit for every pull request, so a tag placed on
   * the branch's commits never became reachable and the approval was attached to a
   * commit that was not released.
   */
  test("the merge the shipped tool asks for is the merge the shipped ruleset allows", () => {
    const ruleset = JSON.parse(readFileSync("dist/.github/atomaton/rulesets/main.json", "utf8")) as {
      rules?: { type?: string; parameters?: { allowed_merge_methods?: string[] } }[];
    };
    const allowed = (ruleset.rules ?? [])
      .filter((rule) => rule.type === "pull_request")
      .flatMap((rule) => rule.parameters?.allowed_merge_methods ?? []);
    expect(allowed, "the shipped ruleset must pin a merge method").not.toEqual([]);

    // The tool is TypeScript in the deliverable and git sees one line per statement,
    // which detection can take for a binary. The gate is that the match COUNT is the
    // flag's, not the file's.
    const tool = readFileSync("dist/.github/atomaton-runtime/tools/mcp/github.ts", "utf8");
    const flags = [...tool.matchAll(/"--(merge|squash|rebase)"/g)].map((match) => match[1] ?? "");
    expect(flags, "exactly one merge method must be asked for").toHaveLength(1);
    const method = flags[0] ?? "";
    expect(
      allowed,
      `the tool merges with --${method} and the ruleset allows [${allowed}]. GitHub refuses ` +
        "a pull request whose method is not allowed, so this stops every agent merge.",
    ).toContain(method);
  });
});

/**
 * `atomaton-check` reads the machinery from the default branch, and runs the pull
 * request's tree.
 *
 * The two are one sentence apart and worth keeping apart. What DECIDES — the list of
 * checks, the environment setup, the definitions the tool servers are started from —
 * comes from the default branch, so a pull request cannot change what runs against
 * it. What RUNS is the pull request: its tree is the working directory, which is what
 * makes a check about the change at all.
 *
 * The failure this pins is the one the file had: a plan job that checked the pull
 * request out and read `checks` from it, beside a matrix that ran those commands. A
 * pull request could then add a job, give it a secret, and be handed it.
 */
describe("atomaton-check reads the machinery, never the pull request", () => {
  const checkSteps = (job: string): Step[] => stepsIn("atomaton-check.yml", job);

  // (a) Every job whose working tree is the pull request has the machinery beside
  // it, and nothing runs a script from the tree under review.
  test("every job that works in the pull request has the machinery beside it", () => {
    for (const job of ["checks", "atomaton-tools"]) {
      const checkout = checkSteps(job).find((candidate) => candidate.with?.path === "atomaton-machinery");
      expect(checkout, `${job}: a checkout into atomaton-machinery`).toBeDefined();
      expect(String(checkout?.with?.ref), `${job}: the machinery must be the default branch`).toContain(
        "default_branch",
      );
      for (const candidate of checkSteps(job)) {
        expect(
          executed(candidate),
          `${job}: ${candidate.name} must not run a script out of the pull request's tree`,
        ).not.toMatch(/(?<![\w/$}])\.github\/atomaton-runtime\//);
      }
    }
  });

  // (b) The plan job reads the default branch and nothing else. It is the one job
  // that decides what runs, so a checkout of the pull request here would be the pull
  // request writing its own job list.
  test("the job that plans the matrix checks out the default branch only", () => {
    const checkouts = checkSteps("plan-checks").filter((candidate) => candidate.uses?.startsWith("actions/checkout"));
    expect(checkouts, "the plan job checks something out").toHaveLength(1);
    expect(String(checkouts[0]?.with?.ref), "and it is the default branch").toContain("default_branch");
    expect(checkouts[0]?.with?.path, "into the workspace, where the plan reads it").toBeUndefined();
  });

  // (b2) A credentialed check runs in the DEFAULT BRANCH's tree, and sees the pull
  // request only at a path. This is the boundary a unified list could have quietly
  // lost: with the pull request as the working tree, `./scripts/check-cloud.sh` in a
  // credentialed entry resolves to whatever the pull request put at that path, and
  // runs it with the credential in the environment.
  test("a credentialed check's commands resolve against the default branch, not the pull request", () => {
    const checkouts = checkSteps("credentialled-checks").filter((candidate) =>
      candidate.uses?.startsWith("actions/checkout"),
    );
    expect(checkouts, "two checkouts: the tree the commands run in, and the data").toHaveLength(2);

    const worktree = checkouts.filter((candidate) => candidate.with?.path === undefined);
    expect(worktree, "exactly one checkout is the working tree").toHaveLength(1);
    expect(String(worktree[0]?.with?.ref), "and it is the default branch").toContain("default_branch");

    const data = checkouts.filter((candidate) => candidate.with?.path !== undefined);
    expect(data, "exactly one checkout is the pull request").toHaveLength(1);
    const pullRequestTree = String(data[0]?.with?.path);
    expect(pullRequestTree, "and it is not the workspace root").not.toBe(".");
    expect(
      data[0]?.with?.ref,
      "the head commit the dispatch names, which is the only tree this run may take from the pull request",
    ).toBe("${{ inputs.pr_head }}");

    const carrier = step(checkSteps("credentialled-checks"), "Run this check's commands");
    expect(carrier.env?.ATOMATON_PR_TREE, "the commands are handed it under its own name").toBe(
      `\${{ github.workspace }}/${pullRequestTree}`,
    );
    expect(
      carrier.env?.ATOMATON_MACHINERY_ROOT,
      "and no root is exported: this job's own checkout IS the default branch",
    ).toBeUndefined();
  });

  // (c) and (d) A secret reaches the job of the entry that named it, by a computed
  // key — the generated file cannot know what a project called its token, and
  // `secrets[NAME]` is the only way to read one by a name that arrived as data. A
  // check that named none runs in a step with no slots at all, not empty ones:
  // emptiness is a fact about today's configuration, absence is a property of the
  // workflow.
  test("a check's credentials are the ones its own entry named", () => {
    const uncredentialled = step(checkSteps("checks"), "Run this check's commands");
    expect(
      Object.keys(uncredentialled.env ?? {}).filter((name) => name.startsWith(SECRET_SLOT_PREFIX)),
      "a check that named no secret has nowhere to put one",
    ).toEqual([]);
    expect(uncredentialled.env?.[SECRET_NAMES_VAR], "and it does not carry the names either").toBeUndefined();
    expect(uncredentialled.env?.GH_TOKEN, "github.token is the run's own, not a repository secret").toBe(
      "${{ github.token }}",
    );

    const credentialled = step(checkSteps("credentialled-checks"), "Run this check's commands");
    for (let slot = 0; slot < SECRET_SLOTS; slot++) {
      expect(credentialled.env?.[`${SECRET_SLOT_PREFIX}${slot}`], `slot ${slot}`).toBe(
        `\${{ secrets[matrix.secrets[${slot}]] }}`,
      );
    }
    expect(credentialled.env?.[SECRET_NAMES_VAR]).toBe("${{ toJSON(matrix.secrets) }}");
  });

  // The required context is `atomaton-check`, and it reads the planning job too. The
  // two matrices are SKIPPED when a list could not be read, and a verdict that read
  // only them would call a malformed `checks` a pass — the required check green over
  // a pull request whose checks never ran.
  test("the verdict reads the job that planned the matrix, and the plan publishes one list per job", () => {
    const verdict = load("atomaton-check.yml").jobs?.[CHECK_JOB_NAME];
    expect(verdict?.needs, "the planning job is one of the verdict's dependencies").toContain("plan-checks");
    expect(
      verdict?.steps?.find((candidate) => candidate.name === "Report the verdict of every check job")?.env?.PLAN_RESULT,
      "and its result is one of the verdicts read",
    ).toBe("${{ needs.plan-checks.result }}");

    // The split decides which job an entry lands in, and the matrix is built from the
    // output, so the output is what has to be checked.
    const plan = load("atomaton-check.yml").jobs?.["plan-checks"];
    expect(plan?.outputs?.uncredentialled, "one output per list").toBe(
      "${{ steps.split.outputs.uncredentialled }}",
    );
    expect(plan?.outputs?.credentialled).toBe("${{ steps.split.outputs.credentialled }}");
  });
});

/** One `GITHUB_OUTPUT` file, as the values a later step would read. */
function outputsOf(file: string): Record<string, string> {
  const values: Record<string, string> = {};
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const at = line.indexOf("=");
    if (at > 0) values[line.slice(0, at)] = line.slice(at + 1);
  }
  return values;
}

/**
 * A step's body RUN against a machinery root that does not have its script, with `git`
 * and `bun` stubbed.
 *
 * `git` is the stub because the question is what the body decides, not whether this
 * machine can reach a repository: the three answers it can get are "the commit is
 * fetchable and carries the path", "it does not carry it", and "it cannot be fetched at
 * all". `bun` is the stub because a degrade means, precisely, that it was never called.
 *
 * Which tree the machinery is, is the carrier's call — `WORKTREE_MACHINERY` for the plan
 * job (its checkout IS the default branch, so the root is `.`) and `EXPORTED_MACHINERY`
 * for the tools job (the moved checkout, named in `ATOMATON_MACHINERY_ROOT`). The
 * pathspec the body derives has to come out as the same repository-relative one in both
 * arrangements, which is what the stub answers.
 */
function runArrival(
  body: string,
  deployed: string,
  scenario: { prHead: string; present?: boolean; carried?: boolean; fetchable?: boolean; exportedRoot?: boolean },
): { status: number | null; stdout: string; outputs: Record<string, string>; bun: boolean } {
  const root = mkdtempSync(join(tmpdir(), "script-arrival-"));
  const bin = join(root, "bin");
  mkdirSync(bin, { recursive: true });
  if (scenario.present) {
    mkdirSync(join(root, dirname(deployed)), { recursive: true });
    writeFileSync(join(root, deployed), "// the script\n");
  }
  writeFileSync(
    join(bin, "git"),
    [
      "#!/bin/bash",
      'case "$*" in',
      `  *" fetch "*) exit ${scenario.fetchable === false ? 1 : 0} ;;`,
      `  *" cat-file -e FETCH_HEAD:${deployed}"*) exit ${scenario.carried ? 0 : 1} ;;`,
      "  *) exit 1 ;;",
      "esac",
      "",
    ].join("\n"),
    { mode: 0o755 },
  );
  writeFileSync(join(bin, "bun"), '#!/bin/bash\necho "bun $*"\n', { mode: 0o755 });
  const output = join(root, "output");
  writeFileSync(output, "");
  try {
    const r = spawnSync("bash", ["-e", "-o", "pipefail", "-c", body], {
      cwd: root,
      encoding: "utf8",
      env: {
        // `hermeticEnv()` rather than `...process.env`: the body spawns nothing itself,
        // but the stub `git` and `bun` are children and must not inherit a run's
        // `GIT_DIR`, which overrides the temp `cwd` every path here is relative to.
        ...hermeticEnv(),
        PATH: `${bin}:${process.env.PATH ?? ""}`,
        PR_HEAD: scenario.prHead,
        GITHUB_OUTPUT: output,
        // The plan job's root is `.` and the tools job's is the moved checkout: each
        // carrier is run in its own, which is the one arrangement it has at runtime.
        ...(scenario.exportedRoot ? { ATOMATON_MACHINERY_ROOT: root } : {}),
      },
    });
    const bun = (r.stdout ?? "").includes("bun ");
    return { status: r.status, stdout: r.stdout ?? "", outputs: outputsOf(output), bun };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

/**
 * A script the machinery does not have is MEASURED against the pull request, not
 * assumed away.
 *
 * Both steps that run a script out of the machinery checkout used to answer "not there"
 * with a warning and `exit 0`, which made the state that matters — the script is missing
 * from the machine, so the check did not run — a line of prose in a log, identical for
 * the update pull request that carries the script and for the unrelated pull request that
 * carries nothing. The second passed green with no check having run at all.
 *
 * So both are run here. The update pull request's case has to stay green, because a
 * default branch that predates the file is exactly what checks that pull request; every
 * other case has to fail, because nothing else puts the script back.
 */
describe("a script the machinery is missing is measured against the pull request", () => {
  /** The two steps that run a script the default branch may not have yet. */
  const carriers = [
    {
      job: "plan-checks",
      name: "Read `checks`",
      deployed: ".github/atomaton-runtime/scripts/plan-checks.ts",
      // What the plan step owes the matrices it publishes for.
      publishesEmptyList: true,
      // The plan job's working tree IS the machinery: `WORKTREE_MACHINERY`.
      exportedRoot: false,
    },
    {
      job: "atomaton-tools",
      name: "Check the tool servers against their guards",
      deployed: ".github/atomaton-runtime/scripts/check-live-tools.ts",
      publishesEmptyList: false,
      // The tools job names the moved checkout every script step reads, so the body
      // resolves its root from `ATOMATON_MACHINERY_ROOT` — an export `machinerySteps()`
      // guarantees before this step can run.
      exportedRoot: true,
    },
  ] as const;

  const bodyOf = (carrier: (typeof carriers)[number]): string =>
    executed(step(stepsIn("atomaton-check.yml", carrier.job), carrier.name));

  const stepOf = (carrier: (typeof carriers)[number]): Step =>
    step(stepsIn("atomaton-check.yml", carrier.job), carrier.name);

  test("the measurement is one commit's tree, read and never checked out", () => {
    for (const carrier of carriers) {
      expect(stepOf(carrier).env?.PR_HEAD, `${carrier.job}: the dispatched head, not a branch`).toBe(
        "${{ inputs.pr_head }}",
      );
      const body = bodyOf(carrier);
      const git = [...body.matchAll(/\bgit\s+(?:-C\s+"[^"]*"\s+)?([a-z][a-z-]*)/g)].map((match) => match[1]);
      expect(new Set(git), `${carrier.job}: the pull request is read as data, never checked out`).toEqual(
        new Set(["fetch", "cat-file"]),
      );
      expect(body, `${carrier.job}: one commit by SHA, with no tags and no branch`).toContain(
        "fetch --no-tags origin",
      );
      // The pathspec itself is asserted by being RUN below: the stubbed `git` only
      // answers for the deployed path, so a body that asked about any other one would
      // fail the scenario the script's carrier has to pass.
      expect(body, `${carrier.job}: and asks that commit for the script's own path`).toContain(
        'cat-file -e "FETCH_HEAD:$DEPLOYED"',
      );
      expect(body, `${carrier.job}: off the path the step reads the script by`).toContain(
        '${SCRIPT#"$MACHINERY"/}',
      );
    }
    // The plan job stays one checkout of the default branch (the test above), which is
    // what makes the two `git` commands here the whole of its contact with the pull
    // request.
  });

  test("a machinery root that has the script runs it, and measures nothing", () => {
    for (const carrier of carriers) {
      const run = runArrival(bodyOf(carrier), carrier.deployed, {
        prHead: "abc1234",
        present: true,
        ...(carrier.exportedRoot ? { exportedRoot: true } : {}),
      });
      expect(run.status, `${carrier.job}: the ordinary path is untouched`).toBe(0);
      expect(run.bun, `${carrier.job}: the script itself ran`).toBe(true);
      expect(run.outputs, `${carrier.job}: and nothing was degraded`).not.toHaveProperty("degraded");
    }
  });

  test("a pull request that does not carry the script fails with what did not run", () => {
    for (const carrier of carriers) {
      const run = runArrival(bodyOf(carrier), carrier.deployed, {
        prHead: "abc1234",
        carried: false,
        ...(carrier.exportedRoot ? { exportedRoot: true } : {}),
      });
      expect(run.status, `${carrier.job}: an unrelated pull request must not pass with nothing run`).toBe(1);
      expect(run.bun, `${carrier.job}: and the script was not run`).toBe(false);
      expect(run.stdout).toContain("::error::");
      expect(run.stdout, `${carrier.job}: naming the path that is missing`).toContain(carrier.deployed);
      expect(run.stdout, `${carrier.job}: and how it is repaired`).toContain("Recover by deploying");
      expect(run.outputs, `${carrier.job}: nothing is recorded as degraded`).not.toHaveProperty("degraded");
    }
  });

  test("a pull request that carries the script skips, and says so where the verdict can count it", () => {
    for (const carrier of carriers) {
      // Each job resolves its own tree — the plan job's `.` or the moved checkout the
      // tools job names in `ATOMATON_MACHINERY_ROOT` — and the pathspec has to be the
      // same repository-relative one out of either. The stub only answers for the
      // deployed path, so a wrongly derived one fails this scenario.
      const run = runArrival(bodyOf(carrier), carrier.deployed, {
        prHead: "abc1234",
        carried: true,
        ...(carrier.exportedRoot ? { exportedRoot: true } : {}),
      });
      expect(run.status, `${carrier.job}: this is the change that adds it`).toBe(0);
      expect(run.bun, `${carrier.job}: the script is still not run`).toBe(false);
      expect(run.stdout).toContain("::warning::");
      expect(run.outputs.degraded, `${carrier.job}: the degrade is a value, not only a warning`).toContain(
        `no ${basename(carrier.deployed)} on the machinery root`,
      );
      if (carrier.publishesEmptyList) {
        expect(run.outputs.jobs, "and the matrices are published empty").toBe("[]");
      }
    }
  });

  test("a run that cannot be measured fails closed", () => {
    for (const carrier of carriers) {
      const at = carrier.exportedRoot ? { exportedRoot: true } : {};
      // An inputless dispatch: there is no head commit to ask any question about.
      const unmeasurable = runArrival(bodyOf(carrier), carrier.deployed, { prHead: "", ...at });
      expect(unmeasurable.status, `${carrier.job}: no pr_head is not a reason to pass`).toBe(1);
      expect(unmeasurable.stdout).toContain("::error::");
      expect(unmeasurable.outputs).not.toHaveProperty("degraded");

      // A commit this clone cannot fetch answers nothing either, and silence there
      // would be the same green over a check that never ran.
      const unfetchable = runArrival(bodyOf(carrier), carrier.deployed, {
        prHead: "abc1234",
        carried: true,
        fetchable: false,
        ...at,
      });
      expect(unfetchable.status, `${carrier.job}: a failed measurement is a failure`).toBe(1);
      expect(unfetchable.stdout).toContain("::error::");
    }
  });

  test("a permitted degrade reaches the verdict as a number, and an ordinary run counts zero", () => {
    const jobs = load("atomaton-check.yml").jobs;
    expect(jobs?.["plan-checks"]?.outputs?.degraded, "the plan job carries what its step recorded").toBe(
      "${{ steps.plan.outputs.degraded }}",
    );
    expect(jobs?.["atomaton-tools"]?.outputs?.degraded, "and the tool job, which is not a matrix").toBe(
      "${{ steps.check-tools.outputs.degraded }}",
    );

    const verdict = step(jobs?.[CHECK_JOB_NAME]?.steps ?? [], "Report the verdict of every check job");
    expect(verdict.env?.PLAN_DEGRADED).toBe("${{ needs.plan-checks.outputs.degraded }}");
    expect(verdict.env?.TOOLS_DEGRADED).toBe("${{ needs.atomaton-tools.outputs.degraded }}");

    const counted = (env: Record<string, string>): { status: number | null; stdout: string } =>
      spawnSync("bash", ["-e", "-o", "pipefail", "-c", verdict.run ?? ""], {
        encoding: "utf8",
        env: { ...hermeticEnv(), ...env },
      });

    const ordinary = counted({
      PLAN_RESULT: "success",
      CHECKS_RESULT: "success",
      CREDENTIALLED_CHECKS_RESULT: "skipped",
      TOOLS_RESULT: "success",
    });
    expect(ordinary.status, "an ordinary run passes").toBe(0);
    expect(ordinary.stdout, "and it says zero rather than saying nothing").toMatch(/degraded plans:\s+0/);
    expect(ordinary.stdout).toMatch(/degraded tool checks:\s+0/);

    const degraded = counted({
      PLAN_RESULT: "success",
      CHECKS_RESULT: "skipped",
      CREDENTIALLED_CHECKS_RESULT: "skipped",
      TOOLS_RESULT: "skipped",
      PLAN_DEGRADED: "no plan-checks.ts on the machinery root; this change carries it",
      TOOLS_DEGRADED: "no check-live-tools.ts on the machinery root; this change carries it",
    });
    expect(degraded.status, "a measured degrade is still a pass").toBe(0);
    expect(degraded.stdout).toMatch(/degraded plans:\s+1 \(no plan-checks\.ts on the machinery root/);
    expect(degraded.stdout).toMatch(/degraded tool checks:\s+1 \(no check-live-tools\.ts on the machinery root/);
  });
});

/**
 * The way in for a person's pull request, and the reason it is a workflow of its own.
 *
 * A `pull_request` trigger on `atomaton-check` took the WORKFLOW FILE — and every
 * script that file names — from the pull request's own branch, so the change being
 * judged decided how it was judged. A self-applied release across a rename failed on
 * exactly that. The entry point is `pull_request_target`, which always reads the base
 * branch's files, and its only job is to ask validation to look at the change; the
 * pull request is never checked out and never executed here.
 *
 * The failure this guards is quiet in both directions: an entry workflow that checked
 * the pull request out would be the old shape back under a new trigger, and one that
 * resolved the script from the checkout would run whatever the pull request put there.
 */
describe("a person's pull request reaches the checks without its own files being run", () => {
  const entry = load("atomaton-pr-entry.yml");

  test("it triggers on the base branch's copy of itself", () => {
    expect(entry.on?.pull_request_target, "the trigger that reads the base branch").toBeDefined();
    expect(entry.on?.pull_request, "and not the one that reads the pull request").toBeUndefined();
  });

  test("nothing it runs comes from the pull request", () => {
    const checkouts = Object.values(entry.jobs ?? {})
      .flatMap((job) => job.steps ?? [])
      .filter((candidate) => candidate.uses?.startsWith("actions/checkout"));
    expect(checkouts.length, "it checks something out").toBeGreaterThan(0);
    for (const checkout of checkouts) {
      expect(String(checkout.with?.ref), `a checkout of ${checkout.name}`).toContain("default_branch");
    }

    const scripts = Object.values(entry.jobs ?? {})
      .flatMap((job) => job.steps ?? [])
      .flatMap((candidate) => scriptsOf(candidate));
    expect(scripts, "it runs the machinery's validation hand-off").toContain("dispatch-pr-validation.ts");
    for (const candidate of Object.values(entry.jobs ?? {}).flatMap((job) => job.steps ?? [])) {
      // The checkout IS the default branch — asserted above, on the checkout — so the
      // machine this step runs is the one it checked out, spelled `./`. That is
      // `WORKTREE_MACHINERY`: a tree named at the call site rather than a shell default
      // that would have resolved anywhere the variable happened to be unset.
      if (scriptsOf(candidate).length === 0) continue;
      expect(
        executed(candidate),
        `${candidate.name} must run the machinery it checked out, not a path it guessed`,
      ).toContain(`"./${SCRIPTS_DIR}/`);
    }
    for (const candidate of Object.values(entry.jobs ?? {}).flatMap((job) => job.steps ?? [])) {
      expect(
        executed(candidate),
        `${candidate.name} must not reach into a pull request checkout`,
      ).not.toMatch(/pr_head|pull_request\.head/);
    }
  });

  /**
   * The hand-off is also the only thing that tells the person something is happening.
   * `asked-by-person` is the one bit validation reads before it posts "CI is running"
   * (`notifyCiWaiting`), and nothing else on this path sets it: lose the flag and the
   * run is still correct, still green when the checks pass, and silent for the minutes
   * in between -- which is the failure nobody reports.
   *
   * `--ask` must stay absent. It names the comment the take-down may delete when a
   * verdict dispatches nobody, and an opened pull request has no such comment; passing
   * an id here would make the take-down gate reachable on a thread that never asked.
   */
  test("it tells validation that a person is the one waiting", () => {
    const handOff = step(stepsIn("atomaton-pr-entry.yml", "hand-off"), "Hand the pull request to validation");
    expect(argument(handOff, "--asked-by-person"), "the wait is worth a comment on this thread").toBe("true");
    expect(argument(handOff, "--ask"), "no comment asked for this run, so none may be taken down").toBeUndefined();
  });
});
