/**
 * workflow-change-notice.ts — say once, on a pull request that edits `.github/workflows/`,
 * that the edits are not in effect yet.
 *
 * ## The surprise this exists for
 *
 * A pull request's checks run the workflow definitions the BASE branch holds. That is
 * deliberate and it is why the entry point is `pull_request_target`
 * (`src/workflows/atomaton-pr-entry.wac.ts`): a `pull_request` run takes its workflow
 * file, and every script that file calls, from the change being judged, and a release
 * that renamed a script then failed on the stale name it itself carried (#796).
 *
 * The consequence is that fixing a workflow on a pull request, pushing, and watching the
 * same failure come back looks like the fix did nothing. Nothing on the page said why, so
 * this says it: once, in words about what the person can expect, and not as a gate — the
 * change is the ordinary way to change CI here, and a check refusing it would refuse work
 * that is correct.
 *
 * ## Why it is posted from `dispatchPrValidation`
 *
 * Every entrance to the check pipeline goes through that one function: a person's pull
 * request (`atomaton-pr-entry`), `create_pr` and `commit_and_push`, a person's `/agent`
 * comment, the re-validation after a token blip. Hanging the notice off that entrance is
 * what makes a person's pull request and an agent's get the same treatment from one
 * place, rather than a `pull_request_target` workflow that by design never fires for an
 * agent's own pull request.
 *
 * ## Why nothing here is fatal
 *
 * The notice is a courtesy beside a dispatch that matters: failing it must not fail the
 * run it annotates. `dispatchPrValidation`'s return value is untouched, and every failure
 * here is logged and swallowed. The read fails OPEN rather than closed — the opposite of
 * `merge-signals.ts`'s `readChangedFiles`, which shares the endpoint — because "I could
 * not tell whether this pull request touches a workflow" is answered better by saying
 * nothing than by posting a claim the file list never supported.
 */
import { ghRead } from "../github/gh.ts";
import { commentOnDetailed } from "../github/comments.ts";
import { listComments } from "../github/thread.ts";
import { withLLMContext, WORKFLOW_NOTICE_TAG } from "../github/tags.ts";

function log(message: string): void {
  console.error(`[atomaton-github] ${message}`);
}

/**
 * The directory whose files CI itself reads, spelled once here.
 *
 * The trailing slash is load-bearing: `.github/workflows-old/x.yml` is a different
 * directory and must not match.
 */
const WORKFLOWS_DIR = ".github/workflows/";

/**
 * What a person is told. Two sentences, because the question they arrive with has two
 * halves: why the fix does not seem to work, and what the checks were actually asked to
 * run.
 */
export function workflowChangeNotice(): string {
  return [
    "Atomaton: this pull request changes files under `.github/workflows/`.",
    "Those changes take effect when this pull request merges, not before — the checks on this pull request run the workflow definitions as the base branch holds them.",
  ].join(" ");
}

/**
 * What goes on the thread: the marker that stops a second copy, then the words.
 *
 * Through `withLLMContext("exclude", ...)` like every other notice addressed to a person
 * — a later run on this pull request would otherwise read a remark about its checks as
 * part of what it was told.
 */
function noticeBody(): string {
  return withLLMContext("exclude", [WORKFLOW_NOTICE_TAG.write("posted"), workflowChangeNotice()].join("\n"));
}

/**
 * Post the notice on `prNumber` if it edits a workflow and has not been told yet.
 *
 * Safe to call on every entrance: the second call reads the thread, finds its own marker
 * and posts nothing.
 */
export function notifyWorkflowChanges(repo: string, prNumber: number): void {
  if (!changesWorkflows(repo, prNumber)) return;
  // `undefined` means the thread could not be read, and nothing is posted: a second copy
  // of a notice nobody can delete is the failure worth avoiding, not a missing one.
  if (noticeAlreadyPosted(repo, prNumber) !== false) return;

  const posted = commentOnDetailed(repo, prNumber, noticeBody());
  if (!posted.ok) {
    log(`WARN could not post the workflow-change notice on #${prNumber}: ${posted.stderr || posted.stdout}`);
  }
}

/**
 * Whether this pull request changes anything under `.github/workflows/`.
 *
 * `previous_filename` is read as well as `filename`, because a file MOVED out of the
 * directory changes how CI runs just as much as one edited inside it, and a rename is
 * reported as the new path with the old one beside it.
 *
 * The same endpoint as `readChangedFiles` in `merge-signals.ts` and a separate read
 * anyway, for the reason stated above: that one answers a merge gate and so must treat an
 * unreadable list as a blocker, this one is a notice and must treat it as silence.
 */
function changesWorkflows(repo: string, prNumber: number): boolean {
  // `--paginate` for the same reason the merge gate uses it: the list stops at 100 files
  // per page, and a pull request big enough to need a second page is exactly the kind
  // that touches CI. One JSON array per line keeps a path containing a tab or a newline
  // intact, which `@tsv` would have split into fields.
  const { code, stdout } = ghRead(
    "api",
    `repos/${repo}/pulls/${prNumber}/files?per_page=100`,
    "--paginate",
    "--jq",
    '.[] | [.filename, (.previous_filename // "")] | @json',
  );
  if (code) {
    log(`WARN could not read the changed files of #${prNumber}; not asking whether they touch a workflow`);
    return false;
  }

  for (const line of stdout.split("\n")) {
    if (line.trim() === "") continue;
    let paths: unknown;
    try {
      paths = JSON.parse(line);
    } catch {
      log(`WARN the changed-file list of #${prNumber} could not be parsed; not asking whether it touches a workflow`);
      return false;
    }
    if (Array.isArray(paths) && paths.some((path) => typeof path === "string" && path.startsWith(WORKFLOWS_DIR))) {
      return true;
    }
  }
  return false;
}

/**
 * Whether the notice is already on this pull request's thread.
 *
 * `false` when it is not, `true` when it is, and `undefined` when the thread could not be
 * read — the caller posts on `false` alone.
 */
function noticeAlreadyPosted(repo: string, prNumber: number): boolean | undefined {
  try {
    return listComments(repo, prNumber).some((comment) => WORKFLOW_NOTICE_TAG.hasProse(comment.body ?? ""));
  } catch (error) {
    log(`WARN could not read the thread of #${prNumber}; leaving the workflow-change notice for a later entry: ${String(error)}`);
    return undefined;
  }
}
