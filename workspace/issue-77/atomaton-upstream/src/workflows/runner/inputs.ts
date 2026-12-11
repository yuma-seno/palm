/**
 * The runner's inputs, as the descriptions its two triggers declare.
 */

export const AGENT_INPUT_DESC = "Agent name to invoke";
export const NUMBER_INPUT_DESC = "Issue or PR number";
export const NOTIFY_INPUT_DESC = "GitHub login to mention on completion";
export const SESSION_MODE_INPUT_DESC = "Session mode: continue restores history; recover archives history and rebuilds from GitHub context";

/**
 * How many environment rebuilds this work has already had.
 *
 * An input rather than something the run works out, because there is nothing to
 * work it out from: `reload_environment` leaves no comment, so unlike the
 * no-progress tally in `domain/work/progress.ts` there is no record on the issue to
 * count. The number has to be carried by whoever dispatches.
 *
 * It bounds a real hole: a reload starts a new run, and its time budget resets
 * with it, so an unbounded chain of reloads is an unbounded budget. That
 * is what this tool was blocked on.
 */
export const RELOAD_COUNT_INPUT_DESC = "How many times this work has already rebuilt its environment (set by reload_environment; leave at 0)";

/**
 * The agent that started this run, so the run knows who to report back to.
 *
 * Empty when a person or the machinery started it. Set by `dispatchRunner` from
 * the dispatching agent's own name -- see `RunnerDispatch.dispatchedBy` for why
 * the started run cannot work this out for itself.
 */
export const DISPATCHED_BY_INPUT_DESC = "Agent that started this run, for the run to report back to (empty when a person or the machinery started it)";
// #285: the ask comment id this run claims at start. Empty when the ask is the
// node's body (a new issue) — that run mints its own ask from a dispatch marker at
// claim time (#636), so the claim and every ending still name a comment the thread
// carries, and the run watch reads the pair by id like any other run.
export const ASK_INPUT_DESC = "Ask comment id this run claims (atomaton:took); empty when the ask is the node's body (minted at claim time)";
