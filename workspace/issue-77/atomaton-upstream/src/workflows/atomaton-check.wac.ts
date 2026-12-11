import { Workflow, type GeneratedWorkflowTypes as GWT } from "@github-actions-workflow-ts/lib";
import { ActionsCheckoutV4 } from "@github-actions-workflow-ts/actions";
import { DefinedJob, JobCondition, TypedOutputsStep } from "./actions/base.ts";
import { COMMANDS_VAR, matrixJob, matrixSecretEnv, RUN_DECLARED_COMMANDS } from "./actions/declared-job.ts";
import { EXPORTED_MACHINERY, WORKTREE_MACHINERY } from "./actions/script-call.ts";
import { dataCheckout, defaultBranchCheckout, machinerySteps } from "./actions/machinery-checkout.ts";
import { scriptArrivalRun } from "./actions/script-arrival.ts";
import { ATOMA_DEFAULT_VERSION, installAtomaCliStep } from "./actions/atoma-cli.ts";
import { renameSecretSlots } from "./actions/secret-slots.ts";
import { PR_TREE_VAR } from "../domain/delivery/declared-secrets.ts";
import { CHECK_JOB_NAME } from "../domain/delivery/required-check.ts";
import { SetupBunAction } from "./actions/third-party.ts";
import { environmentSetupStep } from "./actions/environment-setup.ts";
import { ref as checkLiveToolsRef } from "../entrypoints/machinery/check-live-tools.ts";
import { ref as planChecksRef } from "../entrypoints/machinery/plan-checks.ts";

// Runs whatever config.yaml's `checks` says verifies this project.
//
// It exists so that a project's verification is something an agent can write.
// GITHUB_TOKEN is refused on `.github/workflows/**` by identity -- on every path
// and every branch, measured -- so an agent asked to set up CI for a new
// repository cannot author a workflow. It can author configuration, and this
// workflow is the fixed shell that runs it. Nothing here changes per project;
// everything that does lives in config.yaml.
//
// A repository that already has CI does not need this: name that workflow in
// `checks.your_workflow` instead, and the jobs say so and pass rather than failing
// over an empty list. The two are alternatives -- declaring both is a configuration
// error, not a precedence rule.
//
// ## One list, read from the default branch, run in two kinds of job
//
// The commands always come from the default branch, and nothing here DECIDES anything
// from the pull request's tree: a pull request cannot add a check, rename one, or
// widen the secrets one receives. What that tree IS depends on what the entry named,
// and the two paragraphs below are the whole of the difference.
//
// An entry that named none becomes a job in `checks`: the pull request is its working
// tree, so a command reads the change in place, and its step has nowhere to put a
// credential at all -- not an empty slot list, which is a fact about today's
// configuration rather than a property of the workflow. See `runWithoutCredentials`.
//
// An entry that named `secrets` becomes a job in `credentialled-checks`, and there the
// working tree is the DEFAULT BRANCH and the pull request is a path to read at
// `$ATOMATON_PR_TREE`. The asymmetry is the whole of the rule: a credential beside a
// command means that command must be one a person released, so `./scripts/x.sh`
// resolves to the released file rather than to whatever the pull request put at that
// path. An entry that wants to execute the change is an entry that names no secret.
//
// ## One trigger, dispatched from this branch, checking that branch's pull request
//
// `workflow_dispatch` is the only trigger, and where it is dispatched from is the
// rule this workflow rests on: the default branch, with the pull request's head
// commit handed in as `pr_head`. A `workflow_dispatch` run takes its
// workflow file from the ref it was dispatched at, so dispatching at the pull
// request's branch would put that branch's copy of this file -- and of every script
// it calls -- in charge of judging itself. That is what a self-applied release broke
// on once already: the rename landed on both sides at different times, and the
// pull request's text called the default branch's tool by a name it no longer had.
// Here the machinery and this file are always the same tree, and the pull request is
// only ever a `ref:` to check out.
//
// So the pull request's tree is DATA. Three of the jobs below check it out at
// `inputs.pr_head` to run a project's commands in it, and none of them reads a
// decision out of it; the planning job never checks it out at all. It asks that commit
// one question -- what happened to a script the machinery does not have -- by reading
// one blob out of the object database (`scriptArrivalRun`), which is a fetch and a
// `cat-file`, not a checkout and not a command.
//
// ## How a person's pull request arrives
//
// An agent's pull request is opened with GITHUB_TOKEN, and GitHub holds the
// `pull_request` run such an event would start at `action_required` -- so nothing
// dispatches this workflow for one, and `create_pr` and `commit_and_push` dispatch
// validation themselves. A person's pull request has no such dispatch behind it, so
// `atomaton-pr-entry` listens on `pull_request_target` and hands it to
// `dispatch-pr-validation.ts`; validation is what starts this workflow, from the
// default branch, for both kinds of pull request. Nothing here needs to tell them
// apart.

/** One matrix entry per `checks` entry that names no secret. */
const CHECKS_JOB_NAME = "checks";
/** One matrix entry per `checks` entry that named its own secrets. */
const CREDENTIALLED_CHECKS_JOB_NAME = "credentialled-checks";
/** Atomaton's own check, which is nobody's configuration to remove. */
const TOOLS_JOB_NAME = "atomaton-tools";
/** The step inside it that runs the guard, which is what a degrade is recorded on. */
const TOOLS_CHECK_STEP_ID = "check-tools";

/** Publishes both matrices. One job, because there is one list to read. */
const PLAN_JOB = "plan-checks";
const PLAN_STEP_ID = "plan";
const SPLIT_STEP_ID = "split";

/**
 * The pull request's head commit, as the dispatch names it.
 *
 * A commit SHA rather than a branch name, and that is the containment: the tree
 * checked out is a fixed thing, it is fetched by `actions/checkout` and nothing else,
 * and no job here can be pointed at a branch that has since moved.
 *
 * Empty is not a hole: `actions/checkout` treats an empty `ref:` as the ref the run was
 * dispatched at -- the branch this workflow was started from before the input existed --
 * and the one dispatch that arrives without the input is a person's manual one. See the
 * input's own comment.
 */
const PR_HEAD_REF = "${{ inputs.pr_head }}";

/**
 * Where that head is read from inside a `run:`.
 *
 * The same value the checkouts take as their `ref:`, handed to a step as a variable so
 * the shell can ask whether that commit carries a script the machinery is missing. Empty
 * is an inputless dispatch (a person's manual run), which is a failure rather than a
 * skip -- see `scriptArrivalRun`.
 */
const PR_HEAD_VAR = "PR_HEAD";

/** Where the pull request is put for a credentialed check's commands to read. */
const PR_TREE_DIR = ".atomaton-pull-request";

/**
 * Read `checks` from the default branch and publish it as a step output.
 *
 * The planner is the machinery's, from the same checkout the config comes from --
 * both the default branch's, because that is the ref this workflow is dispatched at.
 * The pull request's own copy of the planner is never reached: this job does not
 * check the pull request out at all.
 *
 * The one run where the planner is not on the default branch is the pull request that
 * CARRIES it: here, and in every adopter applying a release, the change is judged by a
 * default branch older than the file. `scriptArrivalRun` measures that claim against the
 * pull request's own commit rather than taking it on trust -- a change that has the
 * script at its deployed path may skip with an empty list, and any other change fails --
 * and the skip is published as `degraded` for the verdict to count. An empty answer and
 * an unaskable question used to look identical afterwards; only one of them is a project
 * with no such check.
 */
const planStep = new TypedOutputsStep<"jobs" | "degraded">(
  {
    name: "Read `checks`",
    id: PLAN_STEP_ID,
    shell: "bash",
    env: { [PR_HEAD_VAR]: PR_HEAD_REF },
    run: scriptArrivalRun(WORKTREE_MACHINERY, planChecksRef, {
      prHeadVar: PR_HEAD_VAR,
      blocked: "no check could be planned",
      reason: "this change carries it",
      output: "degraded",
      degraded: [`echo "jobs=[]" >> "\$GITHUB_OUTPUT"`],
    }),
  },
  ["jobs", "degraded"],
);

/**
 * The one list, split by whether an entry has anywhere to put a credential.
 *
 * The split lives here rather than in the planner so that what a planner publishes
 * stays one list: the same shape `deploy` publishes, read by the same `matrixJob`.
 */
const splitStep = new TypedOutputsStep<"uncredentialled" | "credentialled">(
  {
    name: "Split the list by whether an entry names a secret",
    id: SPLIT_STEP_ID,
    shell: "bash",
    env: { JOBS: planStep.outputs.jobs },
    run: [
      `uncredentialled=$(jq -c '[.[] | select((.secrets // []) | length == 0)]' <<<"$JOBS")`,
      `credentialled=$(jq -c '[.[] | select((.secrets // []) | length > 0)]' <<<"$JOBS")`,
      `echo "uncredentialled=$uncredentialled" >> "\$GITHUB_OUTPUT"`,
      `echo "credentialled=$credentialled" >> "\$GITHUB_OUTPUT"`,
      'echo "$(jq length <<<"$uncredentialled") check(s) named no secret; $(jq length <<<"$credentialled") named their own"',
      "",
    ].join("\n"),
  },
  ["uncredentialled", "credentialled"],
);

/** Publishes each matrix. A separate job, because `strategy` is read before any step runs. */
const planChecksJob = new DefinedJob<{ uncredentialled: string; credentialled: string; degraded: string }>(
  PLAN_JOB,
  {
    "runs-on": "ubuntu-latest",
    "timeout-minutes": 5,
    permissions: { contents: "read" },
    outputs: {
      uncredentialled: `\${{ steps.${SPLIT_STEP_ID}.outputs.uncredentialled }}`,
      credentialled: `\${{ steps.${SPLIT_STEP_ID}.outputs.credentialled }}`,
      // Carried out of the job so the verdict can count it. A job output is the only
      // surface another job reads, and a degrade recorded nowhere else is a warning.
      degraded: `\${{ steps.${PLAN_STEP_ID}.outputs.degraded }}`,
    },
  },
  [
    defaultBranchCheckout("Checkout the default branch, which decides what runs"),
    new SetupBunAction({ name: "Setup Bun" }),
    planStep,
    splitStep,
  ],
);

/**
 * Checks routinely need a token: `gh` for anything, a package manager reaching a
 * registry that authenticates with it, a submodule. Without one a project's commands
 * are the only ones in the system that cannot talk to GitHub, and the failure reads as
 * a broken command rather than a missing token.
 *
 * It grants no more than the job already holds. `contents: read` is what the checkout
 * used, so on a public repository this is what any visitor has, and on a private one it
 * is what the code being tested was fetched with.
 */
const CHECK_ENV = {
  [COMMANDS_VAR]: "${{ toJSON(matrix.commands) }}",
  GH_TOKEN: "${{ github.token }}",
};

/**
 * An entry that named no secret, and a step with nowhere to put one.
 *
 * Two steps rather than one shared by both kinds of entry, and the duplication is the
 * point. A single step carrying the secret slots would have held them empty here,
 * because this entry named none — which makes the guarantee "the list happens to be
 * empty" instead of "there is nowhere to write one". The first is a fact about today's
 * configuration; the second is a property of the workflow, and it is the one
 * `reserved-names.test.ts` holds this to.
 */
function runWithoutCredentials() {
  return new TypedOutputsStep({
    name: "Run this check's commands",
    shell: "bash",
    env: CHECK_ENV,
    run: RUN_DECLARED_COMMANDS,
  });
}

/**
 * An entry that named secrets, handed those and no others.
 *
 * Its commands run in the default branch's tree, which is why a relative path in one of
 * them cannot be a file the pull request wrote. The pull request is here instead — as a
 * path, `$ATOMATON_PR_TREE`, under the same rule `validate-deliverable.ts` states about
 * `--root`: data, never code.
 */
function runCredentialledChecks() {
  return new TypedOutputsStep({
    name: "Run this check's commands",
    shell: "bash",
    env: {
      ...matrixSecretEnv(),
      [PR_TREE_VAR]: `\${{ github.workspace }}/${PR_TREE_DIR}`,
      ...CHECK_ENV,
    },
    run: renameSecretSlots() + "\n" + RUN_DECLARED_COMMANDS,
  });
}

/** One check's problem should not hide another's, so neither job stops at the first. */
const CHECK_MATRIX = { timeoutMinutes: 30, failFast: false, permissions: { contents: "read" } } as const;

/**
 * The checks that name no secret: the pull request's tree is the working tree, so a
 * project's own commands run against the change being judged.
 */
const checksJob = matrixJob(
  CHECKS_JOB_NAME,
  planChecksJob,
  { ...CHECK_MATRIX, output: "uncredentialled" },
  [
    new ActionsCheckoutV4({ name: "Checkout the pull request", with: { ref: PR_HEAD_REF } }),
    // Two trees, because the two play two parts: the pull request's is where the
    // project's commands run, and the default branch's -- the machinery -- is what
    // `environment.setup_commands` are read from and where the tool servers' own files
    // live. Which of the two every script below comes from is an argument at its call
    // site, so this job cannot read a script out of the tree it is judging.
    ...machinerySteps(),
    new SetupBunAction({ name: "Setup Bun" }),
    environmentSetupStep(EXPORTED_MACHINERY),
    runWithoutCredentials(),
  ],
);

/**
 * The checks that named secrets: the default branch's tree, plus the credentials their
 * own entry declared.
 *
 * The tree is the difference, and it is the one that matters. Commands here resolve
 * against what a person released, so a pull request editing `scripts/check-cloud.sh`
 * cannot have that edit run with a credential in the environment; the pull request is
 * checked out beside them as data and named by `$ATOMATON_PR_TREE`.
 */
const credentialledChecksJob = matrixJob(
  CREDENTIALLED_CHECKS_JOB_NAME,
  planChecksJob,
  { ...CHECK_MATRIX, output: "credentialled" },
  [
    defaultBranchCheckout("Checkout the default branch, whose commands these are"),
    dataCheckout("Checkout the pull request, as data", { ref: PR_HEAD_REF, path: PR_TREE_DIR }),
    new SetupBunAction({ name: "Setup Bun" }),
    environmentSetupStep(WORKTREE_MACHINERY),
    runCredentialledChecks(),
  ],
);

/**
 * Atomaton's own check: start the tool servers this repository's agents would use and
 * ask what they offer, so a guard that has stopped guarding fails here rather than
 * going unnoticed.
 *
 * Its own job rather than a step in the checks' matrix, and the reason is the matrix:
 * it would otherwise run once per declared check, installing the CLI each time, to ask
 * a question that has one answer. It is also not the project's check --
 * `validate-deliverable.ts` is separate for the same reason. A project that could
 * delete it would be a project that can stop being told.
 *
 * The servers it starts are the ones `.github/atomaton/tools/` holds on the DEFAULT
 * BRANCH: the pull request's tools file, config and definitions are the change being
 * judged, and starting them would be the change deciding what this check is allowed to
 * see. The pull request's tree is checked out beside it because the end-to-end suite
 * below runs there.
 *
 * `degraded` is published so the verdict counts a run in which the guard could not run
 * at all: the job is not a matrix, so a step output and a job output are the only way
 * that state reaches the job that decides the required context.
 */
const toolsJob = new DefinedJob<{ degraded: string }>(
  TOOLS_JOB_NAME,
  {
    "runs-on": "ubuntu-latest",
    "timeout-minutes": 30,
    permissions: { contents: "read" },
    outputs: { degraded: `\${{ steps.${TOOLS_CHECK_STEP_ID}.outputs.degraded }}` },
  },
  [
    new ActionsCheckoutV4({ name: "Checkout the pull request, as the tree under test", with: { ref: PR_HEAD_REF } }),
    ...machinerySteps(),
    new SetupBunAction({ name: "Setup Bun" }),
    environmentSetupStep(EXPORTED_MACHINERY),
    installAtomaCliStep(ATOMA_DEFAULT_VERSION),
    new TypedOutputsStep<"degraded">(
      {
        name: "Check the tool servers against their guards",
        id: TOOLS_CHECK_STEP_ID,
        shell: "bash",
        env: { [PR_HEAD_VAR]: PR_HEAD_REF },
        // The same one-release disagreement the plan step resolves, measured the same
        // way. Here the machinery is the moved checkout: `machinerySteps()` above put
        // its path in `ATOMATON_MACHINERY_ROOT`, and `scriptArrivalRun` measures against
        // that tree, which may predate this script entirely, with the pull request
        // being where the script arrives.
        run: scriptArrivalRun(EXPORTED_MACHINERY, checkLiveToolsRef, {
          prHeadVar: PR_HEAD_VAR,
          blocked: "the tool-server guard could not run",
          reason: "this change carries it",
          output: "degraded",
        }),
      },
      ["degraded"],
    ),
    // The end-to-end suite, in the one job that has the CLI installed.
    //
    // `bun run test` does not include `tests/e2e`, and until this step NOTHING ran it:
    // the suite skips itself without `ATOMA_BIN`, `atoma-cli.ts` installs to
    // `/usr/local/bin`, and the helper looks beside the checkout. So the one part of
    // the suite that starts a real sub-run and reads a real tool result had never run
    // anywhere -- which is why #25 (a delegate that could not read a file) could only
    // be argued about from the outside.
    //
    // Here rather than in the checks' own matrix, and for the reason this job exists at
    // all: it is the one job that installs the CLI, and the matrix would install it once
    // per declared check to run the same suite against the same tree. This job holds no
    // repository secret, so nothing here is a credential a pull request could reach.
    //
    // Guarded, because this workflow SHIPS. The suite and its `test:e2e` script are
    // this template's own, and an adopter's tree usually has neither -- Rust, Go,
    // Python, anything not bun -- where `bun run test:e2e` fails with `Script not
    // found` and turns the required context red over a suite that is not theirs. So
    // the step reports what was verified instead of assuming: the suite where the
    // script exists, and a stated skip where it does not.
    //
    // `grep` rather than `bun run --dry-run`, so a repository with no bun at all is
    // answered by the same shell test rather than failing on a missing binary.
    new TypedOutputsStep({
      name: "Run the end-to-end suite against the real CLI",
      shell: "bash",
      // `ATOMA_BIN` is what the helper looks for, and `/usr/local/bin/atoma` is where
      // the install step puts it. Both platforms: the helper's default is the
      // sibling checkout, which only exists on a developer's machine.
      env: { ATOMA_BIN: "/usr/local/bin/atoma" },
      run: [
        `if [ -f package.json ] && grep -q '"test:e2e"' package.json; then`,
        "  bun run test:e2e",
        "else",
        `  echo "this repository does not carry the template's e2e suite (no test:e2e script in package.json); Atomaton's own suite is verified upstream, not here"`,
        "fi",
        "",
      ].join("\n"),
    }),
    // Nothing here runs `.github/atomaton/scripts/check-live-tools.sh`, and that is a
    // decision rather than an omission. The script builds `dist/` from the checkout,
    // so on a pull request it was the one step that checked the tree a release would
    // ship -- but it lives in a directory no release delivers, so a shipped workflow
    // naming it fails on every adopter with `No such file or directory`. Dropping it
    // costs this repository the pull-request-time answer and nothing else: the
    // release-time run in `publish-release.sh` covers the tree after the merge, and
    // that cost is stated in `CONTRIBUTING.md`. An adopter loses nothing, because on
    // their tree the step above reads the deliverable itself.
  ],
);

/**
 * The one job a ruleset names, and all it does is agree with the jobs before it.
 *
 * A required context has to be a fixed string, and the jobs doing the work are not:
 * a matrix entry is reported as `credentialled-checks (cloud-names)`. A required
 * context that stops existing is not a check that fails — it is every pull request
 * waiting on a name nothing reports, and an administrator is needed to undo it. So
 * the name is a constant this job is keyed by, and the shipped ruleset is written
 * from the same one (`domain/delivery/required-check.ts`).
 *
 * `if: always()`, because a job skipped by a failed dependency reports nothing, which
 * a required check cannot distinguish from success that has not arrived yet. The
 * verdict is read from the results instead, and `skipped` is a pass: it is what an
 * empty matrix produces, and an empty matrix is a project that declared no such
 * check rather than a check that did not run.
 *
 * What it adds to that is the count. A job that skipped because a script was not on the
 * machinery root publishes `degraded`, and the numbers below are how many jobs did —
 * zero on an ordinary run, which is what makes "none of this ran" a state that can be
 * read rather than a warning to be remembered.
 */
export const checkResultJob = new DefinedJob(
  CHECK_JOB_NAME,
  {
    // The planning job too. A list that could not be read is not a project with no
    // checks: the two matrices are skipped either way, and a verdict that read only
    // them would call a malformed `checks` a pass.
    needs: [planChecksJob, checksJob, credentialledChecksJob, toolsJob],
    if: JobCondition.always(),
    "runs-on": "ubuntu-latest",
    "timeout-minutes": 5,
    permissions: { contents: "read" },
  },
  [
    new TypedOutputsStep({
      name: "Report the verdict of every check job",
      shell: "bash",
      env: {
        PLAN_RESULT: `\${{ needs.${PLAN_JOB}.result }}`,
        CHECKS_RESULT: `\${{ needs.${CHECKS_JOB_NAME}.result }}`,
        CREDENTIALLED_CHECKS_RESULT: `\${{ needs.${CREDENTIALLED_CHECKS_JOB_NAME}.result }}`,
        TOOLS_RESULT: `\${{ needs.${TOOLS_JOB_NAME}.result }}`,
        // Empty unless that job skipped for a measured reason, so the two numbers below
        // are zero on every ordinary run and one on exactly the runs that degraded.
        PLAN_DEGRADED: planChecksJob.outputs.degraded,
        TOOLS_DEGRADED: toolsJob.outputs.degraded,
      },
      run: [
        'echo "reading the list of checks:      $PLAN_RESULT"',
        'echo "the checks that named no secret:  $CHECKS_RESULT"',
        'echo "the checks that named secrets:   $CREDENTIALLED_CHECKS_RESULT"',
        'echo "Atomaton\'s own tool check:        $TOOLS_RESULT"',
        "plans_degraded=0",
        'if [ -n "$PLAN_DEGRADED" ]; then plans_degraded=1; fi',
        "tools_degraded=0",
        'if [ -n "$TOOLS_DEGRADED" ]; then tools_degraded=1; fi',
        'echo "degraded plans:       $plans_degraded${PLAN_DEGRADED:+ ($PLAN_DEGRADED)}"',
        'echo "degraded tool checks: $tools_degraded${TOOLS_DEGRADED:+ ($TOOLS_DEGRADED)}"',
        'for result in "$PLAN_RESULT" "$CHECKS_RESULT" "$CREDENTIALLED_CHECKS_RESULT" "$TOOLS_RESULT"; do',
        '  case "$result" in',
        "    success|skipped) ;;",
        '    *) echo "::error::a check job reported \'$result\'"; exit 1 ;;',
        "  esac",
        "done",
        "",
      ].join("\n"),
    }),
  ],
);

export const atomatonCheck = new Workflow("atomaton-check", {
  name: "Atomaton Check",
  // The pull request this run judges, in the run's own title.
  //
  // A dispatch at the default branch leaves the run's `head_sha` naming the default
  // branch's head, so the commit under test is not readable from the run record any
  // more -- and the validation that started it has to recognise the run it started.
  // `gh workflow run` returns nothing identifying, so the title is where the one
  // value that says which pull request this is goes. `run-name` is evaluated before
  // any job runs and may read `inputs` (GitHub Actions docs, "Defining run-name").
  "run-name": "Atomaton Check on ${{ inputs.pr_head }}",
  on: {
    workflow_dispatch: {
      inputs: {
        pr_head: {
          // NOT `required`. Every machine dispatch names this input: `ciDispatchArgs`
          // starts the shipped workflow only in its head form, `-f pr_head=<sha>`, and
          // refuses outright when the default branch's copy predates the input -- the
          // route that dispatched a carrying pull request at its own branch with no
          // inputs is closed. The one dispatch that can arrive without the input is a
          // person's, from the Actions tab. Empty therefore means "the ref this was
          // dispatched at", which is what `actions/checkout` does with an empty `ref:` --
          // the behaviour this workflow had before the input existed.
          description:
            "The pull request's head commit SHA. The tree this run checks, checked out " +
            "as data -- never the branch the workflow itself is read from. Empty checks " +
            "out the ref the run was dispatched at.",
          type: "string",
        },
      },
    },
  } as unknown as GWT.Workflow["on"],
  // Reading the repository and running commands in it. Nothing here writes to
  // GitHub: the check run a ruleset reads is written by atomaton-validate-pr, which
  // holds `checks: write` for that one purpose.
  permissions: { contents: "read" },
}).addJobs([planChecksJob, checksJob, credentialledChecksJob, toolsJob, checkResultJob]);
