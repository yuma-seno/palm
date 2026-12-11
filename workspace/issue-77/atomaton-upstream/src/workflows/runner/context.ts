/**
 * The session the agent starts from: restored from `atomaton-data`, then rebuilt
 * from GitHub and annotated with who the run may call and who started it.
 */

import { TypedOutputsStep } from "../actions/base.ts";
import { EXPORTED_MACHINERY, scriptCommandWithArgs } from "../actions/script-call.ts";
import { ref as injectDispatcherNoticeRef } from "../../entrypoints/machinery/inject-dispatcher-notice.ts";
import { ref as readCalleesRef } from "../../entrypoints/machinery/read-callees.ts";
import { ref as injectCalleesNoticeRef } from "../../entrypoints/machinery/inject-callees-notice.ts";
import { ref as restoreAgentSessionRef } from "../../entrypoints/machinery/restore-agent-session.ts";
import { ref as reconcileGithubSessionRef } from "../../entrypoints/machinery/reconcile-github-session.ts";
import { AGENT_DEF_DIR, MACHINERY, RUN_DIR } from "./paths.ts";
import { fetchEventsStep, notifyStep } from "./preflight.ts";

export const restoreSessionStep = new TypedOutputsStep({
  name: "Restore agent session from atomaton-data",
  id: "restore-session",
  shell: "bash",
  run: `${scriptCommandWithArgs(EXPORTED_MACHINERY, restoreAgentSessionRef, {
    type: fetchEventsStep.outputs.session_type,
    number: fetchEventsStep.outputs.session_number,
    agent: "${{ inputs.agent }}",
    out: `${RUN_DIR}/session.json`,
    "session-mode": "${{ inputs.session_mode }}",
  })}\n`,
});

export const buildContextStep = new TypedOutputsStep(
  {
    name: "Merge GitHub context into session",
    id: "context",
    shell: "bash",
    // A token, because this step now fetches the images an issue references —
    // an attachment on a private repository is not public.
    env: { GH_TOKEN: "${{ github.token }}" },
    run: `${scriptCommandWithArgs(EXPORTED_MACHINERY, reconcileGithubSessionRef, {
      events: `${RUN_DIR}/events.json`,
      "agent-name": "${{ inputs.agent }}",
      // Read for its `vision` field: an agent whose model cannot see a picture
      // must not be sent one.
      "agent-def": `${MACHINERY}/${AGENT_DEF_DIR}/\${{ inputs.agent }}.md`,
      session: `${RUN_DIR}/session.json`,
      out: `${RUN_DIR}/session.json`,
      // The fetch step's own word on how far its read reached. Passed rather than
      // inferred here: only the reading step knows which lists answered, and a merge
      // that guesses turns an unread list into a deleted comment in the session.
      "context-complete": fetchEventsStep.outputs.context_complete,
    })}\n`,
  },
  [
    "new_event_count",
    "context_snapshot_hash",
    "context_event_count",
    "messages_before",
  ] as const,
);

/**
 * Read who this run may call, once, in a step that has a token.
 *
 * The step that starts atoma is credential-free on purpose — every tool server the
 * agent starts can read that process's environment for minutes — so the participant
 * list is read here and travels in the run directory to the two consumers that need
 * it. See `read-callees.ts` and `lib/callees.ts`.
 */
export const readCalleesStep = new TypedOutputsStep({
  name: "Read who this run may call",
  shell: "bash",
  env: { GH_TOKEN: "${{ github.token }}", NUMBER: "${{ inputs.number }}" },
  run: `${scriptCommandWithArgs(EXPORTED_MACHINERY, readCalleesRef, {
    out: `${RUN_DIR}/callees.json`,
    number: "\${NUMBER}",
    notify: notifyStep.outputs.notify,
  })}\n`,
});

/**
 * Tell the run who it may call, so its closing message can hand the work to a person.
 *
 * After the context merge, before the dispatcher notice: both are the last thing in
 * the session, and the dispatcher's "end with /<agent>" is the more specific of the
 * two. The list itself was read by the step above, which is the only one here with a
 * token — see `inject-callees-notice.ts` for why the list has to travel at all.
 */
export const injectCalleesStep = new TypedOutputsStep({
  name: "Tell the run who it may call",
  shell: "bash",
  run: `${scriptCommandWithArgs(EXPORTED_MACHINERY, injectCalleesNoticeRef, {
    session: `${RUN_DIR}/session.json`,
    "people-file": `${RUN_DIR}/callees.json`,
  })}\n`,
});

/**
 * Tell the run who started it, so it reports back to that agent.
 *
 * After the context merge, so the notice is the last thing in the session and
 * reads as the instruction it is. A no-op when a person or the machinery started
 * the run -- see `inject-dispatcher-notice.ts`.
 */
export const injectDispatcherStep = new TypedOutputsStep({
  name: "Tell the run who started it",
  shell: "bash",
  run: `${scriptCommandWithArgs(EXPORTED_MACHINERY, injectDispatcherNoticeRef, {
    session: `${RUN_DIR}/session.json`,
    "dispatched-by": "${{ inputs.dispatched_by }}",
  })}\n`,
});
