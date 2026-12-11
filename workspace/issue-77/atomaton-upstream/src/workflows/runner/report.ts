/**
 * How the run ends and what it leaves behind: the second turn, the result comment,
 * the cancelled report, the run's metadata, and the session it saves.
 */

import { TypedOutputsStep } from "../actions/base.ts";
import { TOOL_USER } from "../../domain/machinery/machinery-layout.ts";
import { EXPORTED_MACHINERY, scriptCommandWithArgs } from "../actions/script-call.ts";
import { ref as reportCancelledRunRef } from "../../entrypoints/machinery/report-cancelled-run.ts";
import { ref as reportPreClaimFailureRef } from "../../entrypoints/machinery/report-pre-claim-failure.ts";
import { ref as manageTurnLabelsRef } from "../../entrypoints/machinery/manage-turn-labels.ts";
import { ref as readRunEndingRef } from "../../entrypoints/machinery/read-run-ending.ts";
import { ref as readOpenUnderRef } from "../../entrypoints/machinery/read-open-under.ts";
import { ref as readChainContinuesRef } from "../../entrypoints/machinery/read-chain-continues.ts";
import { ref as summarizeRunRef } from "../../entrypoints/machinery/summarize-run.ts";
import { ref as askAgainRef } from "../../entrypoints/machinery/ask-again.ts";
import { ref as postResultCommentRef } from "../../entrypoints/machinery/post-result-comment.ts";
import { ref as recordRunMetadataRef } from "../../entrypoints/machinery/record-run-metadata.ts";
import { ref as saveAgentSessionRef } from "../../entrypoints/machinery/save-agent-session.ts";
import { runCredentialEnv, secretSlotEnv } from "../actions/secret-slots.ts";
import { ref as writeCredentialsFileRef } from "../../entrypoints/machinery/write-credentials-file.ts";
import { buildContextStep } from "./context.ts";
import { CREDENTIALS_FILE, RUN_DIR, STOP_FILE, TOOL_CACHE } from "./paths.ts";
import { fetchEventsStep, notifyStep } from "./preflight.ts";
import { claimTurnStep, hasTurn } from "./prepare.ts";
import { atomatonRunEnv, runAgentStep } from "./run-agent.ts";

/**
 * The one second turn a run is allowed, in the only step that can write it a
 * credentials file.
 *
 * `decide-reask.ts` in the step above decides whether it is wanted and puts the
 * note in the session; this runs it. The two are separate because of what atoma
 * does with the credentials file: it reads the file and deletes it before starting
 * any tool server -- deliberate, tested, and what keeps the file and the servers
 * from ever coexisting -- so the one this run wrote is gone by the time the first
 * turn is over.
 *
 * The values reach this step's `env:` and no other, and only for the length of the
 * turn: on a run that does not ask, its bash starts and exits without writing
 * anything. That is what the step below is for -- the ending is read there, with no
 * credentials, so a run that never asks never holds one for longer than the blink it
 * takes to find out it does not need to. Read "Collect this run's credentials into a
 * file" first: this step is that one, again, on the runs that need it.
 */
export const reaskStep = new TypedOutputsStep(
  {
    name: "Ask the run for one more turn",
    id: "reask",
    // Whenever the agent step ran -- success or failure, because a first-turn
    // failure is exactly how the loop guard's abort arrives. Not on a cancellation:
    // a run a person stopped is not asked for anything, and "Report a cancelled
    // run" is what speaks for it.
    if: `always() && (${runAgentStep.rawOutcome} == 'success' || ${runAgentStep.rawOutcome} == 'failure') && ${hasTurn} && ${claimTurnStep.rawOutputs.claimed} == 'true'`,
    shell: "bash",
    env: {
      // The environment the first turn ran in, so the second turn is the same run:
      // an empty `AGENT` sends `--agent-def` at a file named `.md`, and an empty
      // `NUMBER` leaves every tool server unable to name the node it is on.
      ...atomatonRunEnv,
      // The same set the first file was written from, and for the same reason.
      ...runCredentialEnv(),
      GH_TOKEN: "${{ github.token }}",
      ...secretSlotEnv(),
    },
    run: `
export AGENT="\${{ inputs.agent }}"
EXIT_CODE='\${{ steps.atoma.outputs.exit_code }}'
ENDING_INVALID='\${{ steps.atoma.outputs.ending_invalid }}'
REASK='\${{ steps.atoma.outputs.reask }}'
REASK_BUDGET='\${{ steps.atoma.outputs.reask_budget }}'

if [ "$REASK" != "" ]; then
  # atoma read the first file and deleted it, so the second turn gets its own.
  ${scriptCommandWithArgs(EXPORTED_MACHINERY, writeCredentialsFileRef, { out: CREDENTIALS_FILE })}
  sudo chown ${TOOL_USER} "${CREDENTIALS_FILE}"
  # The reason travels in rather than being looked for again: \`decide-reask.ts\` is
  # where two turns and no more is held.
  ASK_RESULT=$(${scriptCommandWithArgs(EXPORTED_MACHINERY, askAgainRef, {
    "run-dir": `${RUN_DIR}`,
    "tool-cache": `${TOOL_CACHE}`,
    "tools-file": `${RUN_DIR}/tools.yaml`,
    "credentials-file": `${CREDENTIALS_FILE}`,
    "stop-file": `${STOP_FILE}`,
    reask: "\${REASK}",
    "budget-secs": "\${REASK_BUDGET}",
    "exit-code": "\${EXIT_CODE}",
  })}) || { echo "::error::the second turn could not be run; the run's ending is unknown"; exit 1; }
  EXIT_CODE=$(printf '%s' "$ASK_RESULT" | sed -n 's/^exit_code=//p')
  ENDING_INVALID=$(printf '%s' "$ASK_RESULT" | sed -n 's/^ending_invalid=//p')
fi

{
  echo "exit_code=$EXIT_CODE"
  echo "ending_invalid=$ENDING_INVALID"
} >> "$GITHUB_OUTPUT"
`,
  },
  // Published even when no turn was asked, so the step below reads one place -- and
  // an empty value there can only mean THIS step died before it could publish,
  // which is the machinery's failure and not atoma's.
  ["exit_code", "ending_invalid"] as const,
);

/**
 * How the run ended, read and published -- and the only step that exits on atoma's
 * own failure.
 *
 * Credential-free, deliberately: this is where the outcome of a run that never
 * asked for a second turn is decided, and a credential must not outlive the turn it
 * was needed for. Its inputs are the exit code and the refusal flag published
 * above, so a run that needed no second turn pays one empty step for the rule.
 *
 * `continue-on-error`, for the reason "Run agent" carries it: atoma's own failure is
 * named by the flag below so that "Post result comment" can decide the run's colour.
 * A failed step fails the job, and a red job cannot be told from one the report
 * should have left green -- the same news twice, in Notifications. Everything here
 * that fails before the flag is written leaves it unwritten, and unwritten is red:
 * the machinery's.
 */
export const finishStep = new TypedOutputsStep(
  {
    name: "Write the turn's ending",
    // Named, because four steps downstream read its outputs and its outcome.
    id: "finish",
    // The first turn's outcome, because that is the step whose run reached this one —
    // and the asking step's, because the exit code read below is ITS output. A person
    // cancelling the second turn leaves that output unwritten, and this step would
    // then report a machinery failure for a run somebody stopped on purpose, beside
    // the handback "Report a cancelled run" posts for the same run. One stopped run
    // gets one comment, and for a cancellation it is the handback's.
    if: `always() && (${runAgentStep.rawOutcome} == 'success' || ${runAgentStep.rawOutcome} == 'failure') && ${reaskStep.rawOutcome} != 'cancelled' && ${hasTurn} && ${claimTurnStep.rawOutputs.claimed} == 'true'`,
    shell: "bash",
    run: `
EXIT_CODE='\${{ steps.reask.outputs.exit_code }}'
ENDING_INVALID='\${{ steps.reask.outputs.ending_invalid }}'

# Nothing published means the step above never reached an ending, so the machinery
# is what failed and not atoma. The boundary flag stays unwritten, and "Post result
# comment" reads that as red.
if [ -z "$EXIT_CODE" ]; then
  echo "::error::the run never reached an ending; the machinery failed before it did"
  exit 1
fi

# The watcher has nothing left to watch for here, and only here: the second turn was
# a turn a person could still stop, and the file it writes is what atoma is handed.
# Killed rather than left to the job, because a poller that outlives the run it was
# polling for spends API budget on an answer nobody will read.
if [ -f "${RUN_DIR}/stop-watch.pid" ]; then
  kill "$(cat "${RUN_DIR}/stop-watch.pid")" 2>/dev/null || true
fi

# How the run ended, asked of the run. The core classifies its own ending and
# writes it into the session it just saved; this reads that record. It used to be
# guessed here -- status 2 and then a test for the stop file -- which collapsed two
# different ceilings into one and raced the watcher that writes that file. See
# read-run-ending.ts.
#
# Only for a run that reached an ending of its own. A non-zero status that is not the
# soft stop is a failure: there is no ending to read, decide-turn-ending.ts takes it
# from the step's outcome, and "Post result comment" turns it into the notice the thread
# is owed. The run's FACTS are read either way -- see the summarize-run call below, which
# is outside this arm for exactly that reason.
if [ "$EXIT_CODE" = "2" ] || [ "$EXIT_CODE" = "0" ]; then
  ${scriptCommandWithArgs(EXPORTED_MACHINERY, readRunEndingRef, {
    // The same two paths atoma was handed, from the same constants, so the file this
    // reads cannot drift from the file that was written.
    session: `${RUN_DIR}/session.json`,
    "exit-code": "\${EXIT_CODE}",
    "stop-file": STOP_FILE,
  })}
fi

# The step outputs the post steps consume -- the report under a delimiter it
# cannot contain, the directive (empty when the closing message's calls were
# refused, and empty when the run died), and the facts read from the ops log -- are
# \`summarize-run.ts\` now. Its grep for a dispatch ends in a quote, so it cannot
# match the dispatch-attempt suffix and read a refusal as a handoff.
#
# BEFORE the failure exit below, and deliberately: a run that died still pushed
# commits, opened pull requests and wrote its ops log, and \`changed\` is read from
# that log. Skipping this on the failure path left the output unwritten, and
# "Post result comment" read an unwritten \`changed\` as NO -- so a run that did the
# work and then crashed was recorded as one that changed nothing, which is also the
# input the no-progress limit counts from the thread.
${scriptCommandWithArgs(EXPORTED_MACHINERY, summarizeRunRef, {
  "run-dir": `${RUN_DIR}`,
  "ending-invalid": "\${ENDING_INVALID}",
  "exit-code": "\${EXIT_CODE}",
})}

if [ "$EXIT_CODE" != "0" ] && [ "$EXIT_CODE" != "2" ]; then
  # atoma's own failure — neither success nor the soft stop — published for
  # "Post result comment", which leaves the run green only for this case. Everything
  # the machinery does around atoma — and the reads that turn a 0/2 exit into an
  # ending, which this bash runs with \`-e\` — leaves the flag unwritten, and
  # unwritten is red: the machinery's. The residue is a machinery failure that
  # arrives as atoma's exit code (a sudo that passed the preflight and failed inside
  # the real invocation), which nothing here can tell from atoma's own; the log will
  # say.
  echo "atoma_failed=true" >> "$GITHUB_OUTPUT"
  exit $EXIT_CODE
fi
`,
    "continue-on-error": true,
  },
  // `reported` rides along with `ended_because`: both are read out of the saved
  // session by read-run-ending.ts, from one open of one file, because they are two
  // facts about the same run and a second read is a second answer waiting to disagree.
  // `atoma_failed` rides alone: it is written only when atoma's own exit is a
  // failure — neither success nor the soft stop — and by nothing else, so its
  // absence is the machinery's, wherever it struck. See the comments in the run
  // above, and "Post result comment" which reads it.
  [
    "result",
    "directive",
    "ended_because",
    "reported",
    // Whether that ending was one of the ceilings, from the same predicate the result
    // comment's prose uses. The limit notice's own `if:` reads it (see
    // `atomaton-runner.wac.ts`), so a fifth ceiling is one place and not two.
    "limit_reached",
    "chain_continues",
    // What the run's own merge-readiness answer said, whether the read itself failed,
    // and whether it merged: the facts the ending needs and the thread does not carry
    // (#937, #947). See `summarize-run.ts`'s `lastReadiness`.
    "readiness_blockers",
    "readiness_unread",
    "merged",
    "changed",
    "atoma_failed",
    "ending_invalid",
  ] as const,
);

export const tokenUsageStep = new TypedOutputsStep({
  name: "Write token usage summary",
  // `hashFiles` resolves relative to GITHUB_WORKSPACE and cannot see outside it,
  // so it stopped being usable when the log moved out of the work tree. Dropping
  // it costs nothing: the body already tolerates a missing file -- the `grep`
  // swallows its own error and the empty check exits 0 -- so the guard was
  // restating what the script does.
  if: "always()",
  shell: "bash",
  run: `USAGE_LINE=$(grep -m1 "ATOMA_TOKEN_USAGE:" "${RUN_DIR}/atomaton_logs.txt" 2>/dev/null || true)
if [ -z "$USAGE_LINE" ]; then
  exit 0
fi
PROMPT=$(echo "$USAGE_LINE"     | grep -oP 'prompt=\\K[0-9]+' || true)
COMPLETION=$(echo "$USAGE_LINE" | grep -oP 'completion=\\K[0-9]+' || true)
TOTAL=$(echo "$USAGE_LINE"      | grep -oP 'total=\\K[0-9]+' || true)
# Atoma prints cached=unknown when no inference reported one; the digits-only
# pattern leaves CACHED empty there, and the cell reads — rather than 0. Zero is a
# claim that the cache did nothing, which is not what an absent measurement says.
CACHED=$(echo "$USAGE_LINE"     | grep -oP 'cached=\\K[0-9]+' || true)
{
  echo "## Atoma Token Usage"
  echo "| Agent | Prompt | Cached | Completion | Total |"
  echo "|------------|--------|--------|------------|-------|"
  echo "| \${{ inputs.agent }} | \${PROMPT:-—} | \${CACHED:-—} | \${COMPLETION:-—} | \${TOTAL:-—} |"
} >> "$GITHUB_STEP_SUMMARY"
`,
});

/**
 * How much work is open under this node, read once for the two steps that need it.
 *
 * The park used to be decided from the run's own ops log — a `dispatch-elsewhere`
 * entry meant the run had started something under this node (#208) — and that is a
 * fact about the run's path, not about the node: a run that dispatched somewhere
 * mid-work and then handed off logged it too, and the log won, so the hand-off was
 * dropped (#1105). What makes a node wait is work still open under it, which the
 * thread's own links answer, and which `stale-lock.ts`'s `lockVerdict` already asks
 * of a thread that says it is waiting.
 *
 * One step, because the two readers cannot read it for each other: "Post result
 * comment" writes the ending onto the thread and this decision is taken after it, so
 * a value passed from one to the other would be missing exactly when the comment was
 * not posted. Both consume THIS, so the thread's tag and the runner's label always
 * name the same ending.
 *
 * `continue-on-error`, and an empty output is the answer "nothing known open": both
 * readers take the absent value that way, which is the direction that cannot leave a
 * node locked. A read that FAILED is not empty — `read-open-under.ts` publishes
 * `open_under_unread` beside the count — and that one parks, because releasing a node
 * whose subtree may be working is the error nothing collects.
 */
export const openUnderStep = new TypedOutputsStep(
  {
    name: "Read the work open under this node",
    id: "open-under",
    if: "always()",
    shell: "bash",
    env: {
      GH_TOKEN: "${{ github.token }}",
      REPO: "${{ github.repository }}",
      NUMBER: "${{ inputs.number }}",
    },
    run: `${scriptCommandWithArgs(EXPORTED_MACHINERY, readOpenUnderRef, {
      repo: "\${REPO}",
      number: "\${NUMBER}",
    })}\n`,
    "continue-on-error": true,
  },
  ["open_under", "open_under_unread"] as const,
);

/**
 * Whether a run this turn started is still on its way, read once for the two steps that
 * need it.
 *
 * The `chain_continues` signal used to come out of the run's own ops log — a
 * `"op":"dispatch"` grep in `summarize-run.ts` — and that is a fact about what the run
 * DID: a run that started something somewhere and then handed off logged it too, and
 * whether anything really arrives was never in the log at all (#1105). What answers it
 * is the thread: an ask standing with no run claiming it, on this node or on the issue
 * a merged pull request delivers to (`read-chain-continues.ts`).
 *
 * One step, for the reason "Read the work open under this node" is one: the result
 * comment writes the ending onto the thread before the ending decision reads it, so a
 * value passed from one to the other would be missing exactly when the comment was not
 * posted. Both consume THIS.
 *
 * `continue-on-error`, and an empty output is the answer "nothing is coming": both
 * readers take the absent value that way, which is the direction that hands the node
 * back. A read that FAILED is not empty — `chain_continues_unread` says so beside the
 * answer — and that one holds, because releasing a node a dispatch is about to take
 * removes what the run would have been handed.
 */
export const chainContinuesStep = new TypedOutputsStep(
  {
    name: "Read the dispatch still on its way",
    id: "chain-continues",
    if: "always()",
    shell: "bash",
    env: {
      GH_TOKEN: "${{ github.token }}",
      REPO: "${{ github.repository }}",
      NUMBER: "${{ inputs.number }}",
      TYPE: "${{ inputs.type }}",
      // The one thing a pull request run does that wakes a run somewhere else: it
      // merges, and the issue the pull request delivers to is re-invoked. Empty when the
      // step above published nothing, which reads as no merge.
      MERGED: finishStep.outputs.merged,
    },
    run: `${scriptCommandWithArgs(EXPORTED_MACHINERY, readChainContinuesRef, {
      repo: "\${REPO}",
      number: "\${NUMBER}",
      type: "\${TYPE}",
      merged: "\${MERGED}",
    })}\n`,
    "continue-on-error": true,
  },
  ["chain_continues", "chain_continues_unread"] as const,
);

export const postResultCommentStep = new TypedOutputsStep(
  {
    // The one step that writes this run's ending, for a run that reached the agent and
    // came back either way.
    //
    // Not gated on the step having SUCCEEDED any more, and that is what makes it the one
    // writer: a run whose step FAILED leaves no ending behind — the reads that turn
    // atoma's own exit into one run only for the two statuses atoma handles itself — and
    // a gate on success then left nobody to say anything at all. The second writer that
    // covered it ("Report failure", a step of its own) is gone; `--outcome` is what
    // carries the difference, and the script turns it into the same `failed` ending the
    // core records for a run that died mid-work.
    //
    // The two outcomes are named rather than left open, and the shapes left out are
    // exactly the ones where the thread must hear from somewhere else. `always()` runs
    // this step after a CANCELLATION too, where the agent's own outcome is `cancelled`
    // and its output file holds half a run — "this run ended without saying anything"
    // would then be told about a run a person stopped on purpose. A `skipped` agent step
    // is the other: the machinery died before the agent did (the checkout, the tool
    // installs), and that is the run the watch exists for, because the inside report
    // could not run. Reporting either here would suppress the notice that can say what
    // actually happened.
    //
    // `claimed` stays, because a run that never took the turn owes the thread nothing:
    // the claim is what makes "this run answers this ask" a fact rather than a guess, and
    // a run that lost the race to another is not the one to speak.
    //
    // `hasTurn` stays for the same reason it always held: it is what the claim was
    // taken under, so it holds wherever `claimed` does. A crash before the context
    // step writes that output leaves it empty, and empty is not `'0'` — the gate
    // opens, and the agent step's own outcome decides. A reload's run is the one
    // whose count reads zero legitimately, and `hasTurn` is what lets it in.
    //
    // The script's own guard does the rest: it always posts something, because an empty
    // output is a shape rather than a fact (a session-ending tool's own comment, a run
    // that answered silence, a stop landing between turns). Do NOT gate the comment on
    // `directive` being empty -- that shape is indistinguishable from a normal "nothing
    // more to do" completion AND from an important final summary (e.g. atomaton
    // aggregation), so gating on it would silently drop real summaries/notifications.
    // The "please review" notice inside the comment is separately suppressed via
    // `chain_continues` -- a purpose-built signal, not a reuse of the ambiguous
    // `directive` emptiness.
    name: "Post result comment",
    id: "post-result",
    if: `always() && (${finishStep.rawOutcome} == 'success' || ${finishStep.rawOutcome} == 'failure') && ${hasTurn} && ${claimTurnStep.rawOutputs.claimed} == 'true'`,
    shell: "bash",
    env: { GH_TOKEN: "${{ github.token }}" },
    run: `${scriptCommandWithArgs(EXPORTED_MACHINERY, postResultCommentRef, {
      number: "${{ inputs.number }}",
      agent: "${{ inputs.agent }}",
      // Says whether `number` is an issue or a pull request, so the mention
      // decision can read the issue's own state without asking `gh issue view`
      // about a pull request.
      type: "${{ inputs.type }}",
      notify: notifyStep.outputs.notify,
      directive: finishStep.outputs.directive,
      // A run on its way, read off the thread before this comment was written, so the
      // tag this writes and the label the ending decision moves are one answer (#1105).
      "chain-continues": chainContinuesStep.outputs.chain_continues,
      "chain-continues-unread": chainContinuesStep.outputs.chain_continues_unread,
      "ended-because": finishStep.outputs.ended_because,
      // Whether the agent's step came back at all, and whether the failure was atoma's
      // own. Together they are the whole of what a crash needs: the first says there IS
      // one, the second decides the run's colour. See post-result-comment.ts's "The exit
      // code is that colour".
      outcome: finishStep.outcome,
      "atoma-failed": finishStep.outputs.atoma_failed,
      // Whether the run left a report, so the mention can tell the two silences apart:
      // a hand-off that ended the session through a tool, and a run that simply never
      // said anything. Observed off the session, not inferred from the empty output
      // file -- both look the same there.
      reported: finishStep.outputs.reported,
      // The ending this comment will write is `awaiting-checks` when these say so, and
      // that word decides both the tag and the mention: a check that has not landed
      // (#937), or a readiness answer nobody could read (#947).
      "readiness-blockers": finishStep.outputs.readiness_blockers,
      "readiness-unread": finishStep.outputs.readiness_unread,
      merged: finishStep.outputs.merged,
      // Where this run's own messages begin, so a salvage cannot reach below it into
      // an earlier run's conclusion. See `lastAgentText`.
      "messages-before": buildContextStep.outputs.messages_before,
      // Written into the comment, because that is where the next run reads it:
      // the no-progress limit counts consecutive runs from the thread rather than
      // from a counter -- see domain/work/progress.ts.
      changed: finishStep.outputs.changed,
      "run-url": "${{ github.server_url }}/${{ github.repository }}/actions/runs/${{ github.run_id }}",
      // Passed in, because the script used to open these by their bare names --
      // relative paths that stopped resolving when the run's files moved out
      // of the work tree, and every result comment since was dropped in silence.
      // Read only when the run reached its limit, to salvage the last thing the
      // agent said -- see post-result-comment.ts. Measurement showed what the alternative
      // costs: 17 minutes of work and a one-line notice.
      session: `${RUN_DIR}/session.json`,
      output: `${RUN_DIR}/atomaton_output.txt`,
      "logs-file": `${RUN_DIR}/atomaton_logs.txt`,
      // Where a session-ending tool recorded the comment this run ended on, when
      // one did. Read only when the output is empty, and it is the ONE evidence
      // that something already spoke for this run: where it exists the footer is
      // appended onto that comment, `comment_id` is that comment's id -- the anchor
      // the label release rides behind, the same one the posted-comment path
      // publishes -- and where it does not this script posts the ending itself.
      // See `ending-comment.ts`, and #441 for what a guess about the session's
      // shape cost instead.
      "ending-comment": `${RUN_DIR}/ending-comment.json`,
      // Written by the run above when the closing message called more than one thing
      // and was still not fixed the second time: its calls are left as text, and this
      // is what makes the comment say so and the machinery make the call itself.
      "ending-invalid": finishStep.outputs.ending_invalid,
      // The people the run was told it may call, read before it started. The comment's
      // escaping and the ending check's counting are the same set because they are the
      // same file -- see lib/callees.ts.
      "people-file": `${RUN_DIR}/callees.json`,
      // The turn's identity closing (#285): what this comment answers and which run
      // answered it, the same ids the claim carried at start. Empty `inputs.ask` —
      // a body-started run — falls to the minted marker's id (#636), same as the
      // agent environment reads.
      ask: `\${{ inputs.ask || ${claimTurnStep.rawOutputs.ask} }}`,
      "run-id": "${{ github.run_id }}",
      // The park (#1118): how much work is open under this node, and whether that
      // could be read. From the one step that read it, so the tag this comment writes
      // and the label the runner decides below are the same ending.
      "open-under": openUnderStep.outputs.open_under,
      "open-under-unread": openUnderStep.outputs.open_under_unread,
    })}\n`,
  },
  // `notified` is the mention decision the comment just made: the limit notice
  // below reads it so one event is not announced twice to the same person.
  ["comment_id", "notified"] as const,
);

/**
 * The one inside report a CANCELLED run leaves.
 *
 * `Post result comment` is gated on the agent step succeeding or failing, and a
 * cancellation is neither — deliberately, so a run a person stopped on purpose is
 * not announced as a death. What that gate also silences is the claim: the run took
 * the turn at start, and the claim then stands with nothing coming to answer it.
 * Every reader treats it as "an agent holds the turn" — the guard removes what a
 * person writes next, a validation's verdict refuses to dispatch — and no run was
 * ever coming, which is the state the outside sweep existed to heal and now does
 * not.
 *
 * So a cancelled run closes its own claim here, before the job comes down: an
 * `ended=stopped` turn comment answering the ask the run claimed, naming the run.
 * The thread's newest word becomes the handback, and the label step below — also
 * `always()` — releases `atomaton/in-progress` on the same read, anchored on THIS
 * comment's id (#998): a cancellation is the run's own ending, the word its release
 * rides behind. `claimed` gates it, because a run that never took the turn owes the
 * thread nothing; `hasTurn` is not required, since a claim implies the gate that let
 * the claim through.
 */
export const reportCancelledStep = new TypedOutputsStep({
  name: "Report a cancelled run",
  // The id the release step's anchor reads: the ending THIS run wrote on a
  // cancellation is the comment whose id the label move rides behind, the same
  // anchor the result step publishes as `comment_id` on the ordinary endings.
  id: "report-cancelled",
  // Any of the three turns a run can be cancelled in: "Run agent"'s, the re-ask step's
  // (the one a re-ask run spends its time in), and "Write the turn's ending"'s. Naming
  // only the first two left a claim standing on exactly the runs that took longest to
  // work through — and the third is the hole this closes: the step that reads the ending
  // can be cancelled under a run whose agent step SUCCEEDED, and then "Post result
  // comment" is gated off too (it reports on a step that succeeded or failed, and this
  // one did neither), so the run died with no writer at all. Every reader then treats
  // the claim as a live run — the guard deletes what a person writes next, a verdict
  // refuses to dispatch — and nothing was coming.
  if: `always() && (${runAgentStep.rawOutcome} == 'cancelled' || ${reaskStep.rawOutcome} == 'cancelled' || ${finishStep.rawOutcome} == 'cancelled') && ${claimTurnStep.rawOutputs.claimed} == 'true'`,
  shell: "bash",
  env: {
    GH_TOKEN: "${{ github.token }}",
    NUMBER: "${{ inputs.number }}",
    AGENT: "${{ inputs.agent }}",
    // Empty `inputs.ask` — a body-started run — falls to the minted ask the claim
    // step wrote (#636): the cancellation's ending closes the claim that was taken.
    ASK: `\${{ inputs.ask || ${claimTurnStep.rawOutputs.ask} }}`,
    RUN_ID: "${{ github.run_id }}",
  },
  run: `${scriptCommandWithArgs(EXPORTED_MACHINERY, reportCancelledRunRef, {
    number: "\${NUMBER}",
    agent: "\${AGENT}",
    ask: "\${ASK}",
    "run-id": "\${RUN_ID}",
  })}\n`,
  // `comment_id` is the anchor the release step names on a cancellation: the ending
  // this run wrote, which the label move rides behind. The result step publishes the
  // same output on the ordinary endings, and `removeLabelStep` takes whichever wrote.
}, ["comment_id"] as const);

/**
 * The two steps a run that stopped before it claimed the turn owes the thread.
 *
 * Every writer above is gated on the claim, and rightly so: a run that took no turn
 * owes nobody a result comment, and a comment saying otherwise would answer a request
 * nobody made. What that gate also silences is the run that died on the way to the
 * claim — the checkout, the CLI install, the environment, the claim step itself. Its
 * predecessor's hand-off had left `atomaton/in-progress` on the node ("a successor is
 * coming"), nothing ever takes it off, and a person reading the label sees a run that
 * has been working for hours on a node where nothing ran and nothing is coming (#791:
 * seven hours, a transient 618 from a release download).
 *
 * Two steps rather than one, for the reason the end of every other run is two: the
 * comment is the record and the labels are its cache, so a comment that fails must not
 * keep the labels from telling the truth.
 *
 * The gate is the run's death and the claim, and neither half alone is enough. The
 * claim's outcome is what keeps a run that LOST the claim race out of this pair — that
 * claim step succeeded, because backing off is the correct outcome rather than a fault
 * — and what keeps a run that DID take the turn out, since that one has its own ending
 * and its own release.
 *
 * `cancelled()` is half of "the run's death" because a cancelled job is a run that
 * never claimed too, and it was the half missing: `failure()` is false for a job GitHub
 * cancelled, so the pair never ran, and the `atomaton/in-progress` its predecessor left
 * stayed on a node nobody was coming to (#847's third row). A cancelled run that DID
 * claim is still this pair's non-business — its claim step succeeded, and "Report a
 * cancelled run" closes the claim it took.
 *
 * The run that claimed and then died before the agent is not this pair's either: "Move
 * the turn labels: the work hands back to a person" releases its labels through
 * `should_release` already. That run does lose a comment, and this pair deliberately
 * does not cover it: it took a turn, so its silence is the watch's question rather than
 * a failed setup's.
 */
const diedBeforeClaim = `always() && (failure() || cancelled()) && ${claimTurnStep.rawOutcome} != 'success'`;

export const preClaimFailureCommentStep = new TypedOutputsStep({
  name: "Report a run that stopped before it claimed the turn",
  if: diedBeforeClaim,
  shell: "bash",
  env: {
    GH_TOKEN: "${{ github.token }}",
    NUMBER: "${{ inputs.number }}",
    AGENT: "${{ inputs.agent }}",
    // The ask this run was dispatched for, empty on a run started by the node's own
    // body. Never the minted one: minting happens at claim (#636), and the claim is the
    // step that did not succeed. The record then carries `ask=0`, which names nothing.
    ASK: "${{ inputs.ask }}",
    // Empty on a run that died before the notify step, and the script resolves it
    // again from the thread — the same fallback that step makes, through the same
    // function. A failure nobody is told about is the state this exists to end.
    NOTIFY: notifyStep.outputs.notify,
  },
  run: `${scriptCommandWithArgs(EXPORTED_MACHINERY, reportPreClaimFailureRef, {
    number: "\${NUMBER}",
    agent: "\${AGENT}",
    "run-id": "${{ github.run_id }}",
    ask: "\${ASK}",
    // The log is where the failing step is named, and the notice cannot name it.
    "run-url": "${{ github.server_url }}/${{ github.repository }}/actions/runs/${{ github.run_id }}",
    notify: "\${NOTIFY}",
  })}\n`,
});

export const preClaimFailureLabelStep = new TypedOutputsStep({
  name: "Move the turn labels: a run that stopped before claiming hands back",
  if: diedBeforeClaim,
  shell: "bash",
  env: {
    GH_TOKEN: "${{ github.token }}",
    NUMBER: "${{ inputs.number }}",
  },
  // The same single call every other release makes: the in-progress guard comes off
  // and the waiting-for-person label goes on, and a node that closed meanwhile gets
  // neither.
  run: `${scriptCommandWithArgs(EXPORTED_MACHINERY, manageTurnLabelsRef, { phase: "with-person", number: "\${NUMBER}" })
}`,
});

export const recordRunMetadataStep = new TypedOutputsStep({
  // Both the comment-tagging and context-snapshot-recording halves of
  // record-run-metadata.ts only apply when a result comment was actually
  // posted -- which (per postResultCommentStep's own guard above) only
  // happens exactly when `hasTurn`, so gating on comment_id
  // here covers both original composite-action steps' separate conditions
  // in one go.
  name: "Record run metadata",
  if: `${finishStep.rawOutcome} == 'success' && ${postResultCommentStep.rawOutputs.comment_id} != ''`,
  shell: "bash",
  run: `${scriptCommandWithArgs(EXPORTED_MACHINERY, recordRunMetadataRef, {
    session: `${RUN_DIR}/session.json`,
    "comment-id": postResultCommentStep.outputs.comment_id,
    agent: "${{ inputs.agent }}",
    "snapshot-hash": buildContextStep.outputs.context_snapshot_hash,
    "event-count": buildContextStep.outputs.context_event_count,
    type: fetchEventsStep.outputs.session_type,
    "session-number": fetchEventsStep.outputs.session_number,
  })}\n`,
});

/**
 * The session, whatever ended the run.
 *
 * Not gated on success any more. Two questions were being answered as one: whether
 * this was the ending somebody asked for decides the exit status and what gets said,
 * and whether there is work worth keeping is a different question with a different
 * answer. A provider that hung up three times used to take the run's whole history
 * with it, and the next run started from nothing on an issue where the work had
 * already been done once.
 *
 * Safe because atoma v0.1.24 answers any tool call left without a result before it
 * writes -- a session carrying one is refused by every provider, so saving it would
 * have traded lost work for an issue nothing can run on.
 *
 * Discarding was never this machinery's decision either: `/<agent> recover` archives
 * the session and starts fresh, so keeping it leaves a person both options.
 */
export const saveSessionStep = new TypedOutputsStep({
  name: "Save session to atomaton-data branch",
  if: `always() && ${runAgentStep.rawOutcome} != 'skipped'`,
  shell: "bash",
  // A token only for the failure path: a save that did not land is written on the
  // node's thread, because the store is where the next run's history comes from and a
  // `::warning::` nobody reads is not a record of it. The step is trusted machinery run
  // as the runner, like every other post step here that writes to the thread.
  env: { GH_TOKEN: "${{ github.token }}", GITHUB_REPOSITORY: "${{ github.repository }}" },
  run: `${scriptCommandWithArgs(EXPORTED_MACHINERY, saveAgentSessionRef, {
    session: `${RUN_DIR}/session.json`,
    type: fetchEventsStep.outputs.session_type,
    number: fetchEventsStep.outputs.session_number,
    agent: "${{ inputs.agent }}",
  })}\n`,
});
