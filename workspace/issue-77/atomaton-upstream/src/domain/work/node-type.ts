/**
 * node-type.ts — the `issue` / `pr` spelling everything uses.
 *
 * ## Why the short one
 *
 * A node's kind is `"issue"` or `"pr"`, and there is one spelling of it now. There
 * used to be two: the domain wrote a pull request out in full and a conversion sat
 * at every border the two met, so one distinction read as two things. The short one
 * is what survived, because it is the one that crosses a boundary a person
 * controls — `gh workflow run -f type=…`, the `--type` flag, `$TYPE` and a
 * `$GITHUB_OUTPUT` line all carry it, and the generated workflow's bash compares it
 * that way. Renaming those would change a value somebody types by hand; the
 * internal one changed nothing anyone could observe.
 *
 * ## Why it is one function
 *
 * The check `type !== "issue" && type !== "pr"` was written four times — in
 * `dispatch-agent.ts`, `fetch-events.ts`, `post-result-comment.ts`, and as a bash
 * `[[ "$TYPE" == "issue" || "$TYPE" == "pr" ]]` in `atomaton-runner.wac.ts`. The bash
 * copy is the one that matters: it is not generated from anything, so a third type
 * added here would not reach it.
 */

/** The two kinds of node, as a workflow spells them. */
export type NodeType = "issue" | "pr";

/** Both spellings, for a caller that has to enumerate them. */
export const NODE_TYPES: readonly NodeType[] = ["issue", "pr"];

/** Whether `value` is a node type a workflow may pass. */
export function isNodeType(value: string | undefined): value is NodeType {
  return value === "issue" || value === "pr";
}
