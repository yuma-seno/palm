import { gh } from "../../../adapters/github/gh.ts";
import { addresseeName, type Addressee } from "../../../domain/work/addressee.ts";
import { isAgentName } from "../../../domain/work/agent-name.ts";
import { getLabel } from "../../../adapters/runner/config.ts";
import { dispatchRunner } from "../../../adapters/actions/dispatch.ts";

export interface DispatchSubAgentResult {
  issue: number;
  agent: string;
}

/**
 * Dispatches the runner workflow on a sub-issue, and tags it as "launched".
 *
 * `dispatchedBy` is the agent starting this run -- the one waiting on its result.
 * It defaults to the current run's own agent (`process.env.AGENT`), which is the
 * caller in every real path: an atomaton launching a sub-agent. Passed through to
 * the runner so the started run knows who to report back to; see
 * `RunnerDispatch.dispatchedBy` for why that name has no other route.
 *
 * ## Why the label is written after the dispatch, not before
 *
 * It used to go on first, so that a refused dispatch still left the sub-issue saying
 * "launched" while nothing had been. The label is a record for a person now, not a
 * fact anything reads -- `countOpenSiblings` reads the dispatch marker from the thread
 * -- but a record that can be wrong is worse than none, so it is written only once the
 * dispatch has actually gone out.
 *
 * ## What this no longer does
 *
 * It used to post its own dispatch comment, and to check the thread for a request that
 * came first. Both moved into `dispatchRunner`, which every path that starts an agent
 * goes through: the comment is the marker the ordering check is written against, and
 * the check is the same question for a sub-issue, a pull request and a parent issue.
 * A guard that each caller has to remember is one the next caller will not have.
 */
export function dispatchSubAgent(
  issue: number,
  agent: Addressee,
  notify = "",
  dispatchedBy = (process.env.AGENT ?? "").trim(),
): DispatchSubAgentResult {
  if (!Number.isInteger(issue) || issue <= 0) {
    throw new Error(`issue must be a positive integer, got: ${issue}`);
  }
  // A destination, not a name: the caller resolved the argument against the roster
  // before this call could post a dispatch comment or run `gh workflow run` for an
  // agent nothing can start (#820). What is checked here is the syntax the roster does
  // not speak for -- a definition file whose name would not survive being spliced into
  // a path, a shell word and a comment tag.
  const name = addresseeName(agent);
  if (!isAgentName(name)) {
    throw new Error(`agent must be a valid lowercase agent name, got: ${name}`);
  }

  // Throws rather than returning quietly: `launch_sub_agent` reports each task's
  // outcome to the atomaton individually, and a swallowed failure would leave a
  // sub-issue that says an agent is working on it while nothing is.
  const outcome = dispatchRunner({
    context: `${name} was to be started on sub-issue #${issue}`,
    agent: name,
    type: "issue",
    number: issue,
    notify,
    dispatchedBy,
  });
  if (outcome === "refused-closed") {
    // A sub-issue this run created a moment ago, already closed. Rare, and named
    // separately because "see the workflow log for the gh error" would send the
    // atomaton looking for a failure that did not happen.
    throw new Error(`#${issue} is not open, so ${name} was not started on it; the issue says so.`);
  }
  if (outcome === "refused-outstanding") {
    // Somebody asked for an agent on this sub-issue before this dispatch reached it.
    // The dispatch marker was removed, and the request that came first stands.
    throw new Error(
      `#${issue} already has an agent asked for on it, so ${name} was not started. ` +
        "Wait for that run, or comment on the issue yourself.",
    );
  }
  if (outcome === "unconfirmed") {
    // Nothing was rejected by GitHub and nothing is running: the comment that records
    // a dispatch could not be posted or was not visible, so the run would have been one
    // the thread cannot account for. Retrying is the fix, so it is said rather than
    // pointing at the log for an error that is not there.
    throw new Error(
      `nothing on #${issue} records a dispatch to ${name}, so ${name} was not started. ` +
        "This is usually transient — try the launch again.",
    );
  }
  if (outcome !== "dispatched") {
    throw new Error(`could not dispatch ${name} on sub-issue #${issue}; see the workflow log for the gh error`);
  }

  // Only now, with the run actually started. Create the label first, as the
  // in-progress and sub-issue labels already do: adding a label that does not exist
  // fails, and the failure below is only a warning.
  const launchedLabel = getLabel("launched");
  gh("label", "create", launchedLabel, "--force", "-c", "1f883d", "-d", "Atomaton has dispatched an agent for this sub-task");
  const { code: labelCode } = gh("issue", "edit", String(issue), "--add-label", launchedLabel);
  if (labelCode !== 0) {
    console.error(`Warning: failed to add '${launchedLabel}' label to #${issue}`);
  }

  return { issue, agent: name };
}