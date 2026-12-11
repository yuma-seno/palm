/**
 * manual-update-route.test.ts — the by-hand upgrade route is the merge, or it is
 * not written down at all.
 *
 * ## The failure this exists for
 *
 * `docs/runtime/tasks/move-to-a-newer-release.md` said taking a release by hand was
 * "equivalent" to the workflow, and printed: download, `unzip -o`, `git diff`, and a
 * `git checkout -- .github/atomaton/config.yaml` for the rest. That is not the
 * workflow. `unzip -o` overwrites every path the archive holds, so an edit of the
 * adopter's to a file upstream also changed is replaced by upstream's copy with no
 * conflict to see, and the one file the recipe singled out for a `git checkout` was
 * `config.yaml` — the file whose both-sides collisions the update machinery reports,
 * since its plan has no per-path exception anywhere. So the page describing that
 * merge carried, one heading below, a recipe that exempted a file from it.
 *
 * The notice attributed the same commands to the workflow, in its own words
 * ("which is what the workflow automates"), and the two copies had already drifted
 * apart: the page's block had the `git checkout` line and the notice's did not, and
 * their comments disagreed about which root to run at.
 *
 * ## What is pinned, and why each one
 *
 * - **One source for the block.** The notice renders `handProcedureCommands`, and the
 *   page's appendix block must equal it line for line. Two copies of a procedure do
 *   not stay equal on their own — this pair did not.
 * - **The block merges.** The extract alone is the defect, so the merge has to come
 *   after it in the same block, and the release the tree came from has to be read
 *   from the commit: read from the worktree after the extract, it is the version
 *   being taken, and every merge would be "yours against itself".
 * - **It merges the release's file list, not the diff.** A diff cannot see two of
 *   the cases that matter: a path upstream added under a file of the adopter's (the
 *   extract leaves it untracked), and a path the adopter deleted that the release
 *   still ships (extracted, it comes back over a deletion the plan keeps). The
 *   machinery's plan walks the release's manifest, so the block does too.
 * - **The labels are the update's, by value and not only by shape.** A person
 *   resolves markers, and the update labels them by the whole path —
 *   `.github/atomaton/config.yaml (ours)` — because `applyPlan` passes `path` to
 *   `mergeFile`. It passed `basename(path)` until #881: `SKILL.md` is one per
 *   skill, so a name alone did not say which file a marker was in. A block
 *   spelling a different label writes markers a person cannot match against the
 *   update's, which is the one thing the labels are for. The comparison below
 *   therefore runs a real `applyPlan`, not `mergeFile` with a label this test
 *   chose.
 * - **The page still says it.** The prose is the part that stops the next editor
 *   from writing "equivalent" again, which is how this started.
 *
 * What this cannot see: whether the block still works. Nothing here runs it — a
 * shell guard refuses `git init` to an agent, and the block would need a repository
 * and two release assets. It was replayed by hand against a throwaway repository
 * (the block lifted from the page, the two `gh release download` lines swapped for
 * fixture zips) before it was written: take, skip, merge, clean merge, keep, add,
 * a path the tree deleted, and a path upstream deleted all landed where the plan
 * says they should, markers and labels included.
 */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handProcedureCommands, noticeBody } from "../../src/entrypoints/machinery/notify-new-release.ts";
import { applyPlan } from "../../src/entrypoints/machinery/lib/update-apply.ts";
import { planUpdate } from "../../src/domain/machinery/update-plan.ts";

const DOC = "docs/runtime/tasks/move-to-a-newer-release.md";
const doc = readFileSync(DOC, "utf8");

/** The page's by-hand appendix, from its heading to the end of the file. */
const appendix = doc.slice(doc.indexOf("## Appendix: by hand"));

/** The appendix's first fenced block: the procedure an adopter copies. */
const fence = /```bash\n([\s\S]*?)```/.exec(appendix)?.[1] ?? "";

/** The version the block takes, which is what the two copies are compared through. */
const namedTag = /^gh release download (v\S+) -R /m.exec(fence)?.[1] ?? "";

/** The body of a notice whose plan was NOT computed — the shape that has to keep the block. */
const notice = noticeBody({
  localVersion: "v0.1.0",
  latestVersion: "v0.2.0",
  window: null,
  windowWhy: "the releases could not be read",
  markedReleases: null,
  removed: null,
  removedWhy: "the assets could not be read",
  plan: null,
  planWhy: "the assets could not be read",
  autoUpdateFailure: null,
});

describe("the by-hand upgrade route", () => {
  test("the page still has its appendix, and the block names the release it takes", () => {
    expect(doc, `${DOC} must still have the by-hand section this whole file is about`).toContain(
      "## Appendix: by hand",
    );
    expect(namedTag, "without a version in the block there is nothing to compare the copies through").toMatch(/^v\S+$/);
  });

  /**
   * The single source, checked from both ends: the page renders what the function
   * writes, and the notice renders the same function. Fixing one copy and not the
   * other is how the `git checkout` line survived in one of them.
   */
  test("the page's block is the notice's block, line for line", () => {
    expect(fence.trimEnd().split("\n")).toEqual(handProcedureCommands(namedTag));

    const command = handProcedureCommands("v0.2.0");
    expect(notice, "the notice must render that block for the release it announces").toContain(
      ["```bash", ...command, "```"].join("\n"),
    );
  });

  /**
   * The extract is the part that overwrites. What makes the route a merge is what
   * comes after it, and against a base read from the commit: the worktree's
   * `.github/atomaton-release.json` is upstream's copy by then, so a base read there
   * would be the release being taken and every path would merge against itself.
   */
  test("it extracts, then merges, against the release the commit records", () => {
    const block = handProcedureCommands("v0.2.0");
    const lineAt = (needle: string) => block.findIndex((line) => line.trimStart().startsWith(needle));

    const base = lineAt("base=$(git show HEAD:.github/atomaton-release.json");
    const extract = lineAt("unzip -o ");
    const merge = lineAt("git merge-file ");
    expect(base, "the base release is read from the commit").toBeGreaterThan(-1);
    expect(extract, "the block still downloads and extracts the archive").toBeGreaterThan(-1);
    expect(merge, "an extract with no merge after it is the overwrite this test is about").toBeGreaterThan(extract);
    expect(base, "read before the extract replaces the file it names").toBeLessThan(extract);
  });

  /**
   * `git diff --name-only` was the first shape of this loop, and it is the shape that
   * resurrects a file the tree deleted: the extract creates it as an untracked path
   * and no diff mentions untracked paths at all. The release's own manifest is the
   * domain the plan enumerates, which is what makes the cases line up.
   */
  test("it walks the release's file list, not the diff", () => {
    const block = handProcedureCommands("v0.2.0");
    expect(block.filter((line) => line.includes(".files[]")), "the loop's input is the release's manifest").toHaveLength(1);
    expect(block.join("\n"), "a diff is not the plan's domain").not.toContain("git diff --name-only");
  });

  /**
   * The labels, from a real update rather than from a second copy of the string.
   *
   * `applyPlan` is what writes the markers on the update's pull request, and it
   * passes `path`, so its markers read `.github/atomaton/config.yaml (ours)`. The
   * block has to spell the same thing; this test fails on a block spelling
   * `basename`, which is what it did while #881 was open.
   *
   * `(base)` cannot be read back: `git merge-file` writes only the outer two labels
   * into the markers unless it is asked for diff3. So the middle label is asserted
   * as the middle of the triple, with the block's own variable resolved the way the
   * block defines it.
   */
  test("the conflict markers carry the same labels the update writes", () => {
    const path = ".github/atomaton/config.yaml";
    const base = new Map([[path, "runtime: 1\n"]]);
    const target = new Map([[path, "runtime: 2\n"]]);
    const ours = new Map([[path, "runtime: 1\nmine: true\n"]]);

    const tree = mkdtempSync(join(tmpdir(), "atomaton-manual-route-"));
    let written: string;
    try {
      const applied = applyPlan(tree, planUpdate("v0.1.0", "v0.2.0", base, target, ours), base, target, ours);
      if ("why" in applied) throw new Error(applied.why);
      expect(applied.result.conflicts, "the fixture must be a both-sides change").toEqual([path]);
      written = readFileSync(join(tree, path), "utf8");
    } finally {
      rmSync(tree, { recursive: true, force: true });
    }

    const updateOurs = /^<<<<<<< (.*)$/m.exec(written)?.[1] ?? "";
    const updateTheirs = /^>>>>>>> (.*)$/m.exec(written)?.[1] ?? "";
    expect(updateOurs, "the update labels a conflict by the whole path").toBe(`${path} (ours)`);

    const mergeLine = fence.split("\n").find((line) => line.trimStart().startsWith("git merge-file")) ?? "";
    const labels = [...mergeLine.matchAll(/-L "([^"]*)"/g)].map((match) => match[1] ?? "");
    expect(fence, "the block labels by the path, as the update does").not.toContain("n=$(basename");
    expect(
      labels.map((label) => label.replace(/\$p/g, path)),
      "ours and theirs, spelled as the update spells them",
    ).toEqual([updateOurs, `${path} (base)`, updateTheirs]);
  });

  /**
   * The prose, which is what a person reads before the commands and what stops the
   * next editor from describing the route as a second way to do the same thing. Both
   * places say it: the page in its own words, the notice in its own.
   */
  test("both places say by hand is an overwrite, and not a merge", () => {
    const prose = appendix.replace(/```[\s\S]*?```/g, "");
    expect(prose, "the extract overwrites what the release ships").toContain("overwrites");
    expect(prose, "and that is not a merge").toContain("not a merge");
    expect(prose, "the merge the route has to run instead").toContain("git merge-file");

    expect(notice).toContain("is an overwrite, not a merge");
    expect(notice).toContain("the same `git merge-file` the update runs");
  });

  /**
   * And the sentences that made the two routes read as interchangeable are gone:
   * "equivalent" on the page, "which is what the workflow automates" in the notice.
   * A file-wide check, because either sentence puts the bypass back wherever it is
   * written.
   */
  test("neither place calls the hand route equivalent to the workflow", () => {
    expect(doc).not.toContain("Doing it by hand is equivalent");
    expect(notice, "the notice must not attribute this procedure to the workflow").not.toContain(
      "which is what the workflow automates",
    );
  });
});
