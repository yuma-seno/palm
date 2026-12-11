/**
 * script-call.ts — Type-safe(r) invocation of the one-shot TS scripts in
 * `src/entrypoints/machinery/` (deployed under `.github/atomaton-runtime/scripts/`
 * by `build-dist.ts`) from inside a workflow step's `run:` bash.
 *
 * NOT `.github/atomaton/tools/scripts/`, which this file used to name. That is a
 * real, different tree -- the MCP servers and the `before_tool` hook, which
 * `build-dist.ts` deploys separately and chmods executable for the agent's own
 * process to spawn. These workflow scripts are invoked by workflow steps and
 * never by the agent. Two trees with two trust stories, and this is the comment
 * a reader consults to find the file.
 *
 * Every call site imports the script's own `ref` (see
 * `../../entrypoints/machinery/lib/script-ref.ts`) -- a real value, derived from the
 * script's `import.meta.url`, so there is only ONE thing identifying the
 * script (the import itself) and the deployed path is never hand-typed at
 * all. `scriptCommand()`/`scriptCommandWithArgs()` just turn that `ref` (and,
 * for the latter, a typed `args` object checked directly against the
 * script's own `Args` interface) into the `bun run ...` command string.
 *
 * ## Which tree, as an argument
 *
 * Every function here takes a [`MachineryTree`] first, so the call says out loud
 * whether the script comes from the job's own working tree or from a checkout moved
 * out of it. It used to be `${ATOMATON_MACHINERY_ROOT:-.}`: a shell default, which
 * silently meant "the working tree" in any job that had not exported the variable.
 * A new job added without the export then ran whatever its own checkout carried --
 * and on a pull request that is the pull request's copy of the machinery, deciding
 * how the pull request is judged.
 *
 * There is no third form, and the type is what enforces it. The union has two
 * members, no function here has a fallback branch, and a bare `string` does not
 * fit: a value that resolved one way when the variable was set and another when it
 * was not can only be added by changing every signature below.
 */
import { toArgv } from "../../entrypoints/machinery/lib/cli.ts";
import { MACHINERY_ROOT_VAR } from "../../domain/machinery/machinery-layout.ts";
import type { ScriptRef } from "../../entrypoints/machinery/lib/script-ref.ts";

/**
 * Which tree a step's machinery script is read from.
 *
 * Exactly two, and both of them are the default branch: what differs is how the job
 * got it, not which tree it may believe. See `machinery-checkout.ts` for the
 * checkout that produces each.
 */
export type MachineryTree = "worktree" | "exported";

/**
 * The job's working tree IS the machinery.
 *
 * Its checkout is the default branch, so `.` is the deployed tree and no variable
 * has to be exported for the path to resolve. Use with
 * `defaultBranchCheckout()`.
 */
export const WORKTREE_MACHINERY: MachineryTree = "worktree";

/**
 * The machinery was checked out beside the work tree and moved out of it, and its
 * path exported as `ATOMATON_MACHINERY_ROOT`. Use with `machinerySteps()`.
 *
 * `:?` rather than `:-`: a step that runs before the export is a wiring mistake, and
 * a missing export is a failed run that names the variable -- not a silent fallback
 * to the work tree.
 */
export const EXPORTED_MACHINERY: MachineryTree = "exported";

/** What `${ATOMATON_MACHINERY_ROOT:?...}` says when the export never happened. */
const NOT_EXPORTED = "the machinery checkout step has not run";

/** The root of a tree, as shell that resolves when the step runs. */
export function machineryRoot(tree: MachineryTree): string {
  switch (tree) {
    case "worktree":
      return ".";
    case "exported":
      return `\${${MACHINERY_ROOT_VAR}:?${NOT_EXPORTED}}`;
  }
}

/**
 * A layout-relative path — `AGENT_DEFINITIONS_DIR`, a hook, a script — under the
 * machinery of `tree`, as shell. Unquoted, for a caller that supplies its own.
 */
export function machineryPath(tree: MachineryTree, relative: string): string {
  return `${machineryRoot(tree)}/${relative}`;
}

/**
 * A deployed script's path, as shell that resolves against the machinery root at run
 * time — the one spelling of "where this script is", for a `run:` that has to test for
 * the file before running it.
 */
export function scriptFile(tree: MachineryTree, ref: { readonly runtimePath: string }): string {
  return `"${machineryPath(tree, ref.runtimePath)}"`;
}

/**
 * Build a `bun run <deployed-path>` command for a script driven by env vars or by
 * nothing at all.
 *
 * There is no positional-argv form, on purpose. The one script that took a dotted
 * config path and a default as bare argv had every call site spell its own copy of
 * the key and the fallback, so the typed readers were not the only source of what a
 * setting meant. Named flags (`scriptCommandWithArgs`) or a script that reads what it
 * needs itself are the two shapes left.
 */
export function scriptCommand(tree: MachineryTree, ref: ScriptRef<void>): string {
  return `bun run ${scriptFile(tree, ref)}`;
}

/**
 * Build a `bun run <deployed-path> --flag "value" ...` command for a script
 * whose CLI flags are a flat named-args object. `args` is checked directly
 * against the script's own exported `Args` interface via `ref`'s type
 * parameter -- no separate import of that interface needed at the call site.
 *
 * `TArgs extends object` (not `extends Record<string, ...>`) because plain
 * named-property interfaces (e.g. `export interface FooArgs { repo: string }`)
 * have no index signature and don't structurally satisfy a `Record<...>`
 * constraint -- same reasoning as `CustomAction`'s `TWith` in `base.ts`.
 */
export function scriptCommandWithArgs<TArgs extends object>(
  tree: MachineryTree,
  ref: ScriptRef<TArgs>,
  args: TArgs,
): string {
  const argv = toArgv(args as Record<string, string | number | boolean | undefined>);
  return `${scriptCommand(tree, { runtimePath: ref.runtimePath })} ${argv.join(" ")}`;
}
