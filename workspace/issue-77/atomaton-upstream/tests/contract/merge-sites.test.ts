/**
 * merge-sites.test.ts — nothing may make a merge behind
 * `adapters/github/merge-execution.ts`.
 *
 * ## The failure this exists for
 *
 * One fact was enforced in one of the three places that merged. "An agent may not
 * merge a pull request that changes the machinery it runs on" lived in `merge_pr`,
 * which gathered the signals and called `decideMergeReadiness` before it merged. The
 * update machinery waited for the required check and then ran `gh pr merge`; the
 * release workflow waited for the same check in bash and ran `gh pr merge` from a
 * step. Neither asked, so a change to what "may be merged" means reached one caller
 * out of three — and nothing could see the set, which is what this test is: the place
 * a fourth has to pass through.
 *
 * The merge call is now in one module, and that module reaches it only after a
 * verdict. Two shapes of bypass remain, and both are checked here: another place
 * writing the same argv, and a workflow step doing it from bash where no module can
 * reach.
 *
 * A third — the GraphQL `mergePullRequest` mutation — has no caller today. It is
 * checked anyway: it is the other way to merge, it is one line, and the test that
 * notices is the one written before the line is.
 */
import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

/** Written this way for the reason `generated-workflows.test.ts` does: a literal newline in a source file here is a CRLF. */
const NEWLINE = String.fromCharCode(10);

/**
 * The one module allowed to build the command.
 *
 * Not "who may merge" — three callers legitimately do, and each of them says who it
 * is (`actor`) and why. What is drawn here is "who may write the call", so a merge is
 * a call to a named function rather than an argv nobody else can see.
 */
const MAY_BUILD_THE_CALL = "src/adapters/github/merge-execution.ts";

/**
 * The merge sites this test cannot hold yet, each with the issue that removes it.
 *
 * One entry, and it is not a hole: the release workflow merges from bash because the
 * App an agent pushes with cannot write a file under `.github/workflows/` — GitHub
 * refuses the push outright, so the one-line change that moves that merge into
 * `merge-pr.ts` cannot be delivered by a run. #875 is the permission, and the same
 * issue carries the line.
 *
 * The entry is checked in both directions, which is what keeps it from rotting:
 * anything merging that is not listed fails, and so does a listed workflow that has
 * stopped merging — the second is how the entry comes out, rather than being
 * remembered by somebody who was here.
 */
const DECLARED_BYPASS = new Map<string, string>([]);

/** Every `.ts` under `src/`, excluding tests. */
function sourceFiles(): string[] {
  return readdirSync("src", { recursive: true })
    .map(String)
    .map((name) => join("src", name).replaceAll("\\", "/"))
    .filter((path) => path.endsWith(".ts") && !path.endsWith(".test.ts"));
}

/**
 * The `run:` bodies of a workflow's steps, comment lines removed.
 *
 * The step bodies, not the file: a `#` line explaining what used to be here mentions
 * the command without being one, and a test that cannot tell them apart is one whose
 * next fix is to stop explaining things in comments.
 */
function stepBodies(yaml: string): string[] {
  type Document = { jobs?: Record<string, { steps?: { run?: string }[] }> };
  const document = Bun.YAML.parse(yaml) as Document;
  return Object.values(document.jobs ?? {})
    .flatMap((job) => job.steps ?? [])
    .map((step) => step.run ?? "")
    .map((body) =>
      body
        .split(NEWLINE)
        .filter((line) => !line.trimStart().startsWith("#"))
        .join(NEWLINE),
    );
}

describe("the places that make a merge", () => {
  test("only the shared merge module builds a `gh pr merge` command", () => {
    const offenders = sourceFiles()
      .filter((path) => path !== MAY_BUILD_THE_CALL)
      .filter((path) => /"pr"\s*,\s*"merge"/.test(readFileSync(path, "utf8")));

    expect(
      offenders,
      `these build their own merge instead of calling executeMerge, so nothing asks whether it is allowed: ${offenders.join(", ")}`,
    ).toEqual([]);
  });

  test("nothing merges through the GraphQL API", () => {
    const offenders = sourceFiles().filter((path) => /\bmergePullRequest\b/.test(readFileSync(path, "utf8")));

    expect(
      offenders,
      `these merge through GraphQL, which the verdict in merge-execution.ts never sees: ${offenders.join(", ")}`,
    ).toEqual([]);
  });

  /**
   * Every entrance to a merge is a call to the one module.
   *
   * Named rather than discovered, because the list IS the answer to "how many places
   * merge": `merge_pr` (an agent), the update machinery (applying a release) and
   * `merge-pr.ts` (the release workflow, which used to do it from bash). A fourth
   * entrance that skips this list is caught by the first test; one that is added and
   * forgot to call the module is caught here.
   */
  test("every entrance to a merge goes through that module", () => {
    const entrances = [
      "src/entrypoints/tools/mcp/lib/github/merge.ts",
      "src/entrypoints/machinery/update-atomaton.ts",
      "src/entrypoints/machinery/merge-pr.ts",
    ];
    const notCalling = entrances.filter((path) => !readFileSync(path, "utf8").includes("executeMerge("));

    expect(notCalling, `these merge without the verdict: ${notCalling.join(", ")}`).toEqual([]);
  });

  /**
   * And the same for a workflow's own shell, which is where the second of the three
   * hid. A step that needs a merge calls `merge-pr.ts`; a step that builds its own has
   * no business doing it from bash, where the gate cannot reach.
   *
   * Both trees: `.github/workflows` is this repository's own — `release.yml` lives
   * there and is exactly the file this found — and `dist/.github/workflows` is what
   * adopters receive.
   */
  /** Every workflow, in either tree, whose own shell runs the merge. */
  function workflowsMergingFromBash(): string[] {
    const dirs = [".github/workflows", "dist/.github/workflows"].filter((dir) => existsSync(dir));
    expect(dirs.length, "no workflow tree to check: run `bun run synth` first").toBeGreaterThan(0);

    return dirs.flatMap((dir) =>
      readdirSync(dir)
        .filter((name) => name.endsWith(".yml"))
        .filter((name) =>
          stepBodies(readFileSync(join(dir, name), "utf8")).some((body) => /gh\s+pr\s+merge\b/.test(body)),
        )
        .map((name) => join(dir, name)),
    );
  }

  test("no workflow merges from its own bash", () => {
    const offenders = workflowsMergingFromBash().filter((path) => !DECLARED_BYPASS.has(path));

    expect(
      offenders,
      `these merge from bash, so nothing asks before they do: ${offenders.join(", ")}`,
    ).toEqual([]);
  });

  /**
   * The other direction, without which a declared bypass outlives its reason: once the
   * workflow stops merging from bash, the entry has to go. A stale entry would happily
   * allow the next one, which is the failure the list exists to prevent.
   */
  test("a declared bypass is still one, and leaves the list when it stops being one", () => {
    const merging = workflowsMergingFromBash();
    const stale = [...DECLARED_BYPASS.keys()].filter((path) => !merging.includes(path));

    expect(
      stale,
      `these no longer merge from bash, so their DECLARED_BYPASS entry is stale and must be deleted: ${stale.join(", ")}`,
    ).toEqual([]);
  });
});
