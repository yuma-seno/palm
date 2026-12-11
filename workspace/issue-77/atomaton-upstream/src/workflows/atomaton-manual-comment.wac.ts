import { Workflow } from "@github-actions-workflow-ts/lib";
import type { IssueCommentCreatedEvent } from "@octokit/webhooks-types";
import { Condition, JobCondition, SCRIPT_JOB_TIMEOUT_MINUTES, startJob, TypedOutputsStep } from "./actions/base.ts";
import { githubEvent, githubEventRaw, isRepositoryMember } from "./actions/github-context.ts";
import { ATOMATON_WORKFLOW_PERMISSIONS } from "./actions/permissions.ts";
import { WORKTREE_MACHINERY, scriptCommand, scriptCommandWithArgs } from "./actions/script-call.ts";
import { defaultBranchCheckout } from "./actions/machinery-checkout.ts";
import { SetupBunAction } from "./actions/third-party.ts";
import { dispatchToAtomaRunner } from "./atomaton-runner.wac.ts";
import { ref as parseCommentCommandRef } from "../entrypoints/machinery/parse-comment-command.ts";
import { ref as guardCommentRef } from "../entrypoints/machinery/guard-comment-during-run.ts";
import { ref as guardCommandOnClosedRef } from "../entrypoints/machinery/guard-command-on-closed.ts";
import { ref as requestStopRef } from "../entrypoints/machinery/request-stop.ts";
import { ref as resolveResumeAgentRef } from "../entrypoints/machinery/resolve-resume-agent.ts";
import { ref as resumeSubtreeRef } from "../entrypoints/machinery/resume-subtree.ts";
import { ref as dispatchPrValidationRef } from "../entrypoints/machinery/dispatch-pr-validation.ts";
import { ref as dispatchUpdateRef } from "../entrypoints/machinery/dispatch-update.ts";
import { DISPATCH_TAG, LLM_CONTEXT_TAG } from "../adapters/github/tags.ts";

// Invoke agents via /agent-name slash command in issue/PR comments.
// Slash-command DISPATCH is restricted to OWNER/MEMBER/COLLABORATOR (see
// parseCommandStep's own `if:` below), but the in-progress GUARD (see
// guardStep) runs for every human comment regardless of association --
// nobody's comment should sit unseen (or race a dispatch) while an Atomaton
// run is actively working on this issue/PR.
//
// Job graph:
//   parse --> run (atomaton-runner.yml, reusable)

// Bot comments are never guarded (Atomaton's own comments, e.g. dispatch
// confirmations, must never be self-deleted) -- only ever relevant for a
// human-authored comment.
const COMMENT_USER_TYPE = githubEventRaw<IssueCommentCreatedEvent>((e) => e.comment.user.type);
const COMMENT_BODY = githubEventRaw<IssueCommentCreatedEvent>((e) => e.comment.body);
const IS_HUMAN_COMMENT = JobCondition.isNot(COMMENT_USER_TYPE, "Bot");


// A slash command dispatches only for a repository member, or for Atomaton's own
// dispatch marker. The membership half now shares `isRepositoryMember` with every
// other entry point, so the trust boundary has one definition rather than an
// inline expression here and nothing anywhere else.
//
// The job itself still runs for non-qualifying humans, but only so guardStep can
// do its job; this step refuses to parse or dispatch for them.
//
// A `StepCondition`, because this one is a STEP's `if:` -- see `parseCommandStep`.
// The distinction is the whole point of the two types: a step may read `steps.`,
// and this condition is built from event references, which both contexts allow.
const PARSE_ALLOWED = Condition.is(COMMENT_USER_TYPE, "Bot")
  .and(Condition.of(`contains(${COMMENT_BODY}, '${DISPATCH_TAG.marker}')`))
  .or(
    Condition.isNot(COMMENT_USER_TYPE, "Bot").and(
      isRepositoryMember(githubEventRaw<IssueCommentCreatedEvent>((e) => e.comment.author_association)),
    ),
  );

const parseCommandStep = new TypedOutputsStep(
  {
    name: "Parse slash command",
    id: "command",
    // No longer conditioned on the guard, because the guard now reads this step. What
    // the guard suppresses is the dispatch, which is what it was protecting all along
    // -- see `dispatchStep`.
    if: PARSE_ALLOWED,
    shell: "bash",
    env: {
      ATOMATON_COMMENT_BODY: githubEvent<IssueCommentCreatedEvent>((e) => e.comment.body),
    },
    run: `${scriptCommand(WORKTREE_MACHINERY, parseCommentCommandRef)}\n`,
  },
  ["parsed", "matched", "agent", "control", "session_mode", "error"] as const,
);

/**
 * The guard, and the one command it must not eat.
 *
 * Every other slash command asks for work to START, and starting a second run on an
 * issue that already has one is the race this guard exists to prevent. `/stop` is the
 * opposite: its entire meaning is "act on the run that is happening right now", so a
 * guard that deleted it would make it unusable at exactly the moment it is for.
 *
 * The exemption is one command wide on purpose. Nothing else earns it.
 */
const guardStep = new TypedOutputsStep(
  {
    name: "Guard: reject comment while atomaton/in-progress",
    id: "guard",
    if: `(${IS_HUMAN_COMMENT}) && ${parseCommandStep.rawOutputs.control} != 'stop'`,
    shell: "bash",
    env: {
      GH_TOKEN: "${{ github.token }}",
      NUMBER: githubEvent<IssueCommentCreatedEvent>((e) => e.issue.number),
      COMMENT_ID: githubEvent<IssueCommentCreatedEvent>((e) => e.comment.id),
      COMMENTER: githubEvent<IssueCommentCreatedEvent>((e) => e.comment.user.login),
      // The parse step's own word that it ran, and the node's state: the two facts the
      // commands rule (#217) needs to speak only where the machinery would have read the
      // comment at all. See `guard-comment-during-run.ts`.
      PARSED: parseCommandStep.outputs.parsed,
      STATE: githubEvent<IssueCommentCreatedEvent>((e) => e.issue.state),
    },
    run: `${scriptCommandWithArgs(WORKTREE_MACHINERY, guardCommentRef, { number: "\${NUMBER}", "comment-id": "\${COMMENT_ID}", commenter: "\${COMMENTER}", parsed: "\${PARSED}", state: "\${STATE}" })}\n`,
  },
  ["blocked"] as const,
);

/**
 * The second guard: a command on an issue or pull request that is closed.
 *
 * Narrower than the in-progress guard in three ways, each of which would otherwise
 * make it fire where it has no business. It runs only once a command was actually
 * parsed -- an ordinary comment on a closed issue is just a comment, and a refusal
 * posted on one would be the machinery talking to itself. It skips `/stop`, because an
 * agent can close the issue it is working on and that is the one moment a stop is
 * needed. And it skips a comment the in-progress guard already caught, so a person
 * does not get two notices about one comment.
 */
const closedGuardStep = new TypedOutputsStep(
  {
    name: "Guard: refuse a command on a closed issue or pull request",
    id: "closed-guard",
    if:
      `(${IS_HUMAN_COMMENT}) && ${parseCommandStep.rawOutputs.control} != 'stop' && ` +
      `(${parseCommandStep.rawOutputs.agent} != '' || ${parseCommandStep.rawOutputs.control} != '') && ` +
      `${guardStep.rawOutputs.blocked} != 'true'`,
    shell: "bash",
    env: {
      GH_TOKEN: "${{ github.token }}",
      GITHUB_REPOSITORY: "${{ github.repository }}",
      NUMBER: githubEvent<IssueCommentCreatedEvent>((e) => e.issue.number),
      COMMENTER: githubEvent<IssueCommentCreatedEvent>((e) => e.comment.user.login),
      FROM_COMMAND: parseCommandStep.outputs.agent,
      FROM_CONTROL: parseCommandStep.outputs.control,
    },
    run: `if [ -n "$FROM_COMMAND" ]; then COMMAND="/$FROM_COMMAND"; else COMMAND="!$FROM_CONTROL"; fi
${scriptCommandWithArgs(WORKTREE_MACHINERY, guardCommandOnClosedRef, {
  number: "\${NUMBER}",
  commenter: "\${COMMENTER}",
  command: "\${COMMAND}",
})}
`,
  },
  ["blocked"] as const,
);

/**
 * `!upgrade`: dispatch the update workflow, which takes a newer release onto this tree.
 *
 * The workflow — not a run on this node — because an update is an action on the
 * deployment, not work on the thread: it pushes its own branch and opens its own
 * pull request, and the thread that asked gets the answer from that run (the
 * workflow is started with this thread's number as its `source`). One update at a
 * time is the workflow's own concurrency group, so two `!upgrade` comments queue
 * rather than race.
 */
const upgradeStep = new TypedOutputsStep({
  name: "Dispatch the update workflow",
  if: `${parseCommandStep.rawOutputs.control} == 'upgrade' && ${guardStep.rawOutputs.blocked} != 'true' && ${closedGuardStep.rawOutputs.blocked} != 'true'`,
  shell: "bash",
  env: {
    GH_TOKEN: "${{ github.token }}",
    REPO: "${{ github.repository }}",
    NUMBER: githubEvent<IssueCommentCreatedEvent>((e) => e.issue.number),
  },
  // Through the bridge, not `gh workflow run` in this step: a comment command
  // starts a run by name, and the contract (`tests/contract/dispatch-sites.test.ts`)
  // keeps every such call in one module — the closed-target guard and the ops-log
  // entry travel with it. `NUMBER` is the thread that asked, so the update
  // answers where the request was made.
  run: `${scriptCommandWithArgs(WORKTREE_MACHINERY, dispatchUpdateRef, { repo: "\${REPO}", source: "\${NUMBER}" })}\n`,
});

const targetStep = new TypedOutputsStep(
  {
    name: "Resolve target context",
    id: "target",
    shell: "bash",
    env: {
      NUMBER: githubEvent<IssueCommentCreatedEvent>((e) => e.issue.number),
      IS_PR: `\${{ toJSON(${githubEventRaw<IssueCommentCreatedEvent>((e) => e.issue.pull_request)} != null) }}`,
      NOTIFY: githubEvent<IssueCommentCreatedEvent>((e) => e.comment.user.login),
    },
    run: `echo "number=\${NUMBER}" >> "$GITHUB_OUTPUT"
if [ "$IS_PR" = "true" ]; then
  echo "type=pr" >> "$GITHUB_OUTPUT"
else
  echo "type=issue" >> "$GITHUB_OUTPUT"
fi
echo "notify=\${NOTIFY}" >> "$GITHUB_OUTPUT"
`,
  },
  ["number", "type", "notify"] as const,
);

/**
 * `/stop`: take the comment out of the thread and leave the request the run polls for.
 *
 * See `request-stop.ts`. Nothing here waits for the run to actually stop -- that is a
 * different job on a different machine, and the notice saying it stopped is posted by
 * that job, which is the only one that knows.
 */
const stopStep = new TypedOutputsStep({
  name: "Request a stop",
  if: `${parseCommandStep.rawOutputs.control} == 'stop'`,
  shell: "bash",
  env: {
    GH_TOKEN: "${{ github.token }}",
    NUMBER: githubEvent<IssueCommentCreatedEvent>((e) => e.issue.number),
    COMMENT_ID: githubEvent<IssueCommentCreatedEvent>((e) => e.comment.id),
    COMMENTER: githubEvent<IssueCommentCreatedEvent>((e) => e.comment.user.login),
    // The comment is about to be deleted, so its text has to travel with the step: the
    // receipt names the commands after the `/stop` and preserves the rest (#297).
    ATOMATON_COMMENT_BODY: githubEvent<IssueCommentCreatedEvent>((e) => e.comment.body),
  },
  run: `${scriptCommandWithArgs(WORKTREE_MACHINERY, requestStopRef, {
    number: "\${NUMBER}",
    "comment-id": "\${COMMENT_ID}",
    commenter: "\${COMMENTER}",
  })}\n`,
});

/**
 * `/resume`: fill in the agent name from what last ran here, and dispatch it.
 *
 * A step and not part of the parser, because the answer is in the thread rather than
 * in the comment -- see `resolve-resume-agent.ts`.
 */
const resumeStep = new TypedOutputsStep(
  {
    name: "Resolve the agent to resume",
    id: "resume",
    if: `${parseCommandStep.rawOutputs.control} == 'resume'`,
    shell: "bash",
    env: {
      GH_TOKEN: "${{ github.token }}",
      NUMBER: githubEvent<IssueCommentCreatedEvent>((e) => e.issue.number),
    },
    run: `${scriptCommandWithArgs(WORKTREE_MACHINERY, resolveResumeAgentRef, { number: "\${NUMBER}" })}\n`,
  },
  ["agent"] as const,
);

/**
 * `/resume`: bring back the rest of what a stop held.
 *
 * The node the comment was typed on goes through the ordinary dispatch below, like
 * every other command. This starts its descendants, because a stop reaches the work
 * under an issue and a resume that did not would leave a chain half-running — and
 * would hand somebody the checklist the work tree exists to remove.
 *
 * Best-effort: it starts runs and reports, and never fails the job. The run the person
 * asked for is already on its way by the time this matters.
 */
const resumeSubtreeStep = new TypedOutputsStep({
  name: "Resume the work this issue was stopped with",
  if: `${parseCommandStep.rawOutputs.control} == 'resume' && ${guardStep.rawOutputs.blocked} != 'true' && ${closedGuardStep.rawOutputs.blocked} != 'true'`,
  shell: "bash",
  env: {
    GH_TOKEN: "${{ github.token }}",
    GITHUB_REPOSITORY: "${{ github.repository }}",
    NUMBER: githubEvent<IssueCommentCreatedEvent>((e) => e.issue.number),
    NOTIFY: githubEvent<IssueCommentCreatedEvent>((e) => e.comment.user.login),
  },
  run: `${scriptCommandWithArgs(WORKTREE_MACHINERY, resumeSubtreeRef, { number: "\${NUMBER}", notify: "\${NOTIFY}" })}
`,
});

/**
 * The one agent name this job dispatches, from whichever command produced it.
 *
 * Also where the guard finally takes effect. It used to work by suppressing the
 * parse, which is no longer possible now that the guard reads the parse -- so what it
 * suppresses is the dispatch, which is the thing it was protecting all along.
 */
const dispatchStep = new TypedOutputsStep(
  {
    name: "Decide what to dispatch",
    id: "dispatch",
    shell: "bash",
    env: {
      FROM_COMMAND: parseCommandStep.outputs.agent,
      FROM_RESUME: resumeStep.outputs.agent,
      BLOCKED: guardStep.outputs.blocked,
      CLOSED: closedGuardStep.outputs.blocked,
    },
    run: `if [ "$BLOCKED" = "true" ] || [ "$CLOSED" = "true" ]; then
  AGENT=""
else
  AGENT="\${FROM_COMMAND:-\${FROM_RESUME}}"
fi
echo "agent=\${AGENT}" >> "$GITHUB_OUTPUT"
echo "dispatching: \${AGENT:-nothing}"
`,
  },
  ["agent"] as const,
);

const commandErrorStep = new TypedOutputsStep({
  name: "Report invalid slash command",
  if: `${parseCommandStep.rawOutputs.error} != ''`,
  shell: "bash",
  env: {
    GH_TOKEN: "${{ github.token }}",
    NUMBER: targetStep.outputs.number,
    ERROR: parseCommandStep.outputs.error,
  },
  // Tagged `exclude`: this is addressed to the person who typed the command, not to
  // the model. An untagged copy joins the next run's context as something the agent
  // was told, when what it actually says is that somebody's command was malformed.
  //
  // Not a turn comment: the command never parsed, so it never became an `asked` event
  // and there is no turn here to end. Writing an ending would put a turn on the thread
  // that nobody started.
  run: `gh issue comment "\${NUMBER}" --body "${LLM_CONTEXT_TAG.write("exclude")}
Atomaton command error: \${ERROR}"
`,
});

/**
 * A command on a pull request goes through validation, not straight to the agent.
 *
 * The run a person is asking for is a judgement about a commit, and starting it
 * immediately means it reads a CI result that does not exist yet -- so it either
 * waits with nothing able to wake it, or reviews a commit whose checks have not
 * run. Validation is the thing that runs CI and waits, and it is the one place that
 * decides what a result may start.
 *
 * So this is the same path an agent's handoff takes, and the same one a push takes.
 * One place knows how to wait, and every agent start on a pull request goes through
 * it.
 *
 * `asked-by-person` is one bit now: whether the CI-waiting comment is worth a
 * person's thread while validation waits. It no longer routes the verdict -- red
 * and green are gated the same way, on where the thread's ball sits. See
 * `notifyCiWaiting` in `validate-pull-request.ts`.
 *
 * There is deliberately no "CI is waiting" comment in this workflow, though the wait
 * is minutes long. It used to be one, posted the moment the command was handed over
 * -- and it said "`<agent>` will start once CI finishes" before validation had
 * decided anything: validation reuses a CI run that already finished, so its most
 * common case promised a wait that did not exist -- and it promised an agent on
 * outcomes where nobody is dispatched at all (#271). The
 * comment now lives where the wait is known -- `validate-pull-request.ts`'s
 * `notifyCiWaiting`, posted only when CI actually runs and only for a person's
 * command.
 *
 * The branch is not read here. This step used to run
 * `gh pr view --json headRefName` and hand the answer straight on, which for a pull
 * request from a fork is a branch of the fork — or, worse, a same-named branch of this
 * repository — and validation runs CI with `--ref` against this repository (#344). It
 * now arrives inside `dispatch-pr-validation.ts`, resolved through the same three gates
 * a `pr` run's checkout uses, and a refusal is posted on the pull request addressed to
 * the person rather than left as a branch name that does not exist.
 */
const prValidationStep = new TypedOutputsStep({
  name: "Hand the pull request to validation, which waits for CI",
  if:
    `${dispatchStep.rawOutputs.agent} != '' && ${targetStep.rawOutputs.type} == 'pr' && ` +
    `${guardStep.rawOutputs.blocked} != 'true' && ${closedGuardStep.rawOutputs.blocked} != 'true'`,
  shell: "bash",
  env: {
    GH_TOKEN: "${{ github.token }}",
    REPO: "${{ github.repository }}",
    NUMBER: targetStep.outputs.number,
    // Who a refusal is addressed to. The comment is the only thing the person who
    // asked for this run will read; the job's red mark is for whoever looks at the
    // Actions tab.
    COMMENTER: githubEvent<IssueCommentCreatedEvent>((e) => e.comment.user.login),
    // The person's command IS the ask (#285): the run validation eventually
    // dispatches claims this comment, and the answers-request check verifies the
    // CI wait against it.
    ASK: githubEvent<IssueCommentCreatedEvent>((e) => e.comment.id),
  },
  run: `${scriptCommandWithArgs(WORKTREE_MACHINERY, dispatchPrValidationRef, {
    repo: "\${REPO}",
    number: "\${NUMBER}",
    commenter: "\${COMMENTER}",
    "asked-by-person": "true",
    ask: "\${ASK}",
  })}
`,
});

export const atomatonManualComment = new Workflow("atomaton-manual-comment", {
  name: "Atomaton Manual Comment",
  // The run's own name, carrying the node. The run watch (atomaton-run-watch)
  // triggers on this workflow's completion, and a `workflow_run` event carries no
  // inputs — the display title is how it learns the node. Most of this workflow's
  // runs dispatch nothing (an ordinary remark, a comment the guard removed), and
  // the watch's second gate is what keeps it silent on those; the title only has
  // to name the node.
  //
  // NOT on a pull request, though: `issue_comment` fires for pull requests too,
  // and a PR command dispatches validation instead of calling the runner, so that
  // run completes without taking the turn at all. A `#N` title there would read as
  // a node mid-run — the watch would post its "run ended without reporting" notice
  // while validation and the runner were still to come, and hand the guard to the
  // person while a run was about to take it. So PR runs keep the workflow's own
  // name, which no title shape reads as a node; the PR chain is watched through
  // the runner run that validation eventually starts, whose title carries the
  // agent. (`issue.pull_request` is present only when the comment is on one.)
  "run-name": "${{ github.event.issue.pull_request == null && format('#{0}', github.event.issue.number) || 'Atomaton Manual Comment' }}",
  on: {
    issue_comment: { types: ["created"] },
  },
  permissions: ATOMATON_WORKFLOW_PERMISSIONS,
}).addJobs(
  startJob(
    "parse",
    {
      "runs-on": "ubuntu-latest",
      "timeout-minutes": SCRIPT_JOB_TIMEOUT_MINUTES,
      // Broader than PARSE_ALLOWED on purpose: this job now also needs to
      // run for ANY human comment (regardless of association) so guardStep
      // can reject it while atomaton/in-progress is active -- actual
      // parsing/dispatch stays restricted to PARSE_ALLOWED via
      // parseCommandStep's own `if:` above.
      if: IS_HUMAN_COMMENT.or(
        JobCondition.is(COMMENT_USER_TYPE, "Bot").and(
          JobCondition.of(`contains(${COMMENT_BODY}, '${DISPATCH_TAG.marker}')`),
        ),
      ),
      outputs: {
        agent: dispatchStep.outputs.agent,
        session_mode: parseCommandStep.outputs.session_mode,
        number: targetStep.outputs.number,
        type: targetStep.outputs.type,
        notify: targetStep.outputs.notify,
      },
    },
    [
      defaultBranchCheckout("Checkout the default branch, whose machinery this is"),
      new SetupBunAction({ name: "Setup Bun" }),
      // Parse first: the guard below has to know whether this is the one command it
      // must let through.
      parseCommandStep,
      guardStep,
      closedGuardStep,
      targetStep,
      stopStep,
      upgradeStep,
      resumeStep,
      resumeSubtreeStep,
      dispatchStep,
      commandErrorStep,
      prValidationStep,
    ],
  )
    // A pull request's command does NOT start the runner here. It goes through
    // validation, which runs CI and waits, and dispatches whoever the result calls
    // for -- see `prValidationStep`. Starting the runner directly would have the
    // agent read a CI result that does not exist yet.
    //
    // `JobCondition.isNot(parseJob.rawOutputs.type, "pr")` rather than a string. The
    // condition used to be written out by hand, and it named `targetStep` -- a step
    // reference in a job-level `if:`, which GitHub refuses as an unparseable file.
    // A `JobCondition` can only be built from a job's own output, so the mistake is
    // now a compile error.
    .then((parseJob) =>
      dispatchToAtomaRunner(
        parseJob,
        "inherit",
        parseJob.outputs.session_mode,
        JobCondition.isNot(parseJob.rawOutputs.type, "pr"),
        // The command this run consumes IS the ask (#285): the runner claims it at
        // start, and the ending it writes names the same comment back.
        "${{ github.event.comment.id }}",
      ),
    )
    .jobs(),
);
