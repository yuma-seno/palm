import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { WORKSPACE_PATH } from "../../src/domain/work/workspace.ts";

/**
 * The one path that code and prose both write out.
 *
 * Everything else that used to be checked here pinned how
 * `src/content/agent-definitions/*.md` and `src/content/prompt-template.md` put a
 * sentence, which is a convention's business and not a test's: an edit to the prose
 * is where a rule changes. These two hold no sentence. One holds two prose files to
 * a constant that lives in code, and the other refuses a shape — a variable
 * expansion — that reads as an empty directory once it is unset.
 */
describe("the scratch workspace path", () => {
  /**
   * The scratch workspace's path is stated in more than one place and has to be one
   * path.
   *
   * `domain/work/workspace.ts` holds it, the runner mounts it there, the prompt template
   * tells the agent about it, and `bash`'s description repeats it. Both of
   * the last two, because a tool's own description was measured to carry more weight
   * than the same words in the system prompt -- and this sentence has to hold
   * at the moment the agent is deciding where to put a file, which is when it is
   * reading the tool.
   *
   * A path that drifted in one of them would be an agent writing somewhere real,
   * being told it persists, and finding it gone -- the exact shape of failure the
   * workspace exists to remove.
   */
  test("the scratch workspace is named identically wherever an agent reads about it", () => {
    for (const file of ["src/content/prompt-template.md", "src/entrypoints/tools/mcp/shell.ts"]) {
      const text = readFileSync(file, "utf8");
      expect(text, `${file} must name the workspace`).toContain(WORKSPACE_PATH);
    }
  });

  /**
   * And nothing may tell an agent to expand a variable to find it. `ls
   * $SOMETHING_WORKSPACE` with the variable unset returns nothing, which reads
   * exactly like an empty directory -- so the failure and the ordinary case become
   * indistinguishable in the one place a model is looking. The path is written out.
   *
   * This watched for one spelling, `ATOMA_WORKSPACE`, which is the name the
   * variable would have had. Renaming the project left it watching for a string
   * nobody would write, which is a guard that cannot fail rather than a guard that
   * passes. The mistake has a shape -- a variable expansion with WORKSPACE in its
   * name -- and the shape is what is checked now, whatever the project is called.
   */
  test("the workspace is never named through a variable", () => {
    for (const file of ["src/content/prompt-template.md", "src/entrypoints/tools/mcp/shell.ts"]) {
      const expansions = readFileSync(file, "utf8").match(
        /\$\{?[A-Za-z_]*WORKSPACE[A-Za-z_]*\}?/g,
      );
      expect(
        expansions ?? [],
        `${file} names the workspace through a variable. Unset, it expands to nothing and ` +
          `reads as an empty directory; write the path out`,
      ).toEqual([]);
    }
  });
});
