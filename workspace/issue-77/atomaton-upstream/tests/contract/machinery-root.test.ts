/**
 * machinery-root.test.ts — one place resolves which tree the machinery is in.
 *
 * ## The failure this exists for
 *
 * Every path in `domain/machinery/machinery-layout.ts` is relative, and what they resolve
 * against was worked out in three places by hand:
 *
 *   `adapters/runner/config.ts`             `root ? `${root}/${CONFIG_FILE}` : CONFIG_FILE`
 *   `check-live-tools.ts`       `process.env.ATOMATON_MACHINERY_ROOT?.trim() || "."`
 *   `write-metrics-report.ts`   the same line again
 *
 * with the variable's name typed out beside each, and beside five more spellings in
 * the shell the workflow generator writes. Three answers to one question, differing
 * in what an unset value means, and no way for them to change together.
 *
 * What makes it worth a test rather than a tidy-up is what the variable decides.
 * Whether the tree it names may be believed is a property of the JOB — the runner
 * sets it so a pull request cannot choose which agent reviews it, and
 * `atomaton-check` leaves it unset so a pull request's own arm reads its own
 * commands. A fourth reader that resolved it slightly differently would be choosing
 * a trust level while looking like a path join.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { MACHINERY_ROOT_VAR } from "../../src/domain/machinery/machinery-layout.ts";
import { scriptFile } from "../../src/workflows/actions/script-call.ts";

/**
 * Where the name is declared, and where it is read.
 *
 * Nothing else spells it — not even the module that resolves it, which imports the
 * constant and indexes `process.env` with it.
 */
const DECLARES_IT = "src/domain/machinery/machinery-layout.ts";
const RESOLVES_IT = "src/adapters/runner/machinery.ts";

/** Every `.ts` under `src/`, tests excluded. */
function sourceFiles(): string[] {
  return readdirSync("src", { recursive: true })
    .map(String)
    .map((name) => join("src", name).replaceAll("\\", "/"))
    .filter((path) => path.endsWith(".ts") && !path.endsWith(".test.ts"));
}

/**
 * The lines that are code.
 *
 * Comments are left out on purpose: four file headers explain this variable, and they
 * should. What must not spread is a line that USES the name — a second resolution, or
 * a shell string with it typed in.
 */
function codeLines(source: string): string[] {
  return source
    .split(String.fromCharCode(10))
    .map((line) => line.trim())
    .filter((line) => !line.startsWith("*") && !line.startsWith("//") && !line.startsWith("/*"));
}

describe("which tree the machinery is in", () => {
  test("only one module names the variable in code", () => {
    const named = sourceFiles()
      .filter((path) => path !== DECLARES_IT)
      .filter((path) => codeLines(readFileSync(path, "utf8")).some((line) => line.includes(MACHINERY_ROOT_VAR)));

    expect(
      named,
      `import MACHINERY_ROOT_VAR instead of spelling it: ${named.join(", ")}`,
    ).toEqual([]);
  });

  test("only one module reads it from the environment", () => {
    const reads = sourceFiles().filter((path) =>
      /process\.env\s*[.[]\s*(MACHINERY_ROOT_VAR|["']?ATOMATON_MACHINERY_ROOT)/.test(readFileSync(path, "utf8")),
    );

    expect(
      reads,
      `use machineryRoot()/machineryPath() instead of resolving it again: ${reads.join(", ")}`,
    ).toEqual([RESOLVES_IT]);
  });
});

/**
 * The generated text names which tree each script comes from, and the shape that named
 * nothing is gone.
 *
 * `script-call.ts` used to write `${ATOMATON_MACHINERY_ROOT:-.}` into every command,
 * so a step in a job that had not exported the variable resolved the machinery to its
 * own working tree — silently, and on a pull request that is the pull request's own
 * copy of the scripts that judge it. Two forms replaced it, both of them the default
 * branch: `WORKTREE_MACHINERY` (`.` — the job's checkout IS that tree, and
 * `defaultBranchCheckout()` is what makes it so) and `EXPORTED_MACHINERY`
 * (`${ATOMATON_MACHINERY_ROOT:?...}`, which fails a step that runs before the export).
 *
 * The type makes a third form uncompilable, so what these two tests hold is the other
 * half: that nothing writes the checkout by hand either. A checkout whose ref is typed
 * out is one that can name a different ref — and `pull_request_target`'s is the pull
 * request's base branch, which on a stacked pull request is its parent's, not the
 * default branch.
 */
describe("the tree a generated step runs from", () => {
  /** Every source file under `src/workflows/`, which is what a generated workflow is made of. */
  function workflowSources(): string[] {
    return sourceFiles().filter((path) => path.startsWith("src/workflows/"));
  }

  test("nothing falls back to the working tree when the machinery root is unset", () => {
    // Two spellings for one shape: the variable typed out, and the variable reached
    // through the constant. Both mean "the working tree if nothing set this", and
    // neither is expressible any more.
    const shims = ["${" + MACHINERY_ROOT_VAR + ":-", "${MACHINERY_ROOT_VAR}:-"];
    const offenders = workflowSources().filter((path) =>
      codeLines(readFileSync(path, "utf8")).some((line) => shims.some((shim) => line.includes(shim))),
    );

    expect(
      offenders,
      `name the tree instead — WORKTREE_MACHINERY or EXPORTED_MACHINERY: ${offenders.join(", ")}`,
    ).toEqual([]);
  });

  /**
   * The third form is not writable, and the check on that is the compiler.
   *
   * `@ts-expect-error` fails `bun run typecheck` when the line stops being an error, so
   * widening the union — or taking a plain `string` again, which is how a
   * `${ATOMATON_MACHINERY_ROOT:-.}` came to be passed around — breaks the build rather
   * than a workflow.
   */
  test("a tree that might be unset is not expressible", () => {
    const maybe = () => {
      // @ts-expect-error a bare string is not a MachineryTree
      return scriptFile("${ATOMATON_MACHINERY_ROOT:-.}", { runtimePath: "x.ts" });
    };
    expect(maybe).toBeInstanceOf(Function);
  });

  test("every checkout of the default branch goes through the one module", () => {
    // A checkout that is data says so by naming the module's `dataCheckout`, and one
    // that IS the default branch by `defaultBranchCheckout`; neither can be written as
    // an empty object, and neither spells the ref.
    const bare = workflowSources().filter((path) =>
      codeLines(readFileSync(path, "utf8")).some((line) => line.includes("new ActionsCheckoutV4({})")),
    );
    expect(bare, `use defaultBranchCheckout()/dataCheckout(): ${bare.join(", ")}`).toEqual([]);

    const typedOut = workflowSources().filter((path) =>
      codeLines(readFileSync(path, "utf8")).some((line) => /ref:\s*"[^"]*github\.event\.repository\.default_branch/.test(line)),
    );
    expect(typedOut, `use defaultBranchCheckout()/machinerySteps(): ${typedOut.join(", ")}`).toEqual([]);
  });
});
