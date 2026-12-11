/**
 * dispatch-targets.ts — the workflows an agent's own actions have to start.
 *
 * One fact, and this is where it is written down: **GitHub starts no workflow run
 * for an event its own token triggered.** An agent opening a pull request fires no
 * `pull_request.opened`; an agent merging fires no `push`; a deployment tagging a
 * release fires no `push` for the tag. Anything that would have chained off those
 * events has to be dispatched explicitly, and `workflow_dispatch` is the documented
 * exception that still runs.
 *
 * Every stand-in for a suppressed event is here, in `dispatch.ts`'s `dispatchRunner`,
 * or in `entrypoints/machinery/validate-pull-request.ts`'s CI dispatch — the three
 * modules allowed to call `dispatchWorkflow` — and each names the event it replaces:
 *
 * | stand-in | the event GitHub did not deliver |
 * |---|---|
 * | `dispatchPrValidation` | `pull_request.opened`, for an agent's pull request |
 * | `dispatchCi` | `push` to a pull request's head branch -- the `workflow_dispatch` that names the head commit, for the one script that still starts the checks without a verdict behind them |
 * | `dispatchCd` | `push` to the branch a merge landed on |
 * | `dispatchDeployForPush` | `push`, for the deploy that must not be started by the pushed tree |
 * | `dispatchTagDeploy` | `push` of a tag a deployment created, and the publish that follows |
 * | `dispatchPostMergeAgent` | `pull_request.closed`, when an agent did the merging |
 * | `dispatchUpdate` | `!upgrade`, and the release the notice just announced |
 * | `dispatchUpdateConflictAgent` | `update.on_new_release: pr-agent` — nothing fires for a pull request that stopped |
 * | `dispatchAgentOnFiledIssue` | `issues.opened`, which GitHub does not deliver for an issue `create_root_issue` creates with the run's own token |
 * | `dispatchConfigFindingAgent` | `issue_comment.created`, which GitHub does not deliver for the `/agent` comment `report-config-findings.ts` used to post |
 * | `dispatchRunner` (`dispatch.ts`) | every hand-off from one agent to the next |
 * | CI, in `validate-pull-request.ts` | `pull_request.opened` again — the one stand-in that cannot live here, because it has to recognise the run it started |
 *
 * A pull request closed without merging dispatches nobody: the close is told to a
 * person instead (`notify-pr-rejected.ts`), naming the agent whose branch is still
 * there to resume. It is not in this table, because the table's job is "who starts
 * runs from here" -- and starting runs from a close is what the machinery no
 * longer does.
 *
 * This header said "All four" while there were five, and three more had been
 * written outside it — two of those in a workflow's own bash, so they ran without
 * `dispatchRunner`'s closed-target guard and wrote no ops-log entry, which is the
 * exact failure `dispatch.ts` was written to make impossible. A count that goes
 * stale is the symptom; the fix is not a better count.
 * `tests/contract/dispatch-sites.test.ts` reads the calls rather than the prose:
 * `dispatchWorkflow` takes a `DispatchableWorkflow` (a type only
 * `domain/delivery/shipped-workflows.ts` can mint), `adapters/github/gh.ts` refuses a
 * dispatch argv at the spawn, and the test holds the set of modules that may name one.
 *
 * None of them throws, and each returns whether GitHub accepted it. A dispatch that
 * fails must not fail the action that prompted it — a pull request that exists
 * without its CI started is recoverable, one that was never created is not. Whether
 * a refusal is fatal is the CALLER's to decide, and one caller decides it is:
 * `scripts/dispatch-new-tags.ts` fails its job, because a deployment nobody starts
 * is one nobody notices.
 */
import { dispatchWorkflow, ghRead } from "../../adapters/github/gh.ts";
import { runWaitOptions, waitForDispatchRunNamed, type WorkflowRun } from "../../adapters/github/workflow-runs.ts";
import { DISPATCH_TAG, withLLMContext } from "../../adapters/github/tags.ts";
import { commentOnWithId } from "../../adapters/github/comments.ts";
import { getDeploySection, getWorkflowName } from "../../adapters/runner/config.ts";
import { dispatchRunner, type DispatchOutcome } from "./dispatch.ts";
import { notifyWorkflowChanges } from "./workflow-change-notice.ts";
import { reportedFromLine, type ReportingRun } from "../../domain/work/filed-issue.ts";
import { mentionPrefix } from "../../domain/work/mention.ts";
import { resolveNotify } from "../../adapters/github/notify.ts";
import { isIssueBranch } from "../../adapters/github/branch-placement.ts";
import { mergeMightDeploy, resolveDeployJobs, type DeployTrigger } from "../../domain/delivery/deploy-jobs.ts";
import { DEFAULT_CD_WORKFLOW, DEFAULT_CI_WORKFLOW, PR_VALIDATION_WORKFLOW, UPDATE_WORKFLOW, type DispatchableWorkflow } from "../../domain/delivery/shipped-workflows.ts";

// Every workflow name this module starts is a constant in
// `domain/delivery/shipped-workflows.ts`, not a string here. They were declared here, in
// a module that runs `gh` and reads config.yaml, and re-exported from here to a workflow
// generator and — once `deliverable-integrity.ts` needed them — to a module that must
// stay pure. The names are facts about what this template ships, not about dispatching,
// so they moved to where a pure module can reach them. Being `DispatchableWorkflow`
// there rather than `string` is what makes a name typed at a call site a type error.

function log(message: string): void {
  console.error(`[atomaton-github] ${message}`);
}

/**
 * Run CI on a pull request, and hand it to whoever the pull request names.
 *
 * Validation rather than a reviewer directly: the reviewer used to be dispatched
 * from here and arrived before CI had a verdict, so it either reported that it
 * would wait -- with nothing able to wake it -- or merged without one. Validation
 * runs CI first and dispatches what the result calls for: the agent the pull
 * request names when it passes, the agent that opened it when it does not. See
 * `scripts/validate-pull-request.ts`.
 *
 * Returns whether the dispatch was sent. `create_pr` ends the engineer's session
 * on success, so nothing is left running to notice a failure here: the pull request
 * would sit with no CI, no required check and no agent scheduled, while the tool
 * reported success. The caller keeps the session open instead.
 *
 * ## Which agent names are passed, and which are read
 *
 * It used to send `reviewer=<the caller's argument>` and `engineer=engineer`, and
 * the second was a literal -- so a project that renamed its engineer got a CI
 * failure handed to an agent with no definition, from a workflow nobody was
 * watching. Both names are now read from the pull request itself: the agent its
 * thread asks for, and the `atomaton:origin-agent` tag naming whoever opened it. A
 * pull request that names nobody is left for a person, and told so.
 *
 * The reviewer is read from the pull request's THREAD rather than its body alone,
 * because the body is the oldest entry in its own thread: a person commenting
 * `/reviewer` on a pull request whose body says `/engineer` asked for the reviewer,
 * and reading the body would dispatch the engineer instead. See
 * `latestRequestOn` in `adapters/github/thread.ts`.
 */
export function dispatchPrValidation(
  repo: string,
  prNumber: number,
  branch: string,
  options: {
    askedByPerson?: boolean;
    /** What started this validation — the person's command, the push comment, the parked ending. Not the dispatched run's claim (#1230). */
    ask?: string | number;
  } = {},
): boolean {
  // Before the dispatch, and inside a function whose verdict it cannot move: a pull
  // request that edits a workflow is checked against the base branch's definitions, and
  // this is the one entrance every such pull request passes through — a person's and an
  // agent's alike. See `workflow-change-notice.ts`, which never throws and never returns
  // anything for this to read.
  notifyWorkflowChanges(repo, prNumber);
  return dispatchWorkflow(
    `dispatchPrValidation: validating PR #${prNumber}`,
    PR_VALIDATION_WORKFLOW,
    [
      "--repo", repo,
      "-f", `number=${prNumber}`,
      "-f", `branch=${branch}`,
      "-f", `asked_by_person=${options.askedByPerson === true ? "true" : "false"}`,
      // What THIS validation was started for: the person's command, the push comment
      // a re-validation was armed with, the run's own `awaiting-checks` result. It is
      // not the dispatch's ask any more (#1230) — that one is the request the pull
      // request carries, which `validate-pull-request.ts` reads off the thread — but it
      // is still the take-down's (#822) and the label anchor's identity, and empty is a
      // real answer there: a validation armed by `commit_and_push` or by a merge has no
      // person's command to settle, and its request is the body's.
      "-f", `ask=${options.ask ?? ""}`,
    ],
    log,
  );
}

/**
 * After a pull request merges, re-invoke the agent that created it on the linked
 * sub-issue, instead of silently closing that sub-issue here.
 *
 * The agent is named by the `atomaton:origin-agent` tag the pull request body
 * carries. Returns whether the dispatch was sent; the caller falls back to
 * closing the issue directly when it was not.
 *
 * ## The comment asks for a judgement, not for a closure
 *
 * It said "Please confirm completion and close this sub-task", and that is the
 * first user message the re-invoked agent reads -- ahead of its system prompt in
 * the only ordering a model has. So whatever the prompt layer says about weighing
 * what merged against what the issue asked for, this line told it the answer
 * before it looked. A merge is evidence that a change was accepted, not that a
 * requirement was satisfied, and the two come apart often enough that deciding is
 * the reason to re-invoke anybody at all: an agent asked only to confirm has no
 * remaining reason to read the issue.
 *
 * Both halves move together or neither holds. `prompt-template.md`'s "After a
 * pull request you opened has merged" paragraph is the other half.
 */
export function dispatchPostMergeAgent(repo: string, subIssueNum: number, agent: string): boolean {
  return (
    dispatchDirective(repo, subIssueNum, agent, {
      context: `the pull request for #${subIssueNum} was merged, so ${agent} was to judge whether it satisfies the issue`,
      notify: resolveNotify(repo, subIssueNum),
      directive:
        "Atomaton: the pull request for this issue merged. Decide whether what merged satisfies what " +
        "this issue asked for. Say which acceptance criteria are met and which are not; conclude the " +
        "issue when they are met, and carry on with the work when they are not.",
      // This dispatch is the merging run's own conclusion. The run sits on the pull
      // request and the run it wakes sits on this issue, so the node comparison alone
      // would log `dispatch-elsewhere` — and the merged pull request's result comment
      // would then claim no agent will run next while one has just been started. See
      // `RunnerDispatch.continuesChain`.
      continuesChain: true,
    }) === "dispatched"
  );
}

/**
 * The dispatch forms a check workflow can be started in -- or the reason none is.
 *
 * Three answers, because the caller has to act on all three differently, and two of
 * them used to be one: a probe that could not answer fell back into the branch form
 * and said nothing (#832). `head` names the commit as an input, `branch` runs at the
 * pull request's branch, and `refused` carries why there is no safe form plus whose
 * fault that is -- `workflow` is a declaration that cannot be used (the pull request's
 * verdict is decided by it), `machinery` is this side failing to answer (no verdict may
 * be invented). The branch form is reachable only for a project's own workflow; see
 * `ciDispatchArgs`.
 *
 * A returned value rather than a throw: `None of them throws` is this module's
 * contract, and a caller that has to catch is a caller that decides by accident.
 */
export type CiDispatchForm =
  | { readonly form: "head"; readonly args: string[] }
  | { readonly form: "branch"; readonly args: string[] }
  | { readonly form: "refused"; readonly kind: "workflow" | "machinery"; readonly reason: string };

/**
 * Which `gh workflow run` starts a pull request's head as a check run -- and which do
 * not, and why.
 *
 * ## The dispatch names the head; it does not run the pull request's workflow
 *
 * A dispatch at `--ref <the pull request's branch>` runs that branch's copy of the
 * workflow file and of every script it calls, so a pull request judges itself. A
 * self-applied release across a rename broke on exactly that: the two copies of the
 * text and of the tool disagreed about a name. The dispatch that replaces it stays on
 * the default branch and hands the head commit in as `pr_head`, which the workflow
 * checks out as data (`atomaton-check.wac.ts` states the whole rule).
 *
 * ## `--ref` at the branch: a declaration for their workflow, never a fallback for ours
 *
 * Two different workflows reach it, for two different reasons:
 *
 * - **The project's own** (`checks.your_workflow`). Their workflow is the declaration, and
 *   `docs/pipeline/tasks/make-a-workflow-of-your-own-work-when-atomaton-starts-it.md` gives
 *   them two documented shapes, chosen by the same read this function makes of the default
 *   branch's copy: declaring `pr_head` gets their workflow started there with the head as
 *   data, and not declaring it gets it started at the pull request's branch, which is the
 *   file they wrote. Both are valid for their file, so neither is a fallback, and a project
 *   that marks `pr_head` required cannot be dispatched any other way.
 * - **The shipped workflow.** `--ref` is not reachable at all. It used to be: the read
 *   could answer "not there", and the dispatch then quietly went to the pull request's
 *   branch -- the run in which a pull request judges itself, chosen by a read that failed.
 *   The read now answers three ways and every answer other than "declares" is a refusal,
 *   so no path from the shipped workflow reaches `--ref` at the branch, probe or no probe.
 *
 * What that costs the shipped side is the window the fallback existed for: a default branch
 * older than `pr_head` can no longer validate the pull request carrying the release that
 * adds it. That pull request is refused with the reason spelled out, and the reason says
 * what a person does instead -- so the release still arrives, by a decision rather than by
 * a dispatch nobody was told about.
 */
export function ciDispatchArgs(repo: string, workflow: string, prHead: string, branch: string): CiDispatchForm {
  const target = ["--repo", repo];

  if (workflow !== DEFAULT_CI_WORKFLOW) {
    if (!branch.trim()) {
      return {
        form: "refused",
        kind: "machinery",
        reason: `no branch was given for ${workflow}, and \`--ref\` with nothing after it starts nothing.`,
      };
    }
    return prHead.trim() && defaultBranchInputDeclaration(repo, workflow, "pr_head") === "declares"
      ? { form: "head", args: [...target, "-f", `pr_head=${prHead}`] }
      : { form: "branch", args: [...target, "--ref", branch] };
  }

  if (!prHead.trim()) {
    return {
      form: "refused",
      kind: "machinery",
      reason:
        "no head commit was given. `-f pr_head=` with an empty value would check out the ref the run " +
        "was dispatched at -- the default branch -- and report a verdict on a tree nobody asked about.",
    };
  }

  const declaration = defaultBranchInputDeclaration(repo, workflow, "pr_head");
  if (declaration === "declares") {
    return { form: "head", args: [...target, "-f", `pr_head=${prHead}`] };
  }
  if (declaration === "absent") {
    return {
      form: "refused",
      kind: "workflow",
      reason:
        `the default branch's ${workflow} does not declare the pr_head input, so nothing can check ` +
        `${prHead} out: a dispatch at ${branch} would run this pull request's own copy of the workflow ` +
        "and judge itself. Merge this pull request by hand, or bring the release that declares pr_head " +
        "onto the default branch, and re-run validation.",
    };
  }
  return {
    form: "refused",
    kind: "machinery",
    reason:
      `could not read ${workflow} at the default branch, so whether it accepts pr_head is unknown. ` +
      "Nothing was dispatched -- this read used to fall back to the pull request's own branch silently.",
  };
}

/**
 * What the default branch's copy of a workflow says about an input.
 *
 * A read of the file GitHub would actually run, never of the pull request's or the
 * branch's copy: the answer decides which dispatch form is valid, and asking the thing
 * under test would be the failure both callers exist to avoid.
 *
 * Three answers rather than two, because "it is not there" and "I could not look" are
 * different facts and used to be the same one. For OUR workflow the second was the
 * dangerous one: it meant the dispatch went at the pull request's branch, and nothing
 * said a failed read had chosen the form -- so there "absent" and "unreadable" are
 * refusals, each saying which it was. A project's own workflow reads the same three
 * answers and uses two: either shape is valid for their file, so both "absent" and
 * "unreadable" take the branch form, and the read's own log line says when it failed.
 *
 * Two callers, and the reasons it can be "absent": a project's own workflow may simply
 * not declare `pr_head` (the documented second shape), and a default branch older than
 * the input predates it.
 */
function defaultBranchInputDeclaration(
  repo: string,
  workflow: string,
  input: string,
): "declares" | "absent" | "unreadable" {
  const viewed = ghRead("workflow", "view", workflow, ...(repo ? ["--repo", repo] : []), "--yaml");
  if (viewed.code) {
    log(
      `defaultBranchInputDeclaration: could not read ${workflow} at the default branch: ${viewed.stderr || viewed.stdout}`,
    );
    return "unreadable";
  }
  return new RegExp(`^\\s+${input}:\\s*$`, "m").test(viewed.stdout) ? "declares" : "absent";
}

/**
 * Start the check workflow for a pull request's head commit.
 *
 * It registers NO required context: only the check run `validate-pull-request.ts` writes
 * through the Checks API counts toward a ruleset, and a job's own check run from a
 * `workflow_dispatch` run does not (`release.yml` carries the measurement). So anything
 * recovering a missing context starts `dispatchPrValidation`, not this -- and the only
 * caller left is `dispatch-ci.ts`.
 *
 * A refused form is logged and nothing is started. This returns a boolean like every
 * other bridge here, and the refusal has no third state: whether a pull request without
 * its checks is fatal is the caller's to decide, and `dispatch-ci.ts` decides it is.
 */
export function dispatchCi(repo: string, prHead: string, branch: string): boolean {
  const workflow = getWorkflowName("ci", DEFAULT_CI_WORKFLOW);
  const dispatch = ciDispatchArgs(repo, workflow, prHead, branch);
  if (dispatch.form === "refused") {
    log(`dispatchCi: ${dispatch.reason}`);
    return false;
  }
  return dispatchWorkflow("dispatchCi", workflow, dispatch.args, log);
}

/**
 * Take a newer template release onto this repository — the doing half of the
 * machinery the notice serves (`scripts/update-atomaton.ts`).
 *
 * `!upgrade` is a comment command, and a comment fires no push and no issue event
 * GitHub would act on, so the update has to be started by name — which is why it
 * is in this table at all. `source` is the thread the command came from, so the
 * run answers where it was asked; empty means the Actions button, and the run then
 * reports only where the machinery reports anyway: the pull request, and the
 * notice when one stands open.
 */
export function dispatchUpdate(repo: string, source: number): boolean {
  return dispatchWorkflow(
    `dispatchUpdate: taking a newer release onto ${repo}`,
    UPDATE_WORKFLOW,
    ["--repo", repo, "-f", `source=${source > 0 ? String(source) : ""}`],
    log,
  );
}

/**
 * Start the agent `update.on_new_release: pr-agent` names, on the update pull
 * request that stopped on a conflict.
 *
 * The mode is a policy for the collision, so this is called by the update run itself
 * -- whoever started it. A person's `!upgrade` that collides starts the agent on a
 * repository that chose `pr-agent`, because the repository chose what happens on a
 * collision, not what happens on a comment.
 *
 * `plan.kept` never reaches here: the plan declined to decide, and a person decides.
 * Only actual conflict markers do, which is the same line the update already draws
 * between the two kinds of stop.
 *
 * The directive comment is this dispatch's marker AND its run's ask, the way the
 * post-merge re-invocation does it -- tagged `include`, because it is the first
 * message the resolving agent reads and it is what tells it what to do.
 *
 * One limit is the agent's rather than the merge's: GitHub refuses a workflow file
 * written with a token that holds no `workflow` scope (#650), and the agent's holds
 * none. The directive says so and the agent is started anyway -- the conflict is the
 * whole input a resolver needs, and a pull request whose conflicts mix the two kinds
 * is half-resolvable rather than not started at all. Withholding the workflow paths
 * here would mean deciding, before the files are read, which collision needs a
 * person.
 */
export function dispatchUpdateConflictAgent(repo: string, prNumber: number, agent: string): boolean {
  return (
    dispatchDirective(repo, prNumber, agent, {
      context: `the update pull request #${prNumber} stopped on a conflict, so ${agent} was to resolve it`,
      type: "pr",
      directive:
        "Atomaton: this pull request takes a newer release onto this tree and stopped where the two " +
        "sides disagree — the files listed above carry conflict markers naming both. Resolve them, " +
        "keeping what this repository wrote where it was deliberate and taking what the release " +
        "changed everywhere else, and say in your report which side you took for each file and why. " +
        "One limit on where you can write: a conflicted path under `.github/workflows/` is a " +
        "person's, because GitHub refuses a workflow file written with your token and the push " +
        "carrying it would be rejected. Leave those files' markers exactly as they are, resolve " +
        "the others, and name the workflow paths in your report so a person can finish them. A " +
        "conflict that mixes the two kinds is the same: the workflow files stay for the person, " +
        "and you resolve the rest. " +
        "When what is yours to resolve is resolved and the push is on the branch, the pull " +
        "request goes on the ordinary way: end your run with a line naming `reviewer`, and the " +
        "repository's checks run on the resolved tree, the reviewer is dispatched when they are " +
        "green, and the route carries the pull request from there — review, and the merge it " +
        "leads to. The exception stays the one above: where a conflicted path under " +
        "`.github/workflows/` kept its markers, the push is refused and the pull request stands " +
        "for the person who finishes it, so your report names those paths and stops there.",
    }) === "dispatched"
  );
}

/**
 * Kick off the deployment workflow after a merge.
 *
 * Required, not a nicety: this merge is performed with GITHUB_TOKEN, so it fires
 * no `push` on the base branch and a deployment waiting on that chain never
 * runs.
 *
 * A project either names its own workflow in `deploy.your_workflow`, or declares
 * `deploy.on_merge` and lets `atomaton-deploy.yml` run it. In the second case the
 * decision is made HERE rather than in the workflow: a dispatch that starts a runner
 * only to discover that nothing deploys on merge is a wasted run on every single
 * merge, and this is the one trigger where the question can be answered before
 * starting anything. The tag trigger has no such luxury -- `on:` takes no expression
 * -- so that one filters after the fact.
 *
 * It asks the weaker of the two questions -- `mergeMightDeploy`, not
 * `selectDeployJobs` -- because it knows less than the run does: the config it reads
 * predates the merge it is reacting to, and the repository's default branch is not
 * visible from here. An entry that might apply counts as one that does.
 *
 * A declaration that does not parse is not this function's to report. It fails
 * loudly inside the deploy run, where the log belongs to the deployment; here it
 * would fail a merge that is otherwise complete.
 */
export function dispatchCd(baseRef: string): boolean {
  // Only a merge that actually lands work deploys. A sub-issue's pull request
  // merges into its parent's branch, which is still in progress — deploying
  // there would ship half a feature, once per child.
  if (isIssueBranch(baseRef)) {
    log(`dispatchCd: merged into ${baseRef}, which is work in progress; not deploying`);
    return false;
  }

  // Asked only when Atomaton's own workflow is the one that would run: a project
  // naming its own deployment workflow has told us nothing about when it deploys,
  // so there is no question to answer here and the dispatch goes out.
  if (getWorkflowName("cd") === null) {
    const { jobs, problems } = resolveDeployJobs(getDeploySection());
    if (problems.length === 0 && !mergeMightDeploy(jobs, baseRef)) {
      log(
        `dispatchCd: nothing in deploy.on_merge covers ${baseRef || "this branch"}, and deploy.your_workflow is unset; nothing to dispatch`,
      );
      return false;
    }
  }

  return dispatchDeploy("dispatchCd", "merge", branchRef(baseRef));
}

/**
 * Deploy a tag one of this run's deployments just created, and return the run that
 * was started.
 *
 * The same hole as `dispatchCd`, one event along: a deployment that cuts a release
 * creates its tag with GITHUB_TOKEN, so no `push` arrives for it and `on_tag` never
 * fires. See `scripts/dispatch-new-tags.ts` for how a run knows which tags are new,
 * and why the dispatching is a job of its own.
 *
 * The run is returned rather than a boolean because the caller has to WAIT for it.
 * A dispatch that GitHub accepted is not a deployment that happened: `Deploy` on the
 * merge went green before the release it was supposed to publish existed, and the
 * release application that followed it failed looking for a release not yet created.
 * The caller waits for this run and fails its job if it did not succeed, so green means
 * published.
 *
 * `repo` is required rather than optional: the only caller runs in a job checked out
 * for the scripts, not for the repository being deployed.
 */
export function dispatchTagDeploy(repo: string, tag: string): WorkflowRun | null {
  const ref = `refs/tags/${tag}`;
  // `inputs`: this runs inside the deployment run, on the release the default branch has
  // applied, so the workflow that receives it is the one that declares them.
  const { workflow, args } = deployDispatch("tag", ref, { repo, form: "inputs" });
  if (!dispatchWorkflow(`dispatchTagDeploy: ${tag}`, workflow, args, log)) return null;
  // The run appearing and the run finishing are different waits. A dispatch that
  // has not shown up in ten minutes is a wrong workflow name or a broken API, not
  // a slow build, so that wait is capped well below the publish's.
  const wait = runWaitOptions();
  // By NAME, not by the branch it runs on: the run is started at the default branch
  // and the tag is an input, so `--branch` would find any dispatch of this workflow
  // -- including the merge deployment that may have started a second earlier.
  return waitForDispatchRunNamed(repo, workflow, ref, { ...wait, attempts: Math.min(wait.attempts, 60) });
}

/**
 * Start the deployment for a push that no workflow may start itself.
 *
 * A `push` runs the workflow file of the pushed commit, so a branch could carry a
 * modified `atomaton-deploy.yml` -- with `contents: write`, an OIDC identity and every
 * credential an entry names -- and deploy with it. `atomaton-deploy-entry.yml` is what
 * receives the push instead: it holds a read-only token, runs one merged script, and
 * asks this to start the deployment from the DEFAULT branch, with the pushed ref
 * travelling as data. See `atomaton-deploy.wac.ts` for the whole rule.
 *
 * Only the shipped workflow comes through here. A project that names its own
 * (`deploy.your_workflow`) has a workflow with its own triggers, and the entry
 * dispatches nothing for it -- their file listening for its own push is the correct
 * arrangement, and a dispatch beside it would deploy twice.
 *
 * The run is not waited for: a push's deployment is a whole deployment, not a step of
 * this one, and holding the entry job open for it would hold a runner for an hour to
 * watch somebody else's work.
 */
export function dispatchDeployForPush(repo: string, push: { ref: string; before: string; after: string }): boolean {
  const trigger: DeployTrigger = push.ref.startsWith("refs/tags/") ? "tag" : "merge";
  const { workflow, args } = deployDispatch(trigger, push.ref, { repo, push, form: "inputs" });
  return dispatchWorkflow(`dispatchDeployForPush: ${push.ref}`, workflow, args, log);
}

/** `refs/heads/<branch>` for a branch name; "" stays "" (nothing was named). */
function branchRef(branch: string): string {
  return branch ? `refs/heads/${branch}` : "";
}

/**
 * Start the deployment workflow for one ref, whatever stood in for the `push`.
 *
 * One place, because it is one fact: a project either names its own workflow in
 * `deploy.your_workflow` or lets `atomaton-deploy.yml` run its declarations, and
 * only the shipped one understands the `trigger` input. It was written twice, and
 * the second copy — the tag one, written last — named `atomaton-deploy.yml`
 * outright and sent `trigger=tag` unconditionally. A project that had named its own
 * deployment workflow would have had the wrong workflow started, with an input it
 * does not declare.
 *
 * `trigger` is `DeployTrigger` rather than a string, so the value the workflow
 * branches on and the value sent here are the same three names.
 *
 * `ref` is a REF (`refs/heads/main`, `refs/tags/v1.0.0`), not a name, because that is
 * what the shipped workflow's planning job needs to place it: a branch selects
 * `on_merge`, a tag selects `on_tag`, and the distinction is the prefix. A project's
 * own workflow gets it back as the name `gh workflow run --ref` takes.
 */
function dispatchDeploy(context: string, trigger: DeployTrigger, ref: string, repo?: string): boolean {
  const { workflow, args } = deployDispatch(trigger, ref, { repo, form: "probe" });
  return dispatchWorkflow(context, workflow, args, log);
}

/**
 * How the shipped workflow is to be started.
 *
 * `inputs` when the default branch's copy is known to declare them, which is the case
 * for every caller whose own existence proves the release is applied: the entry workflow
 * that receives a push, and `dispatch-new-tags` inside a deployment run, both come from
 * the release that declares them.
 *
 * `probe` for `dispatchCd`, and only for it, because its two callers run on different
 * trees: `merge.ts` runs from the machinery the default branch deployed, and
 * `release.yml` runs `dispatch-cd.ts` out of the SOURCE tree -- which is one release
 * ahead of `.github/` until the update pull request lands, minutes later in the same
 * release run. That is the window the probe exists for.
 *
 * The same read as `ciDispatchArgs`'s, answered the other way round on purpose: a
 * deployment the probe cannot confirm keeps the old form, and that is safe HERE because
 * the ref it runs at is the one being deployed -- a merge's branch or a tag -- where
 * CI's equivalent would hand the pull request its own workflow to judge itself. So CD
 * folds "absent" and "unreadable" back together, as it did before the read had three
 * answers; only CI separates them, because only CI has a wrong form to fall into.
 */
type DeployForm = "inputs" | "probe";

/** The workflow and argv a deployment dispatch uses, shared by its three callers. */
function deployDispatch(
  trigger: DeployTrigger,
  ref: string,
  options: { repo?: string; push?: { before: string; after: string }; form: DeployForm },
): { readonly workflow: DispatchableWorkflow; readonly args: string[] } {
  const { repo, push } = options;
  const repoArg = repo ? ["--repo", repo] : [];
  // `gh workflow run --ref` and `atomaton-deploy.yml`'s input both want the name; a ref
  // is what the callers have, because that is what the planning job places.
  const named = ref.replace(/^refs\/(?:heads|tags)\//, "");
  const configured = getWorkflowName("cd");
  if (configured !== null) {
    // Their workflow, and the one shape it can be given: `--ref` starts it AT the
    // branch or tag it names, which is how their own file is reached. No inputs --
    // nothing in their file was written to read ours.
    //
    // No `--ref` was not an option here even when the ref could be guessed: this used
    // to fall back to `"main"`, in a file that argues a hundred lines above that
    // guessing a workflow name "would dispatch a workflow that does not exist" -- and
    // on a repository whose default branch is `develop` the guess made the dispatch
    // fail, logged as a WARN, so the merge landed and nothing deployed.
    return { workflow: configured, args: [...repoArg, ...(named ? ["--ref", named] : [])] };
  }
  // No `--ref`, and that is the whole of #813 on this workflow: a dispatch AT a ref runs
  // that ref's copy of the file and of every script it calls, so the tree being deployed
  // would decide what deploying means. Started at the default branch, both are merged
  // ones, and the ref travels as an input instead.
  //
  // Unless the default branch's copy is the one BEFORE that input existed: GitHub
  // refuses a dispatch that names an input the workflow does not declare, and that
  // refusal is a release that cannot deploy. `DeployForm` says which caller may assume
  // it and which has to ask -- and here "absent" and "unreadable" both take the old
  // form, which is the one decision CI does not copy (see `DeployForm`).
  const declaration =
    options.form === "inputs" ? "declares" : defaultBranchInputDeclaration(repo ?? "", DEFAULT_CD_WORKFLOW, "ref");
  const withInputs = declaration === "declares";
  return {
    workflow: DEFAULT_CD_WORKFLOW,
    args: withInputs
      ? [
          ...repoArg,
          "-f",
          `trigger=${trigger}`,
          "-f",
          `ref=${ref}`,
          // Present only when a push carried them: the two ends of the commits that
          // arrived, which is how a tag the push made reachable is found without
          // anything being remembered between runs.
          ...(push ? ["-f", `push_before=${push.before}`, "-f", `push_after=${push.after}`] : []),
        ]
      : // The form every repository had before the inputs existed: the workflow the ref
        // names, told why it was started. It runs that ref's file, which is correct here
        // only because the ref is the default branch's own -- the one case this fallback
        // is for.
        [...repoArg, ...(named ? ["--ref", named] : []), "-f", `trigger=${trigger}`],
  };
}

/**
 * Start an agent on a root issue an agent filed, or on the open issue that already
 * carried the report.
 *
 * `create_root_issue` is the one tool that files an issue with no parent — a defect in
 * the machinery, or a decision somebody has to make — and the issue it creates with the
 * run's own `GITHUB_TOKEN` fires no `issues.opened`. So no entry workflow ever sees it,
 * and before this the issue waited for a person to ask for a run on it. That is the
 * suppressed event this stands in for, and the reason it is here rather than in the
 * creating tool.
 *
 * Two callers, one comment. `create_root_issue` reaches it after filing, and again when
 * a title an open issue already carries sends the report there instead — and on that
 * second path the issue was filed by an earlier run, and the dispatch may be refused
 * because a request is already standing. So the directive asks rather than announces:
 * `is asked to take up this issue`, never "starting on this issue", and `Reported from`,
 * which is true of whichever run produced the report. That is also why this takes a
 * `ReportingRun` rather than a filing context: what it describes is the report.
 *
 * The directive comment is also this dispatch's marker and the run's ask, the way
 * `dispatchPostMergeAgent` does it. Tagged `include`: it is the first thing the started
 * agent reads, and it is where it learns that nobody asked for this run, where the
 * report came from, and that the reproduction comes first.
 *
 * The notify login is mentioned in the comment itself. A run nobody asked for is
 * exactly the kind a person should hear about, and the mention is the only part of this
 * that reaches them without them opening the issue.
 *
 * Returns the outcome rather than a boolean because `create_root_issue` reports it: the
 * issue exists whatever happens here, and "no run started, and which kind of no" is what
 * the filing agent can still act on.
 */
export function dispatchAgentOnFiledIssue(
  repo: string,
  issue: number,
  agent: string,
  options: { notify?: string; report?: ReportingRun } = {},
): DispatchOutcome {
  const notify = (options.notify ?? "").trim();
  const from = reportedFromLine(options.report ?? {});
  return dispatchDirective(repo, issue, agent, {
    context: `a report on root issue #${issue} was filed during a run, so ${agent} was asked to take it up`,
    notify,
    directive:
      `${mentionPrefix(notify)}\`${agent}\` is asked to take up this issue.\n\n` +
      "The machinery put this report here during a run, and no person asked for a run on it.\n" +
      (from === "" ? "" : `${from}\n`) +
      "\n" +
      "Start with the reproduction. If it no longer reproduces, or the defect is already fixed, " +
      "comment the evidence and propose closing — the decision to close is the notifying " +
      "person's. Otherwise take it as a normal run: investigate, fix, open a pull request, and " +
      "let the reviewer judge it.",
  });
}

/**
 * What to tell the caller when the run on a just-filed issue did not start.
 *
 * The outcome alone is not enough for the agent that filed the issue: three of these
 * four mean "nothing will ever happen here unless a person acts", and the fourth means
 * "a run is already asked for". A caller that read them as one failure would either
 * announce a retry that cannot help or offer to file the issue again.
 */
export function filedIssueStartNote(outcome: DispatchOutcome, agent: string): string {
  switch (outcome) {
    case "dispatched":
      return "";
    case "refused-outstanding":
      return "A run on this issue had already been asked for, so nobody was started twice.";
    case "refused-closed":
      return "The issue is closed, so nothing was started on it and nothing will be.";
    case "unconfirmed":
      return `The start could not be confirmed, so nothing may be running: a person can start it by commenting \`/${agent}\` on the issue.`;
    case "superseded":
    case "unidentified":
    case "failed":
      return `GitHub did not accept the start: a person can start it by commenting \`/${agent}\` on the issue.`;
  }
}

/**
 * Start the agent `agents.on_config_finding` names, on the issue opened for an
 * `ATOMA_CONFIG_FINDING` line.
 *
 * It used to post `/<agent>` as a comment and leave the entry workflow to read it. A
 * comment written with the job's own `GITHUB_TOKEN` fires no `issue_comment.created`,
 * so no run arrived: the issue sat open carrying a command that looked like it had
 * asked for one, and `agents.on_config_finding` was required, checked, and read by
 * nothing that started anything. `report-config-findings.ts` calls this instead.
 */
export function dispatchConfigFindingAgent(repo: string, issue: number, agent: string): DispatchOutcome {
  return dispatchDirective(repo, issue, agent, {
    context: `config finding #${issue} was opened, so ${agent} was to repair it`,
    directive:
      `\`${agent}\` starting on this issue.\n\n` +
      "Repair the configuration defect described above, and say in your report which guard or " +
      "tool name the tools file had wrong.",
  });
}

/**
 * The comment a dispatch like this writes, and the dispatch itself.
 *
 * One function because the two halves are one decision. The directive IS the marker
 * the ordering check reads and the ask the run claims: the `include` tag comes first
 * because the context reader takes the first one, so the directive stays in the
 * model's context; the `dispatch` tag after it is what makes the comment a marker at
 * all; and the comment's id is passed back rather than a second marker being posted
 * beside it, which is what left every restart with two comments saying one thing.
 *
 * `notify` is empty for the dispatches nobody is waiting on, and named for the ones a
 * person is: a comment that mentions them is how they learn a run started.
 */
function dispatchDirective(
  repo: string,
  number: number,
  agent: string,
  request: {
    context: string;
    directive: string;
    notify?: string;
    type?: "issue" | "pr";
    continuesChain?: boolean;
  },
): DispatchOutcome {
  const body = withLLMContext("include", `${DISPATCH_TAG.write(agent)}\n\n${request.directive}`);
  const markerCommentId = commentOnWithId(repo, number, body);
  if (markerCommentId === null) {
    log(`${request.context}: could not post the directive on #${number}, so ${agent} was not started`);
    return "failed";
  }
  return dispatchRunner({
    context: request.context,
    agent,
    type: request.type ?? "issue",
    number,
    notify: request.notify ?? "",
    repo,
    markerCommentId,
    ...(request.continuesChain === true ? { continuesChain: true } : {}),
    log,
  });
}
