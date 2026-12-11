/**
 * ops-log.ts — Structured JSON-lines log of mutating operations Atomaton
 * performs during a run, written to $ATOMATON_OPS_LOG (default
 * /tmp/atomaton_ops.log). One purpose now:
 *
 *   1. A general audit trail (create_sub_issue, create_root_issue, close_issue, create_pr,
 *      merge_pr, dispatch, etc. -- see mcp/github.ts's call sites).
 *
 * A dispatch entry used to be a second purpose — the structured signal the runner's
 * `chain_continues` read to decide whether a run was still on its way. That question
 * is about the NODE, and the log answers it about the RUN: a run that dispatched
 * somewhere mid-work and then handed off wrote the entry too, and whether anything
 * really arrives was never in the log at all (#1105). So the ending reads the thread
 * (`read-chain-continues.ts`) and these entries are the record of what the run did,
 * the same trade `dispatch-elsewhere` and the park already made (#1118).
 */
import { appendFileSync } from "node:fs";

const OPS_LOG_PATH = process.env.ATOMATON_OPS_LOG ?? "/tmp/atomaton_ops.log";

export function logOp(op: string, payload: Record<string, unknown> = {}): void {
  const entry = { ts: new Date().toISOString(), op, ...payload };
  try {
    appendFileSync(OPS_LOG_PATH, JSON.stringify(entry) + "\n");
  } catch (e) {
    console.error(`[ops-log] WARN: failed to write op log: ${e}`);
  }
}

/**
 * Records that a follow-up agent dispatch was triggered as a side effect of
 * a tool call during this run: `launch_sub_agent` (once per sub-issue),
 * `create_pr`'s automatic reviewer dispatch, `merge_pr`'s re-invocation of
 * the PR's origin agent (or, once that confirms and closes, the
 * atomaton), and a sub-issue closure's atomaton dispatch (see
 * adapters/aggregation.ts). Every dispatch site writes it, and nothing derives a
 * turn's ending from it any more — see this file's header.
 *
 * ## Two entries, because a dispatch says two different things
 *
 * A hand-off puts the next agent ON this node, or wakes a node this run's own
 * conclusion delivers to (a merged pull request re-invoking its issue);
 * `launch_sub_agent` and `create_pr` start work UNDER it. The two are different
 * facts about a run, and the audit trail keeps them apart:
 *
 *   `"op":"dispatch"`            the dispatch carries this run's own turn on
 *   `"op":"dispatch-elsewhere"`  work started UNDER this node
 *
 * A third name reaches this file and is deliberately neither of those:
 * `"op":"dispatch-attempt"` records one REFUSED attempt of the retry in `dispatchRunner`
 * (#938) — an attempt that started nothing, which any reader of the trail can tell
 * apart by the name.
 *
 * `elsewhere` is passed in rather than derived here because only the caller knows
 * which node it is dispatching onto. `dispatchRunner` derives it by comparing the
 * target number with the run's own, and a caller whose dispatch is the run's own
 * conclusion landing elsewhere passes `continuesChain` instead — the one case the
 * comparison cannot see, and the reason the flag exists (see `RunnerDispatch`).
 */
export function logDispatch(
  target: string,
  agent: string,
  extra: Record<string, unknown> & { elsewhere?: boolean } = {},
): void {
  const { elsewhere, ...rest } = extra;
  logOp(elsewhere === true ? "dispatch-elsewhere" : "dispatch", { target, agent, ...rest });
}
