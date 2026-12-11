/**
 * permissions.ts — Shared `GITHUB_TOKEN` permission set used across nearly
 * every Atomaton workflow file. `atomaton-entry`, `atoma-auto-trigger`,
 * `atomaton-manual-comment`, `atoma-pr-review`, `atomaton-runner`, and
 * `atomaton-sub-issue-closed` all need the identical full set (they may create
 * branches, manage labels, post comments, and dispatch follow-up runs) --
 * before this existed, that was 6 independently hand-copied object literals
 * with no compiler link between them, free to silently drift apart (e.g. one
 * file's permissions getting tightened/loosened without the others noticing).
 * One is a legitimate exception in a single key: `atomaton-pr-entry` drops `contents` to
 * `read` (it starts a workflow and comments, and writes nothing to the repository -- on a
 * `pull_request_target` trigger that difference is what a future edit could reach). Spread
 * `ATOMATON_WORKFLOW_PERMISSIONS` and override just that key there, rather than
 * duplicating the whole object.
 *
 * `atomaton-pr-closed` used to be a second such exception, dropping `pull-requests` to
 * `read` on the belief that stripping the turn labels off a closed pull request was
 * `issues: write` from this set. Two real closes said otherwise: with `issues: write` and
 * `pull-requests: read` the write was refused `Resource not accessible by integration`
 * (403), whichever endpoint it went through (#1154). It takes the set whole now, and a
 * workflow that writes a pull request's labels needs the same: `atomaton-patrol` moves
 * the same two labels at its escalation, and declares `pull-requests: write` in its own
 * narrower set for that reason.
 *
 * `atomaton-deploy-entry` declares its own two keys instead (`contents: read`,
 * `actions: write`) and must not be given the shared set: a `push` run takes its
 * workflow file from the pushed commit, so every permission it holds is one a pushed
 * copy of that file holds, and it has no reason to reach issues or pull requests at all.
 */
import type { GeneratedWorkflowTypes as GWT } from "@github-actions-workflow-ts/lib";

export const ATOMATON_WORKFLOW_PERMISSIONS: GWT.PermissionsEvent = {
  actions: "write",
  issues: "write",
  "pull-requests": "write",
  contents: "write",
  // Read-only, and added because `check_merge_readiness` reads the check runs on
  // a head commit to say which one is failing. Declaring any permission sets every other
  // one to `none`, and on a PUBLIC repository that still worked -- the data is public, so
  // the endpoint served it anyway. On a private repository it does not: the reviewer got
  // `Resource not accessible by integration` on the first run after this repository went
  // private, having succeeded 220 times before it. A template meant to be adopted cannot
  // depend on its own repository being public.
  checks: "read",
};
