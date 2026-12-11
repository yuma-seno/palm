import { Workflow, type GeneratedWorkflowTypes as GWT } from "@github-actions-workflow-ts/lib";
import { startJob, TypedOutputsStep } from "./actions/base.ts";
import { ATOMATON_WORKFLOW_PERMISSIONS } from "./actions/permissions.ts";
import { AGENT_DEFINITIONS_DIR } from "../domain/machinery/machinery-layout.ts";
import { WORKTREE_MACHINERY, machineryPath, scriptCommandWithArgs } from "./actions/script-call.ts";
import { dataCheckout, defaultBranchCheckout } from "./actions/machinery-checkout.ts";
import { SetupBunAction } from "./actions/third-party.ts";
import { ATOMA_DEFAULT_VERSION, installAtomaCliStep } from "./actions/atoma-cli.ts";
import { RUN_DIR_EXPR } from "./runner/paths.ts";
import { ref as expireChecksWaitRef } from "../entrypoints/machinery/expire-checks-wait.ts";
import { ref as validatePullRequestRef } from "../entrypoints/machinery/validate-pull-request.ts";
import { ref as validateDeliverableRef } from "../entrypoints/machinery/validate-deliverable.ts";
import { ref as dispatchAgentRef } from "../entrypoints/machinery/dispatch-agent.ts";
import { ref as manageTurnLabelsRef } from "../entrypoints/machinery/manage-turn-labels.ts";

// Runs CI against an agent's pull request and decides who works next.
//
// It is a workflow of its own rather than steps at the end of the engineer's
// run, because waiting is the point and the engineer's run is the wrong place to
// wait: it holds the `atomaton/in-progress` label and the per-issue concurrency
// group, so several minutes of polling there stalls everything else queued
// behind that issue. This job holds neither.
//
// `workflow_dispatch` is the only trigger, and `create_pr` is what dispatches it.
// It cannot listen for the pull request instead: GitHub starts no workflow run
// for events GITHUB_TOKEN triggers, and an agent's pull request is created with
// GITHUB_TOKEN. Dispatch is the documented exception.
//
// See `scripts/validate-pull-request.ts` for why the check has to be written
// through the Checks API, and what must not be tidied away.
//
// It also checks the deliverable the pull request would merge, before asking CI to
// run at all. An agent editing its own tool surface is ordinary work, and until now
// it could merge a `.github/atomaton/` that stops the next run from starting: atoma
// resolves every name in an agent's `mcp_servers` against tools.yaml and aborts
// before a single server starts, so the failure landed on whoever triggered the
// next run rather than on this pull request. See `scripts/validate-deliverable.ts`.

/**
 * Where the pull request's own tree is checked out, beside the default-branch one.
 *
 * This job runs on the default branch — `gh workflow run` with no `--ref` — so its
 * first checkout is the machinery: the scripts, and the atoma binary's version. The
 * content being judged is the pull request's, and it has to be fetched separately.
 *
 * That separation is the whole security story of this step. Everything under here is
 * DATA: a YAML file parsed, agent definitions and a tools file handed to a binary
 * downloaded from a release. Nothing in it is executed, nothing in it decides how
 * the validation behaves, and no script is loaded from it — which matters because
 * this job holds `checks: write` and could otherwise be made to write its own
 * passing check.
 *
 * The head branch this runs against is always one of this repository's own, and each
 * entrance is what makes that true. A person's `/<agent>` comment on a pull request
 * goes through `dispatch-pr-validation.ts`, which resolves the head branch with the
 * same three gates a `pr` run uses (`entrypoints/machinery/lib/pr-head-branch.ts`) and
 * refuses a fork's head with a comment instead of dispatching it; `create_pr` and the
 * push re-validation pass a branch the agent itself pushed here. A fork's head
 * therefore does not arrive here — and a name that did would fail `--ref` to resolve
 * rather than validate anything of this repository's.
 */
const PR_HEAD_DIR = "pr-head";

/**
 * The file the two steps below pass between them, one problem per line.
 *
 * A file rather than a step output because it is a list, and a step output is one
 * line: `$GITHUB_OUTPUT` takes a multi-line value only through a delimiter block,
 * and the engineer needs every problem at once rather than one per round trip.
 *
 * Outside the workspace, so neither checkout can have placed it and nothing commits
 * it.
 */
const DELIVERABLE_REPORT = "${RUNNER_TEMP}/atomaton-deliverable-problems.txt";

/**
 * The file saying why the deliverable check could not be performed at all, when it could
 * not (#1185).
 *
 * A second file rather than a marker line in the first one, because the two are different
 * answers and the verdict script renders them differently: the report is a problem list
 * about the pull request's `.github/atomaton/`, and this is the sentence that nothing about
 * that tree was checked. Written empty whenever the check ran, so — like the report —
 * absence is "the step did not run".
 */
const CANNOT_CHECK_REPORT = "${RUNNER_TEMP}/atomaton-deliverable-cannot-check.txt";

/**
 * Check the deliverable, and let both of its answers through to the next step.
 *
 * The distinction the exit code carries is the point. 1 means the deliverable is
 * inconsistent, which is a verdict about the pull request and belongs on the check
 * run `validate-pull-request.ts` writes — failing the job here would leave the
 * required context pending forever and dispatch nobody, so an ordinary mistake
 * would need a human every time. Above 1 means the check did not happen, and that
 * must not be able to look like a clean one.
 *
 * It does not fail the job any more (#1185). A job that dies here never reaches the
 * verdict script, so nothing is written on the pull request: no failing check, no
 * comment saying why, and — the residue the reporter found on an old tree — a person's
 * `/<agent>` command still on the thread with nothing behind it. The reason travels on
 * `--cannot-check` instead and the verdict script makes of it what it makes of every
 * other answer: failing checks, a comment, and the take-down of a command no run is
 * coming for. What still fails the job is 2 with no reason written, because that is the
 * script saying the check did not happen and not saying why — an answer nobody can act on.
 */
const deliverableStep = new TypedOutputsStep({
  name: "Validate the deliverable this pull request would merge",
  shell: "bash",
  // The one credential this step needs, and the only thing it is for: a tree from
  // another release is judged by that release's own config declaration, which the
  // script downloads from the release asset of the version the tree names. Nothing
  // here is read from the tree but which version that is, and nothing under it is
  // executed -- see `scripts/validate-deliverable.ts`.
  env: { GH_TOKEN: "${{ github.token }}" },
  run: `STATUS=0
${scriptCommandWithArgs(WORKTREE_MACHINERY, validateDeliverableRef, {
    root: PR_HEAD_DIR,
    report: DELIVERABLE_REPORT,
    "cannot-check": CANNOT_CHECK_REPORT,
  })} || STATUS=\$?
if [ "\$STATUS" -gt 1 ] && [ ! -s "${CANNOT_CHECK_REPORT}" ]; then
  echo "::error::the deliverable could not be validated and gave no reason; see the log above"
  exit 1
fi
`,
});

const validateStep = new TypedOutputsStep(
  {
    name: "Run CI and write its result where the ruleset looks",
    id: "validate",
    shell: "bash",
    env: { GH_TOKEN: "${{ github.token }}" },
    run: `${scriptCommandWithArgs(WORKTREE_MACHINERY, validatePullRequestRef, {
      repo: "${{ github.repository }}",
      number: "${{ inputs.number }}",
      branch: "${{ inputs.branch }}",
      // The definitions the pull request's own `/<agent>` line is resolved against.
      // The machinery's, not the pull request's: a name is checked against what
      // this repository can actually dispatch, and a pull request that renamed an
      // agent in its own tree has not renamed it here yet.
      "def-dir": machineryPath(WORKTREE_MACHINERY, AGENT_DEFINITIONS_DIR),
      "asked-by-person": "${{ inputs.asked_by_person }}",
      // The ask this validation was started for (#822): the person's command, the push
      // comment, the `waiting` ending that opened the pull request. Two things are judged
      // against it — a verdict that dispatches nobody takes that command down, and the
      // label anchor reads it — and it is also the identity of the run the verdict starts
      // while it exists (#285). It is NOT what decides anything when it is empty: the
      // request a body-only pull request carries is read off the thread (#1230).
      ask: "${{ inputs.ask }}",
      "deliverable-report": DELIVERABLE_REPORT,
      // Why the check could not be performed, when it could not: a verdict of its own,
      // and the one that stops a person's command being left with nothing behind it.
      "cannot-check": CANNOT_CHECK_REPORT,
      // The pull request's own tree, read here for conflict markers. A tree carrying
      // them is waiting for somebody to resolve it rather than failing at the work, and
      // this is where the pull request is told which of the two it is (#674).
      "head-tree": PR_HEAD_DIR,
    })}\n`,
  },
  // `ci_run` is the run this wait was on, and one reader below needs it: the expiry that
  // follows a no-conclusion verdict reads that run again at its own moment, because this
  // step's read is already seconds old by then (#1158).
  //
  // `cannot_check` is the other absence (#1185): `conclusion` is empty for a verdict that
  // could not judge the tree as well as one whose run never finished, and the expiry step
  // reads this to stay away from the half it has nothing to say about.
  [
    "next_agent",
    // How the thread carries the request that names the next agent (#1230): a comment
    // by id, or the pull request's own body. The dispatch verifies THAT request before
    // it starts anything, and an empty ask is no longer a state it can be in.
    "next_claim_kind",
    "next_claim_id",
    "conclusion",
    "verdict_passed",
    "hand_to_person",
    "summary",
    "ci_run",
    "cannot_check",
  ] as const,
);

export const atomatonValidatePr = new Workflow("atomaton-validate-pr", {
  name: "Atomaton Validate PR",
  // Cast for the same upstream reason atomaton-runner.wac.ts casts: the generated
  // `WorkflowDispatchInput.default` type is a json-schema-to-typescript quirk.
  // Structurally this is valid `workflow_dispatch` YAML.
  on: {
    workflow_dispatch: {
      inputs: {
        number: { description: "Pull request number", required: true, type: "string" },
        branch: { description: "Head branch of the pull request", required: true, type: "string" },
        // No `reviewer` and no `engineer`. Both names are read from the pull
        // request itself -- the `/<agent>` line in its body, and the
        // `atomaton:origin-agent` tag naming whoever opened it -- so a dispatch
        // argument would be a second answer that goes stale the moment the pull
        // request is validated again. See `validate-pull-request.ts`.
        ask: {
          description:
            "Ask comment id this validation was started for — the person's command, the push comment, the parked ending (#822). Empty when a merge or a body-named request started it; the request the dispatched run answers is read from the pull request itself (#1230)",
          required: false,
          type: "string",
          default: "",
        },
        asked_by_person: {
          description: "Whether a person asked for this run, which decides whether the CI-waiting comment is posted for them",
          required: false,
          type: "string",
          default: "false",
        },
      },
    },
  } as unknown as GWT.Workflow["on"],
  permissions: {
    ...ATOMATON_WORKFLOW_PERMISSIONS,
    // Writing the mirrored check run. Without this the pull request can never
    // satisfy a required status check -- see validate-pull-request.ts.
    checks: "write",
  },
}).addJobs(
  startJob(
    "validate",
    {
      "runs-on": "ubuntu-latest",
      // Long enough for a slow CI run, short enough that a hung one does not
      // occupy a runner all day. The script's own deadline is shorter still, so
      // it reports "no conclusion" and writes a failing check rather than being
      // killed here with nothing recorded.
      "timeout-minutes": 45,
      // One validation per pull request at a time. A second push while the first
      // is still polling would otherwise race to write the same check.
      concurrency: {
        group: "atomaton-validate-${{ inputs.number }}",
        "cancel-in-progress": true,
      },
      permissions: { ...ATOMATON_WORKFLOW_PERMISSIONS, checks: "write" },
    },
    [
      defaultBranchCheckout("Checkout the default branch, whose machinery this is"),
      dataCheckout("Checkout the pull request's own tree, as data", {
        ref: "${{ inputs.branch }}",
        path: PR_HEAD_DIR,
      }),
      new SetupBunAction({ name: "Setup Bun" }),
      // The version the runner would install by default. A dispatch that overrides
      // `atoma_version` for a RUN is not reflected here, so the validation reads the
      // deliverable as the default-version binary does — which is what a repository
      // that never overrides it gets, and what an adopter's next run will use.
      installAtomaCliStep(ATOMA_DEFAULT_VERSION),
      deliverableStep,
      validateStep,
      // Through `scripts/dispatch-agent.ts`, and so through `adapters/actions/dispatch.ts`, rather
      // than the `gh workflow run atomaton-runner.yml` written here before. That copy
      // refused no closed target and wrote no ops-log entry — the guarantees
      // `dispatchRunner` exists to make unforgettable, and this was one of the two
      // call sites that had forgotten them.
      //
      // Nothing is echoed afterwards. The old line said "Dispatched ..." whether or
      // not anything had been, and a refusal now says so itself.
      new TypedOutputsStep({
        name: "Dispatch the agent the result calls for",
        // Empty when the verdict dispatches nobody: CI never reported (there is no
        // defect to hand anyone, so the failing check stands and a human picks it
        // up), the thread names no agent, or the thread's ball is somewhere other
        // than a call waiting for this answer -- a run in flight, a chain already
        // carrying the call, a turn handed back to a person. Nothing is posted on
        // those verdicts either: the run that holds the turn says the next word,
        // and a red verdict has already left its failure comment.
        if: `${validateStep.rawOutputs.next_agent} != ''`,
        shell: "bash",
        env: {
          GH_TOKEN: "${{ github.token }}",
          // Where the dispatch writes its ops entry: the same path the runner gives its
          // own steps, so the record lands in a run directory rather than in `/tmp`,
          // where `adapters/runner/ops-log.ts` puts it when nobody says otherwise.
          // Unset, this dispatch — and the `dispatch-attempt` entries a refused one
          // writes (#938) — went to a path nobody reads, on a machine that keeps none of
          // it. This job has no run directory of its own, so the step creates one.
          ATOMATON_OPS_LOG: `${RUN_DIR_EXPR}/atomaton_ops.log`,
          AGENT: validateStep.outputs.next_agent,
          NUMBER: "${{ inputs.number }}",
          SUMMARY: validateStep.outputs.summary,
          VERDICT_PASSED: validateStep.outputs.verdict_passed,
          REPO: "${{ github.repository }}",
          // The request the run this step starts answers (#1230), as the verdict read it
          // off the thread: a comment's id, or the pull request's own body. It replaces
          // `inputs.ask` here — that input names what THIS validation was started for
          // (the person's command, the push comment, the `awaiting-checks` result), which
          // is a different question from what the pull request asks for now, and reading
          // it as the dispatch's ask is what left a body-named reviewer unstarted.
          CLAIM_KIND: validateStep.outputs.next_claim_kind,
          CLAIM_ID: validateStep.outputs.next_claim_id,
        },
        run: `mkdir -p "${RUN_DIR_EXPR}"
${scriptCommandWithArgs(WORKTREE_MACHINERY, dispatchAgentRef, {
          agent: "\${AGENT}",
          number: "\${NUMBER}",
          type: "pr",
          repo: "\${REPO}",
          // This dispatch fulfils the request the pull request carries — the command a
          // person typed, the push comment, or the reviewer line its body was opened
          // with (#1230). Naming it is what replaces the outstanding-request check
          // (the request's own claim is verified instead, #283) and what stops an
          // ask-less dispatch being refused in silence: the claim is a value, not an
          // id that may be empty, so "answers a request but names none" cannot be
          // written. A thread whose ball moved while CI ran — a reviewer already
          // dispatched and finished — refuses quietly.
          "claim-kind": "\${CLAIM_KIND}",
          "claim-id": "\${CLAIM_ID}",
          // This workflow run's id (#194): a refusal here — the pull request closed
          // while CI ran — ends the wait it was fulfilling, and the refused ending
          // written on the notice is what tells the thread so. Without it the ask
          // would stay an open promise nothing answers.
          "run-id": "${{ github.run_id }}",
          // What this run's verdict said about the work, so the claim's verification
          // can tell a verdict it would re-deliver (#282) from the fix push it exists
          // to hand back to the reviewer: green confirms the thread's newest
          // `returned` verdict, red refutes it and the retry goes.
          "verdict-passed": "\${VERDICT_PASSED}",
          context: "validation of #\${NUMBER} finished: \${SUMMARY}",
        })}
`,
      }),
      // The other half of the dispatch above, and the reason #821 exists: a pull
      // request opened with `reviewer: ""` names nobody, so the green verdict
      // dispatches nobody and the pull request sat with no label saying it was a
      // person's turn. `unattendedNotice` told them on the pull request; the label is
      // the same fact where a board or a filter reads it.
      //
      // The conditions are this step's whole safety argument, so both are on the
      // verdict rather than re-read here. `next_agent == ''` is "nobody was
      // dispatched"; `hand_to_person == 'true'` is the script's own answer that the
      // verdict was GREEN and the thread's ball was free or parked. Red is excluded
      // deliberately: `applyTurnLabels("with-person")` runs the hand-off check
      // (#632), which dispatches a validation for a required check that is missing or
      // failing on the head — on red, every time — and that validation's verdict would
      // land back here. Green means the mirror this run just wrote is passing, so the
      // check skips. See `handsToPerson` for the whole rule.
      //
      // The label write is `manage-turn-labels`'s own, not a second copy: it removes
      // `in-progress` as it adds `waiting-for-person`, and it writes nothing on a node
      // that closed while CI ran (#352).
      //
      // The anchor rides with it (#1043): without `--ask` the script's shared handover
      // judgment is never asked, so a person's `/reviewer` written while the dispatch
      // step was deciding, or a parallel validation that claimed the same ask, got
      // `waiting-for-person` written under a run that is already going. `--ask` is the
      // comment this validation was started for and `--run-id` this workflow run's own
      // id, the same pair the expiry step below carries.
      new TypedOutputsStep({
        name: "Move the turn labels: a green verdict with nobody to start hands the pull request to a person",
        if:
          `${validateStep.rawOutputs.next_agent} == '' && ` +
          `${validateStep.rawOutputs.hand_to_person} == 'true'`,
        shell: "bash",
        env: {
          GH_TOKEN: "${{ github.token }}",
          NUMBER: "${{ inputs.number }}",
          ASK: "${{ inputs.ask }}",
          RUN_ID: "${{ github.run_id }}",
        },
        run: `${scriptCommandWithArgs(WORKTREE_MACHINERY, manageTurnLabelsRef, { phase: "with-person", number: "\${NUMBER}", repo: "\${{ github.repository }}", ask: "\${ASK}", "run-id": "\${RUN_ID}" })}\n`,
      }),
      // The one verdict that leaves nobody to run and a node held for a wait that will
      // not finish (#937): a validation whose CI never concluded. A machinery-asked
      // validation is holding a node that ended `awaiting-checks` — the guard is on and
      // the thread's newest word is `waiting` — so "nobody was dispatched" here means the
      // wait expires, and the turn is a person's.
      //
      // `next_agent == ''` is the fact the notice claims, and it is what keeps the other
      // two verdicts that reached no CI answer out of here. `conclusion` is empty for
      // them too — `deliverable-invalid` never ran CI at all and `dispatch-refused` is
      // what it says — but both of them carry a next agent and the dispatch step above
      // starts it. Telling a person "nothing is running now" while that run starts, and
      // writing `waiting-for-person` under a run that is about to write `running`, is two
      // labels settling in whichever order the runs finish.
      //
      // `handsToPerson` is `passed`-only on purpose (red dispatches the fix, and the
      // hand-off check would loop — see above), so this is where that rule's other side
      // lives: `expire-checks-wait.ts` hands back with `handoffCheck: false`, for the same
      // reason red is excluded there.
      //
      // Not for a person's command either: `asked_by_person` means somebody typed
      // `/<agent>`, and #822's take-down already names them — a second notice would be
      // the same fact twice, with the labels moved under a run that person just asked
      // for.
      //
      // The ask rides along (#961): the wait's own ending is the comment it names, and
      // the expiry re-reads the thread against it before it says a person's turn came —
      // a wait that went stale behind a newer dispatch, claim or verdict stands down
      // instead of posting a notice nothing running disagrees with.
      new TypedOutputsStep({
        name: "Hand the node back: the checks this wait was for never concluded",
        if:
          `${validateStep.rawOutputs.next_agent} == '' && ` +
          `${validateStep.rawOutputs.conclusion} == '' && ` +
          `${validateStep.rawOutputs.cannot_check} != 'true' && ` +
          `\${{ inputs.asked_by_person }} != 'true'`,
        shell: "bash",
        env: {
          GH_TOKEN: "${{ github.token }}",
          REPO: "${{ github.repository }}",
          NUMBER: "${{ inputs.number }}",
          ASK: "${{ inputs.ask }}",
          // The run the validation waited on. The expiry reads it again at the moment it
          // writes, so the notice says what that run is doing then — the validation's own
          // read is seconds old by the time this step runs, and a notice that described
          // what waits usually do was wrong about a run still sitting in the queue
          // (#1158).
          CI_RUN: validateStep.outputs.ci_run,
        },
        run: `${scriptCommandWithArgs(WORKTREE_MACHINERY, expireChecksWaitRef, {
          repo: "\${REPO}",
          number: "\${NUMBER}",
          why: "no-conclusion",
          ask: "\${ASK}",
          "ci-run": "\${CI_RUN}",
        })}\n`,
      }),
    ],
  ).jobs(),
);
