/**
 * pr-diff.ts — a pull request's diff, on disk, and the summary that stands in for it.
 *
 * ## Why the diff is not the answer
 *
 * A tool result joins the session and is resent on every later inference in it, so a
 * whole diff is paid for on every turn until the issue ends — and the caller that asks
 * for one reads a handful of its files. `get_pr_diff` answered with the diff's text,
 * capped at `TOOL_OUTPUT_BUDGET`: 8,000 characters of it, with the files past the cut
 * simply absent.
 *
 * A file is not resent. The caller reads the section it needs, when it needs it, and
 * what enters the session is that section.
 *
 * ## Where the file goes
 *
 * Under the workspace, and that is a constraint rather than a preference: an agent's
 * `read` and `grep` reach the checkout and `WORKSPACE_PATH` and nothing else
 * (`mcp/files.ts`'s `ROOTS` is built from the same constant). A file anywhere else on
 * the machine is one this tool wrote and its own caller cannot open.
 *
 * One name per pull request, overwritten on every call: the second call answers about
 * the diff as it is at that call, so there is never a stale copy to read by accident,
 * and one path is the whole of what a caller has to remember.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { WORKSPACE_PATH } from "../../../../../domain/work/workspace.ts";
import { capText } from "../../../../../shared/tool-output.ts";

/** The directory the diffs are saved in, under the one path an agent can read them from. */
export const PR_DIFF_DIR = `${WORKSPACE_PATH}/pr-diffs`;

/**
 * How much of a diff the file may hold, in characters.
 *
 * The workspace refuses to carry a single file past 1 MB (`domain/work/workspace-size.ts`),
 * and one file over it costs the whole workspace its carry into the next run. A diff is
 * mostly ASCII, so 900,000 characters is under that ceiling with room to spare — a diff
 * written mostly in Japanese weighs about three times its length, which is the price of a
 * bound a reader can count in the characters they can see.
 */
export const PR_DIFF_FILE_BUDGET = 900_000;

/** A diff's shape, counted from its text. */
export interface PrDiffSummary {
  files_changed: number;
  insertions: number;
  deletions: number;
}

/** What one call to `get_pr_diff` answered, and what it left on disk. */
export interface SavedPrDiff extends PrDiffSummary {
  saved_to: string;
  /** Whether the file holds only part of the diff. */
  truncated: boolean;
  /** Characters of the diff that are not in the file. */
  dropped: number;
}

/**
 * A diff's shape: how many files it touches, and how many lines it adds and removes.
 *
 * Counted by line, which is an approximation and the whole of it: a line of the change
 * whose own text begins `--- ` or `+++ ` reads as a file header here and is not counted.
 * Telling the two apart needs each line's position in its section rather than the line,
 * and these counts are a summary a reader checks against the file — never a total
 * anything acts on.
 */
export function prDiffSummary(diff: string): PrDiffSummary {
  let files_changed = 0;
  let insertions = 0;
  let deletions = 0;
  for (const line of diff.split("\n")) {
    if (line.startsWith("diff --git ")) files_changed += 1;
    else if (line.startsWith("+") && !line.startsWith("+++ ")) insertions += 1;
    else if (line.startsWith("-") && !line.startsWith("--- ")) deletions += 1;
  }
  return { files_changed, insertions, deletions };
}

/**
 * Save `diff` as this pull request's file, and say where it went and what it holds.
 *
 * The counts are of the WHOLE diff even when the file holds only part of it: they
 * describe the change, and `truncated` with `dropped` is what says the file is not all
 * of it. A diff past the budget keeps its beginning — the first files are the subject
 * of a change — and the cut is written into the file as `capText`'s note, because a
 * truncated diff that reads as complete is how a reviewer concludes a file was not
 * touched.
 *
 * No fallback to the diff's text when the write fails: a caller handed the text after
 * being told the result is a path is the failure this file exists to end. The error
 * names the path and the reason, which is what a caller can act on.
 */
export function savePrDiff(repo: string, number: number, diff: string): SavedPrDiff {
  const saved_to = `${PR_DIFF_DIR}/${repo.split("/").join("-")}-pr-${number}.diff`;
  const kept = capText(diff, PR_DIFF_FILE_BUDGET, "head");
  try {
    mkdirSync(PR_DIFF_DIR, { recursive: true });
    writeFileSync(saved_to, kept.text);
  } catch (error) {
    throw new Error(`the diff could not be saved to ${saved_to}: ${(error as Error).message}`);
  }
  return {
    saved_to,
    ...prDiffSummary(diff),
    truncated: kept.dropped > 0,
    dropped: kept.dropped,
  };
}
