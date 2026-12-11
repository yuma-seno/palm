/**
 * pr-diff.test.ts — the file `get_pr_diff` leaves behind, and the counts that describe it.
 *
 * A unit test rather than a call through the server, because the interesting case cannot
 * be reached through one: a diff past the 900,000-character budget is several times the
 * largest string a fixture can carry in an environment variable, so the truncation would
 * be untestable exactly where it matters. Nothing here spawns `gh`; `savePrDiff` takes the
 * diff as text, which is what makes the budget itself testable.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync, rmSync, statSync } from "node:fs";
import { PR_DIFF_DIR, PR_DIFF_FILE_BUDGET, prDiffSummary, savePrDiff } from "./pr-diff.ts";

/** A diff of two files, one of them renamed, in the shape the per-file fallback builds. */
const TWO_FILES = [
  "diff --git a/src/a.ts b/src/a.ts",
  "--- a/src/a.ts",
  "+++ b/src/a.ts",
  "@@ -1 +1 @@",
  "-old",
  "+new",
  "diff --git a/src/old-b.ts b/src/b.ts",
  "--- a/src/old-b.ts",
  "+++ b/src/b.ts",
  "@@ -1 +1 @@",
  "-x",
  "+y",
].join("\n");

/** Run `body` against the file one call leaves, and remove that file afterwards. */
function withSaved(number: number, body: (path: string) => void): void {
  const path = `${PR_DIFF_DIR}/owner-repo-pr-${number}.diff`;
  try {
    body(path);
  } finally {
    rmSync(path, { force: true });
  }
}

describe("counting a diff", () => {
  test("files, insertions and deletions are counted from the lines", () => {
    // Two files with one line added and one removed each. Counting the `---` and `+++`
    // headers as lines of the change would make this four and four.
    expect(prDiffSummary(TWO_FILES)).toEqual({ files_changed: 2, insertions: 2, deletions: 2 });
  }, 20_000);

  test("no change at all is zero of everything", () => {
    expect(prDiffSummary("")).toEqual({ files_changed: 0, insertions: 0, deletions: 0 });
  }, 20_000);
});

describe("saving a diff", () => {
  test("a diff that fits is the file, whole, and the counts describe it", () => {
    withSaved(771930, (path) => {
      const saved = savePrDiff("owner/repo", 771930, TWO_FILES);
      expect(saved).toEqual({
        saved_to: path,
        files_changed: 2,
        insertions: 2,
        deletions: 2,
        truncated: false,
        dropped: 0,
      });
      // `read.diff` and nothing else: no note, no re-wrapping, no newline added.
      expect(readFileSync(path, "utf8")).toBe(TWO_FILES);
    });
  }, 20_000);

  test("a second call for the same pull request overwrites the file", () => {
    withSaved(771931, (path) => {
      savePrDiff("owner/repo", 771931, TWO_FILES);
      const later = "diff --git a/later.ts b/later.ts\n+neu";
      savePrDiff("owner/repo", 771931, later);
      expect(readFileSync(path, "utf8")).toBe(later);
    });
  }, 20_000);

  test("a pull request with no change is an empty file and zeroes", () => {
    withSaved(771932, (path) => {
      const saved = savePrDiff("owner/repo", 771932, "");
      expect(saved).toMatchObject({ files_changed: 0, insertions: 0, deletions: 0, truncated: false, dropped: 0 });
      expect(statSync(path).size).toBe(0);
    });
  }, 20_000);

  /**
   * The case the 900,000 exists for: a diff larger than a workspace file may be. What has
   * to hold is that the file stays under that ceiling AND says so — a capped diff read as
   * complete is how a reviewer concludes an untouched file was not touched — while the
   * counts still describe the whole change rather than the part that fitted.
   */
  test("a diff past the budget keeps its beginning and says what it dropped", () => {
    const large = `diff --git a/big.ts b/big.ts\n${"+one\n".repeat(200_000)}`;
    expect(large.length).toBeGreaterThan(PR_DIFF_FILE_BUDGET);
    withSaved(771933, (path) => {
      const saved = savePrDiff("owner/repo", 771933, large);
      const file = readFileSync(path, "utf8");

      expect(saved.truncated).toBe(true);
      expect(saved.dropped).toBeGreaterThan(0);
      // The kept text is the front of the diff, and the note names the same count.
      expect(file.startsWith(large.slice(0, large.length - saved.dropped))).toBe(true);
      const note = /\[(\d+) characters dropped from the end; (\d+) shown\]/.exec(file);
      expect(note?.[1]).toBe(String(saved.dropped));
      expect(note?.[2]).toBe(String(PR_DIFF_FILE_BUDGET));
      // And the whole point of the budget: the workspace will still carry this file.
      expect(file.length).toBeLessThanOrEqual(PR_DIFF_FILE_BUDGET);
      // The counts are of the change, not of what fitted in the file.
      expect(saved.insertions).toBe(200_000);
    });
  }, 30_000);
});
