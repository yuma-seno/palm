import { Workflow, NormalJob } from "@github-actions-workflow-ts/lib";
import type { GeneratedWorkflowTypes as GWT } from "@github-actions-workflow-ts/lib";
import { ActionsCheckoutV4 } from "@github-actions-workflow-ts/actions";
import { JobCondition, TypedOutputsStep, type DefinedJob } from "./actions/base.ts";
import { ATOMA_DEFAULT_VERSION, ATOMA_VERSION_DESC, checkoutAtomaSourceStep } from "./actions/atoma-cli.ts";
import { ATOMATON_WORKFLOW_PERMISSIONS } from "./actions/permissions.ts";
import {
  MACHINERY_ROOT_VAR,
  CONFIG_FILE as CONFIG_FILE_PATH,
  TOOL_PACKAGES_FILE,
  TOOL_USER,
  UNTRUSTED_USER,
} from "../domain/machinery/machinery-layout.ts";
import { defineCallableWorkflow } from "./actions/reusable-workflow.ts";
import { EXPORTED_MACHINERY, scriptCommand, scriptCommandWithArgs } from "./actions/script-call.ts";
import { SetupBunAction } from "./actions/third-party.ts";
import { CacheAction } from "./actions/cache.ts";
import { environmentSetupStep } from "./actions/environment-setup.ts";
import { providerCredentialCheckStep } from "./actions/provider-credential-check.ts";
import { MODEL_CACHE_DIR } from "../domain/machinery/model-cache.ts";
import { ref as manageTurnLabelsRef } from "../entrypoints/machinery/manage-turn-labels.ts";
import { ref as notifyLimitReachedRef } from "../entrypoints/machinery/notify-limit-reached.ts";
import { ref as injectUncommittedNoticeRef } from "../entrypoints/machinery/inject-uncommitted-notice.ts";
import { ref as saveWorkspaceRef } from "../entrypoints/machinery/save-workspace.ts";
import { ref as writeMetricsReportRef } from "../entrypoints/machinery/write-metrics-report.ts";
import { ref as mergeToolPackagesRef } from "../entrypoints/machinery/merge-tool-packages.ts";
import { NODE_TYPES } from "../domain/work/node-type.ts";
import { SESSION_MODES } from "../domain/work/comment-command.ts";
import { resolveIssueBranchStep, resolvePrBranchStep, restoreWorkspaceStep } from "./runner/branch.ts";
import {
  buildContextStep,
  injectCalleesStep,
  injectDispatcherStep,
  readCalleesStep,
  restoreSessionStep,
} from "./runner/context.ts";
import {
  AGENT_INPUT_DESC,
  ASK_INPUT_DESC,
  DISPATCHED_BY_INPUT_DESC,
  NOTIFY_INPUT_DESC,
  NUMBER_INPUT_DESC,
  RELOAD_COUNT_INPUT_DESC,
  SESSION_MODE_INPUT_DESC,
} from "./runner/inputs.ts";
import {
  armChecksWaitStep,
  configFindingsStep,
  dirtyStep,
  dispatchNextAgentStep,
  expireChecksWaitStep,
  loopControlStep,
  loopLimitCommentStep,
  removeLabelStep,
  stripClosedLabelsStep,
  turnEndingStep,
} from "./runner/loop.ts";
import {
  CREDENTIALS_DIR,
  MACHINERY,
  RUN_DIR,
  TOOL_CACHE,
  TOOL_CACHE_INPUT,
  TOOL_HOOKS_DIR,
  WORKSPACE_DIR,
} from "./runner/paths.ts";
import { MACHINERY_DIR, machineryMovedStep, machineryCheckout } from "./actions/machinery-checkout.ts";
import { fetchEventsStep, notifyStep, validateInputsStep } from "./runner/preflight.ts";
import {
  JOB_TIMEOUT_MINUTES,
  claimTurnStep,
  deadlineStep,
  hasTurn,
  installAtomaCli,
  rerankerModelStep,
  toolSecretsStep,
  writeCredentialsStep,
} from "./runner/prepare.ts";
import {
  chainContinuesStep,
  finishStep,
  openUnderStep,
  postResultCommentStep,
  preClaimFailureCommentStep,
  preClaimFailureLabelStep,
  reaskStep,
  recordRunMetadataStep,
  reportCancelledStep,
  saveSessionStep,
  tokenUsageStep,
} from "./runner/report.ts";
import { runAgentStep, startStopWatcherStep } from "./runner/run-agent.ts";

// The shared reusable workflow every entry-point workflow (atomaton-entry,
// atoma-auto-trigger, atomaton-manual-comment, atoma-pr-review) hands off to via
// `atomatonRunnerWorkflow.call(...)` (see actions/reusable-workflow.ts) once
// they've resolved an `agent`/`number`/`type`. Single job ("run"), step
// sequence below mirrors execution order top to bottom:
//
//   1. checkout repo + resolve/create the working branch
//   2. install runtime deps (atoma CLI, Bun, MCP server deps)
//   3. check the resolved provider has a credential, then run configured
//      environment setup and set git identity
//   4. resolve the `notify` login from config
//   5. add atomaton/in-progress label, resolve which repository secrets config.yaml
//      lets the agent see, then RUN THE AGENT
//   6. post the agent's result as a comment
//   7. handle follow-ups: uncommitted-changes notice, limit-reached notice,
//      loop control, THEN remove the label (only if this run reached a
//      genuine stopping point -- see removeLabelStep/REMOVE_LABEL_GUARD --
//      otherwise it stays on while a sub-agent/PR/next-agent handoff is
//      still in flight), dispatch the next agent in the chain (if any)
//
// The steps themselves live in `runner/`, one module per stage above; this file
// holds the order they run in, and the steps nothing downstream reads.

// The version this installs, the description of the input that overrides it, and the
// two steps that install it live in `actions/atoma-cli.ts` -- along with the record of
// what each raise of the pin was coupled to, which is the part worth not losing.
//
// They were here until `atomaton-validate-pr` needed the same binary, to run
// `atoma validate` against the agent definitions and tools file a pull request would
// merge. Two workflows installing it from two copies of a download-and-chmod is two
// places to move the pin, and the pin is coupled to `tools.servers`, to
// `agent-definitions/*.md` and to the repository's secrets.

// Referenced downstream by name only where a later step (or the job's own
// `if`/`outputs`) needs to read a `.outputs`/`.rawOutputs` value; every step
// with no such reference is inlined directly into the `.addSteps([...])`
// array below in its actual execution position instead -- so that array is
// the single, complete, top-to-bottom picture of what this job does, not
// just a name-list requiring you to hunt down each step's own declaration.

const runJob = new NormalJob("run", {
  "runs-on": "ubuntu-latest",
  "timeout-minutes": JOB_TIMEOUT_MINUTES,
  concurrency: {
    group: "atomaton-${{ inputs.type }}-${{ inputs.number }}",
    "cancel-in-progress": false,
  },
  permissions: ATOMATON_WORKFLOW_PERMISSIONS,
  // `ATOMATON_MACHINERY_ROOT` is deliberately NOT a job-level `env:` any more. It used
  // to be, set to the relative `atomaton-machinery`, and the step that moves the
  // machinery out of the work tree then wrote the absolute path to `$GITHUB_ENV`.
  //
  // That worked only if the env file wins over a job-level `env:` -- which it does,
  // but a run where it did not would break every path in every step at once, and
  // the failure would look like a bad release rather than a precedence question. So
  // there is one source: the move step writes it, and the three steps before that
  // one (validate, make the run directory, checkout) do not read it.
}).addSteps([
  // First, before the checkout: nothing should run at all on an input this job
  // is going to splice into shell text.
  validateInputsStep,
  // Second, and before anything slow. This is the clock the agent's budget is
  // measured against, so it has to start before the work it is measuring does.
  deadlineStep,
  // Before the checkout, because it has nothing to do with the checkout: this is a
  // directory in the runner's temp space, and putting it first means no later
  // reordering can leave a writer ahead of it.
  //
  // It has to be here rather than in the step that creates the tool user, which is
  // where the ACL below is added. Three steps write into this directory before that
  // user exists -- "Fetch GitHub events", "Restore agent session" and "Merge GitHub
  // context" -- so creating it there would fail all three.
  new TypedOutputsStep({
    name: "Make a place for this run's own files",
    shell: "bash",
    run: `mkdir -p "${RUN_DIR}"
echo "this run's files: ${RUN_DIR}"
`,
  }),
  new ActionsCheckoutV4({
    name: "Checkout repository",
    with: {
      ref: "${{ inputs.type == 'pr' && format('refs/pull/{0}/head', inputs.number) || '' }}",
    },
  }),
  machineryCheckout(),
  // Straight out again, before any step reads it. `actions/checkout` cannot write
  // outside `GITHUB_WORKSPACE`, so this is the only way for the machinery to end up
  // somewhere `git status` does not see -- and `git status` seeing it was the whole
  // problem. The step also exports the root, which every later step's
  // `EXPORTED_MACHINERY` resolves against; see `actions/machinery-checkout.ts`.
  machineryMovedStep(),
  // Required for every subsequent step / the "Run agent" step itself
  // (tools.yaml spawns the atoma MCP servers via `bun run ...`) --
  // GitHub-hosted runners do not ship Bun preinstalled.
  new SetupBunAction({ name: "Setup Bun" }),
  // The two branch steps sit after Bun and before everything that reads the
  // working tree: they run Atomaton's own scripts, and a later checkout would swap
  // the files under steps that already inspected them.
  //
  // No branch is created here. Most runs never commit -- reporting a CI failure,
  // confirming a merge, closing an issue -- and creating one for those left a
  // branch behind per run. `commit_and_push` names one when a run turns out to
  // need it.
  //
  // Deciding by what a run does rather than by which agent it is: agents are the
  // adopter's to rename, edit and add to, so nothing may key off an agent's name.
  resolveIssueBranchStep,
  new TypedOutputsStep({
    name: "Check out the branch this run starts from",
    if: "inputs.type == 'issue'",
    shell: "bash",
    // `base` is read by `resolve-issue-branch.ts` through the typed reader, so this
    // step names no config path: it checks out the branch the run starts from, and
    // the branch it would start from instead came from the same step that resolved
    // whether there was one to resume.
    env: {
      BRANCH_NAME: resolveIssueBranchStep.outputs.branch,
      BASE_BRANCH: resolveIssueBranchStep.outputs.base,
    },
    // Resuming sets BRANCH; starting from the base deliberately does not. BRANCH
    // is what `create_pr` reads as the head branch, and naming the base there
    // would open a pull request from the base onto itself. With it unset, the
    // branch `commit_and_push` creates is read back from HEAD.
    run: `if [ -z "\${BRANCH_NAME}" ]; then
  BRANCH_NAME="\${BASE_BRANCH}"
  [ -n "\${BRANCH_NAME}" ] || exit 0
else
  echo "BRANCH=\${BRANCH_NAME}" >> $GITHUB_ENV
fi
git fetch origin "refs/heads/\${BRANCH_NAME}:refs/remotes/origin/\${BRANCH_NAME}"
git checkout -B "\${BRANCH_NAME}" "refs/remotes/origin/\${BRANCH_NAME}"
`,
  }),
  // ── The branch a `pr` run pushes to ─────────────────────────────────────────
  //
  // A pull request run checks `refs/pull/N/head` out, and that is not a branch:
  // git leaves the run detached, so there was nothing for `commit_and_push` to
  // push to and it built a refspec out of git's own description of that state --
  //
  //     fatal: invalid refspec '(HEAD detached at pull/802/head)'
  //
  // This is the path `atomaton-validate-pr.yml` dispatches when CI fails, so the
  // one agent whose job is to push a fix onto a red pull request was the one that
  // could not. Twice: #247, and the run that filed #803.
  //
  // What a person does by hand, done here: name the branch the pull request is
  // already from, and re-label the commit the run is on with it. Best-effort in
  // both halves -- no branch resolved, or a fetch that fails, leaves the run
  // detached rather than stopping it before the agent has said anything, and the
  // tool that needs a branch then refuses with a message naming what is missing.
  resolvePrBranchStep,
  new TypedOutputsStep({
    name: "Check out the pull request's head branch",
    if: "inputs.type == 'pr'",
    shell: "bash",
    // No credential here: this step runs git only, over the credential
    // `actions/checkout` already persisted into the local git config. The `gh`
    // read that names the branch is the step above.
    env: { BRANCH_NAME: resolvePrBranchStep.outputs.branch },
    run: `if [ -z "\${BRANCH_NAME}" ]; then
  echo "no pull request head branch to check out; this run stays on the detached checkout"
  exit 0
fi

# The remote-tracking ref as well, so a later \`sync_branch\` compares against
# something current rather than against nothing.
if ! git fetch origin "refs/heads/\${BRANCH_NAME}:refs/remotes/origin/\${BRANCH_NAME}"; then
  echo "::warning::could not fetch \${BRANCH_NAME} from origin; this run stays on the detached checkout"
  exit 0
fi

# \`HEAD\`, and deliberately not \`\$GITHUB_SHA\`, used to be the re-label target
# here -- and that was the defect #301 records: \`actions/checkout\` snapshot
# \`refs/pull/N/head\` at job start, and a push landing between that moment and
# this step left this checkout re-labelling the STALE pull head while the
# freshly fetched remote ref sat one commit ahead. The diff \`fetch-events\`
# builds moments later comes from the API's CURRENT head, so the worktree and
# the diff -- the reviewer's two halves of one evidence base -- disagreed within
# one run. The tip fetched HERE is what the diff will be fetched against, so
# re-labelling THAT is what makes the two agree by construction; the issue
# path's checkout above has always worked this way. \`\$GITHUB_SHA\` stays
# avoided for the reason below.
if ! git checkout -B "\${BRANCH_NAME}" "refs/remotes/origin/\${BRANCH_NAME}"; then
  echo "::warning::could not check out \${BRANCH_NAME}; this run stays on the detached checkout"
  exit 0
fi
echo "BRANCH=\${BRANCH_NAME}" >> $GITHUB_ENV
echo "on the pull request's head branch: \${BRANCH_NAME}"
`,
  }),
  // MCP サーバーパッケージのキャッシュ + グローバルインストール
  // npm のダウンロードキャッシュを保存し、`npm install -g` を高速化
  new CacheAction({
    name: "Cache MCP server package downloads",
    with: {
      path: "~/.npm",
      key:
        "mcp-npm-${{ hashFiles('" +
        MACHINERY_DIR +
        "/" +
        TOOL_PACKAGES_FILE +
        "', '" +
        MACHINERY_DIR +
        "/" +
        CONFIG_FILE_PATH +
        "') }}",
      "restore-keys": "mcp-npm-",
    },
  }),
  new TypedOutputsStep({
    name: "Install MCP server packages",
    shell: "bash",
    run: `# Two lists: what the shipped servers need, and what a project declared
# for a server of its own in \`tools.packages\`. Installed as one set, because a
# runner does not care which half asked.
MCP_PKGS_FILE="${MACHINERY}/${TOOL_PACKAGES_FILE}"
PROJECT_CONFIG="${MACHINERY}/${CONFIG_FILE_PATH}"
if [ ! -f "$MCP_PKGS_FILE" ]; then
  echo "::error::$MCP_PKGS_FILE is missing. The shipped tool servers cannot be installed."
  exit 1
fi

# Merged here rather than in a script, so the jq below reads one shape.
MERGED_PKGS="${RUN_DIR}/packages.json"
${scriptCommandWithArgs(EXPORTED_MACHINERY, mergeToolPackagesRef, {
  shipped: "$MCP_PKGS_FILE",
  config: "$PROJECT_CONFIG",
  out: "$MERGED_PKGS",
})}
MCP_PKGS_FILE="$MERGED_PKGS"

# Executables a tool server is started by name, installed globally.
NPM_PKGS=$(jq -r '.npm[]? // empty' "$MCP_PKGS_FILE" 2>/dev/null || true)
if [ -n "$NPM_PKGS" ]; then
  echo "Installing npm MCP packages: $NPM_PKGS"
  for pkg in $NPM_PKGS; do
    npm install -g "$pkg"
  done
fi

# The Claude Code CLI, which atoma's claude-code provider runs. Not in
# \`packages.json\`: that npm list is the executables a tool server is started BY,
# and atoma runs this one itself. A run's own shell is not a route to it --
# \`shell-guard\` refuses \`claude\`.
#
# Unconditional, and here rather than in a project's \`environment.setup_commands\`:
# every agent run needs it, and a provider's binary is the machinery's to install.
npm install -g @anthropic-ai/claude-code

# Put the global bin directory on PATH so those names resolve. Outside the block
# above because the shipped npm list is empty and this install is not.
NPM_BIN=$(npm prefix -g)/bin
echo "$NPM_BIN" >> "$GITHUB_PATH"
echo "Added npm global bin to PATH: $NPM_BIN"

# Packages a bundled script imports rather than spawns.
#
# The npm list above installs executables globally, which is right for a server
# started by name. This list is for libraries a tool server imports; they are
# excluded from the bundle because they reach native code a JavaScript bundler
# cannot carry, so they have to be resolvable at run time.
#
# Installed NEXT TO THE MACHINERY, not in the work tree. Module resolution walks
# up from the importing file looking for \`node_modules\`, and the servers now live
# in \`$RUNNER_TEMP/atomaton-machinery\` -- so the walk goes to \`$RUNNER_TEMP\` and stops
# at the root, never reaching the workspace. This was measured, not reasoned about:
# moving the machinery out killed the search server with
#
#   Failed to initialize MCP server 'search': MCP server closed connection
#   error: Unexpected while resolving package 'onnxruntime-common'
#
# and atoma treats a server that will not initialise as fatal, so one missing
# library took the whole run down.
#
# Separate from the project's own \`node_modules\` is the better arrangement anyway.
# A project whose \`environment.setup_commands\` install a conflicting version of one
# of these would otherwise break a tool server, and nothing would connect the two.
BUN_PKGS=$(jq -r '.bun[]? // empty' "$MCP_PKGS_FILE" 2>/dev/null || true)
if [ -n "$BUN_PKGS" ]; then
  echo "Installing bun MCP libraries: $BUN_PKGS"
  # A manifest of its own, so \`bun add\` has somewhere to work and does not read a
  # project's. \`--no-save\` still applies; this only gives it a directory to own.
  if [ ! -f "\${RUNNER_TEMP}/package.json" ]; then
    echo '{"name":"atomaton-mcp-libraries","private":true}' > "\${RUNNER_TEMP}/package.json"
  fi
  (cd "\${RUNNER_TEMP}" && bun add --no-save $BUN_PKGS)
  echo "MCP libraries installed at \${RUNNER_TEMP}/node_modules, beside the machinery"
fi

# Python packages, for a tool server that ships as one.
PIP_PKGS=$(jq -r '.pip[]? // empty' "$MCP_PKGS_FILE" 2>/dev/null || true)
if [ -n "$PIP_PKGS" ]; then
  echo "Installing pip MCP packages: $PIP_PKGS"
  for pkg in $PIP_PKGS; do
    pip install "$pkg"
  done
fi
`,
  }),
  // ── The reranker's weights, kept between runs ──────────────────────────────
  //
  // The search server starts loading its reranker the moment it starts, and does
  // not wait for it: a search that arrives during the load awaits the same
  // promise, so it costs whatever is left of it. In the run that measured
  // this there were 47 seconds between the server connecting and the first search,
  // which absorbed most of a 63.9s load.
  //
  // What it did not absorb is bandwidth. The cache lived under `$RUNNER_TEMP`,
  // which a job does not keep, so **544MB was downloaded on every run** whether or
  // not anything searched. This keeps it. What remains is the ONNX session
  // initialisation, which is the part that cannot be cached.
  //
  // Keyed on the model name, because that is the only thing that invalidates it.
  // `hashFiles` would have been the habit and is wrong twice: it resolves relative
  // to `GITHUB_WORKSPACE` and cannot see this path at all, and keying on
  // `config.yaml` would throw the model away every time an unrelated setting
  // changed.
  rerankerModelStep,
  new CacheAction({
    name: "Cache the reranker model",
    with: {
      path: `${TOOL_CACHE_INPUT}/${MODEL_CACHE_DIR}`,
      key: rerankerModelStep.outputs.cache_key,
      // A model that changed still starts from the last one's directory rather
      // than an empty one. transformers.js keys its own files by model name, so
      // the old weights are inert rather than wrong -- and the next save replaces
      // the entry.
      "restore-keys": "atomaton-reranker-",
    },
  }),
  // Hooks are the one part of the tool tree that has to be directly executable.
  // The generated `tools.yaml` names a `before_tool` hook by path and Atoma spawns it as a
  // program, so it runs via its shebang and needs its exec bit. Everything else
  // is launched as `bun run <path>`, where the file mode is irrelevant.
  //
  // Set here on every run rather than trusted from the checkout, because the mode
  // is decided wherever the repository was committed from, not where it runs. Git
  // records new files as non-executable on a filesystem with no POSIX exec bit --
  // Windows, where `core.filemode` defaults to false -- and the loss is invisible
  // until a tool call fails. `before_tool` is fail-closed, so a hook that cannot
  // start denies the tool outright rather than degrading it.
  //
  // `find -exec` and not a glob: the directory is allowed to be empty, and a glob
  // that matches nothing would hand `chmod` a literal `*.ts` and fail the step.
  new TypedOutputsStep({
    name: "Make tool hooks executable",
    shell: "bash",
    run: `if [ -d "${MACHINERY}/${TOOL_HOOKS_DIR}" ]; then
  find "${MACHINERY}/${TOOL_HOOKS_DIR}" -name '*.ts' -exec chmod +x {} +
fi
`,
  }),
  // No separate "install MCP server dependencies" step needed: build-dist.ts
  // bundles every script (via Bun.build) with all its imports -- including
  // npm dependencies like @modelcontextprotocol/sdk -- inlined
  // into a single self-contained file, so the deployed `.github/atomaton/tools/scripts/**`
  // needs no package.json/node_modules/bun install at all.
  //
  // ── The Atoma CLI moved here, to be before the environment setup ────────────
  //
  // Both steps used to sit well below, after environment setup. They are here now
  // because the credential check below needs the binary, and the check has to run
  // BEFORE environment setup: that setup -- `bun install` and whatever else a
  // project declared -- is the cost a run spends before it finds out its provider
  // has no credential.
  //
  // What the move costs: on `atoma_version: source` the CLI is built with `cargo`,
  // and an adopter whose `environment.setup_commands` installs Rust would now be
  // building before that install. GitHub's own images carry a toolchain, which is
  // what `source` has always rested on.
  checkoutAtomaSourceStep,
  installAtomaCli,
  // Before the setup, and before anything a run's provider would be needed by.
  // The one thing this costs when it is wrong is a dispatch, and the one it costs
  // when it is absent is a whole runner: see the module comment.
  providerCredentialCheckStep(EXPORTED_MACHINERY),
  environmentSetupStep(EXPORTED_MACHINERY),
  new TypedOutputsStep({
    name: "Configure git identity",
    shell: "bash",
    run: `git config user.name "atomaton-\${{ inputs.agent }}"
git config user.email "atomaton-\${{ inputs.agent }}@users.noreply.github.com"
`,
  }),
  notifyStep,
  fetchEventsStep,
  restoreSessionStep,
  // Before the step that creates the tool user, and that is fine: the ACL pass
  // there is `-R`, so it reaches what this already unpacked. Putting it after would
  // work too -- what would NOT work is a `-d`-only ACL, which never touches a file
  // that already exists. See the comment beside those setfacl lines.
  restoreWorkspaceStep,
  buildContextStep,
  claimTurnStep,
  readCalleesStep,
  injectCalleesStep,
  injectDispatcherStep,
  new TypedOutputsStep({
    // Added BEFORE the agent actually runs (not after) so it's visible to a
    // human for the entire duration of the run, not just flickered on/off
    // afterwards. Applies to both issues and PRs: GitHub treats every PR as an
    // issue, and the label write goes through the issues endpoints for exactly
    // that reason (`lib/turn-labels.ts`, #1154). Gated on the same condition as
    // "Run agent" so the label isn't
    // added for no-op runs that will be skipped entirely (`hasTurn` is false
    // only when there is nothing new AND the run is neither a reload nor one
    // the machinery dispatched with an ask: #1038 made `hasTurn` open for
    // `inputs.ask != ''`, which covers nearly every machinery dispatch).
    name: "Add atomaton/in-progress label (the turn is with a run)",
    if: `${hasTurn} && ${claimTurnStep.rawOutputs.claimed} == 'true'`,
    shell: "bash",
    env: {
      GH_TOKEN: "${{ github.token }}",
      NUMBER: "${{ inputs.number }}",
    },
    // One call moves both labels, because they are complements: the
    // waiting-for-person label comes off (the person's turn ended) and the
    // in-progress guard goes on (#223).
    run: `${scriptCommandWithArgs(EXPORTED_MACHINERY, manageTurnLabelsRef, { phase: "running", number: "\${NUMBER}" })}
`,
  }),
  // Put every tool server on one OS user that cannot become root.
  //
  // AFTER environment setup, because that is what installs the toolchain this
  // user then has to be able to reach.
  //
  // This replaced a rootless podman container and the seventy lines that built it
  // -- an overlay of $HOME, a generated /etc/passwd, subordinate id ranges, a
  // newuidmap shim. The decision, in one paragraph:
  //
  // Three things cannot all be true -- every tool sees the same environment, a
  // credential in one tool is hidden from the shell, and any third-party server
  // works. The container chose the second by giving up the first, and the cost
  // was silent: a write to $HOME inside it succeeded and then was not there for
  // any other tool, in 18 of 2,118 measured shell calls. An agent cannot reason
  // about a write that reports success and does not persist.
  //
  // So: one user for all of them, so no tool's environment differs from another's.
  // Not in sudoers, because with sudo nothing else matters -- `sudo cat
  // /proc/<pid>/environ` reads anything, whatever else is arranged. That single
  // fact is why the flag atoma sets on itself, the PATH narrowing in the servers,
  // and everything else here only mean something for a user without sudo.
  //
  // Three mechanics, each measured on this runner before being written here:
  //
  //   The user. `-M` no home, nologin: it is never logged into, only `sudo -u`'d
  //   into. `-U` gives it a group of its own -- `-N` falls back to the shared
  //   `users` group, and a shared group is a way to inherit permissions nobody
  //   intended. That is the one flag here not measured as written; every other
  //   property was.
  //
  //   Reaching the work tree. It lives under the runner's HOME, which is 750, so
  //   the user cannot get to it by mode alone. An ACL grants `x` -- traverse
  //   without listing -- on each directory down to the workspace, and `rwX` inside
  //   it including as a DEFAULT so files and directories created later inherit it.
  //   Measured: the user creates a file, the runner then edits it IN PLACE, which
  //   is what the `files` server's `edit` does and what a shared group with umask 002
  //   could not guarantee -- a command can call `umask` and undo that.
  //
  //   A writable cache. $HOME stays read-only to this user, uniformly for every
  //   tool, so a write there fails instead of appearing to work. Package managers
  //   need somewhere real, so the caches are redirected by the environment the
  //   agent step passes.
  new TypedOutputsStep({
    name: "Put the tool servers on users without sudo",
    shell: "bash",
    run: `sudo useradd -M -U -s /usr/sbin/nologin "${TOOL_USER}" 2>/dev/null || true
id "${TOOL_USER}"
sudo useradd -M -U -s /usr/sbin/nologin "${UNTRUSTED_USER}" 2>/dev/null || true
id "${UNTRUSTED_USER}"

# The one privilege the tool user has: run a command as the untrusted user.
#
# Downward only. It names the target user rather than ALL, so there is no rule
# that could run anything as root, and the untrusted user is given no sudoers
# entry at all. Nothing environment-shaped is asked of the grant, so it carries
# no SETENV tag: run_as_untrusted.sh moves the environment of every server it
# drops across by spelling each exported entry on the command line of the env
# that sudo runs, which no env_reset can take away -- measured on this runner
# (#777), where "sudo -E" answers a warning and drops the whole block. The
# carry preflight in the Run agent step is what answers for that path.
SUDOERS_TMP=$(mktemp)
echo "${TOOL_USER} ALL=(${UNTRUSTED_USER}) NOPASSWD: ALL" > "$SUDOERS_TMP"
sudo visudo -cf "$SUDOERS_TMP"
sudo install -m 0440 -o root -g root "$SUDOERS_TMP" /etc/sudoers.d/atomaton-untrusted
rm -f "$SUDOERS_TMP"

# Traverse-only down to the workspace and the run's temp directory, walked rather
# than hardcoded: the path between HOME and either is the runner's business, not
# ours. Both tool users need it: the trusted one to reach the work tree the runner
# owns, and the untrusted one to reach the machinery and the run's own files.
for start in "$GITHUB_WORKSPACE" "\${RUNNER_TEMP}"; do
  DIR="$start"
  while [ "$DIR" != "/" ]; do
    DIR=$(dirname "$DIR")
    # Stop before "/" itself, and before anything world-traversable already: a
    # self-hosted runner's workspace is often nowhere near $HOME, and walking to the
    # root would put an ACL on "/".
    [ "$DIR" = "/" ] && break
    sudo setfacl -m "u:${TOOL_USER}:x" "$DIR"
    sudo setfacl -m "u:${UNTRUSTED_USER}:x" "$DIR"
    [ "$DIR" = "$HOME" ] && break
  done
done

# Full access inside the tree, and as a default so later files inherit it. \`X\`
# rather than \`x\`: execute on directories, not on every file.
#
# Both users: the shell writes the work, and every trusted server reads and
# changes it at the same paths. The separation is of environment blocks, not of
# the filesystem -- see docs/tools/boundaries.md.
sudo setfacl -R -m "u:${TOOL_USER}:rwX" "$GITHUB_WORKSPACE"
sudo setfacl -R -m "u:${UNTRUSTED_USER}:rwX" "$GITHUB_WORKSPACE"
sudo setfacl -R -d -m "u:${TOOL_USER}:rwX" "$GITHUB_WORKSPACE"
sudo setfacl -R -d -m "u:${UNTRUSTED_USER}:rwX" "$GITHUB_WORKSPACE"
sudo setfacl -R -d -m "u:$(id -un):rwX" "$GITHUB_WORKSPACE"

# Somewhere real for the caches, since $HOME is not writable by either tool user.
sudo install -d -o "${TOOL_USER}" -m 0700 "${TOOL_CACHE}"

# gh's configuration tree, created here rather than by whichever process gets there
# first. The agent step points XDG_CONFIG_HOME at "${TOOL_CACHE}/config", and gh
# reads gh/config.yml under it -- so left alone the tree keeps whatever mode the
# creating process's umask gives it, and whether a tool server can read it depends
# on which user happened to create it. Created as the tool user here, the creator is
# the setup and no longer a race between the two users.
#
# One line per directory, not one line with a deeper path: install -d applies its
# mode to the LAST component only, so "${TOOL_CACHE}/config/gh" alone would leave
# config at 0755.
#
# Before the recursive setfacl below, deliberately: a default ACL on the parent plus
# a restrictive mode here leaves mask::---, so every named-user entry is present but
# ineffective. The ACL pass after this is what widens the mask; no setfacl is added
# here of its own.
sudo install -d -o "${TOOL_USER}" -m 0700 "${TOOL_CACHE}/config"
sudo install -d -o "${TOOL_USER}" -m 0700 "${TOOL_CACHE}/config/gh"

# And both ways round, recursively, for the same reason the run directory below
# needs it.
#
# This directory is no longer only the tool user's: actions/cache restored the
# reranker into it as the RUNNER, moments ago, and will read it back as the runner
# after the agent has finished. Without these the two users have half of it each --
# the restored weights unwritable by the server that loads them, which is the
# exactly, and the downloaded weights unreadable by the save that should keep them.
#
# The untrusted user is here as well: the shell's package managers write these
# caches, and the trusted servers read them when they run the same toolchain.
#
# -R as well as -d: a default ACL only reaches files created after it is set, and
# the restore already wrote several hundred of them.
sudo setfacl -R -m "u:${TOOL_USER}:rwX" "${TOOL_CACHE}"
sudo setfacl -R -m "u:${UNTRUSTED_USER}:rwX" "${TOOL_CACHE}"
sudo setfacl -R -d -m "u:${TOOL_USER}:rwX" "${TOOL_CACHE}"
sudo setfacl -R -d -m "u:${UNTRUSTED_USER}:rwX" "${TOOL_CACHE}"
sudo setfacl -R -m "u:$(id -un):rwX" "${TOOL_CACHE}"
sudo setfacl -R -d -m "u:$(id -un):rwX" "${TOOL_CACHE}"

# The run's own directory, handed to the tool user now that it exists. \`atoma run\`
# writes the session as that user while the runner wrote it moments before, and the
# runner reads it back afterwards -- so both need access, to files that do not exist
# yet. Hence the default ACLs: whatever either one creates in here, the other can
# read and write.
# \`-R\` as well as \`-d\`, and the difference matters here more than it does for the
# work tree. A default ACL applies to files created AFTER it is set, and three
# steps have already written into this directory by now -- the session among them,
# which \`atoma run\` is about to open for writing as the tool user. Without the
# recursive pass that file keeps the mode \`mkdir\` gave it and the write fails.
sudo setfacl -R -m "u:${TOOL_USER}:rwX" "${RUN_DIR}"
sudo setfacl -R -d -m "u:${TOOL_USER}:rwX" "${RUN_DIR}"
sudo setfacl -R -d -m "u:$(id -un):rwX" "${RUN_DIR}"

# The untrusted user: read and traverse, and deliberately not write.
#
# The tools file lives here and the runner re-reads it for the second turn. A shell
# that could rewrite it would be choosing how the NEXT turn starts -- a trusted
# server entry pointed at a command of its choosing would run with the credentials
# this whole step exists to keep away from it. No default ACL either: the session
# written after this point is not something the shell needs to read.
sudo setfacl -R -m "u:${UNTRUSTED_USER}:rX" "${RUN_DIR}"

# The agent's scratch workspace, on the same terms. The runner unpacks into it
# before the agent starts and packs it up afterwards, and everything the agent does
# in it happens as the tool users -- so all of them need to read and write what
# the others create, including files that do not exist yet.
#
# \`/tmp\` is already world-writable, so this is not what makes the directory
# usable; it is what stops the identities tripping over each other's file modes
# inside it.
# The machinery, read-only. It left the work tree, which is where it used to pick
# up the tool user's access as a side effect of the recursive ACL below -- so
# without this the tool servers cannot read their own scripts and no server starts.
#
# \`rX\` rather than \`rwX\`: read everywhere, execute only where execute is already
# set for somebody. "Make tool hooks executable" ran earlier, so the hooks get it
# and the ordinary files do not. Nothing here is the agent's to modify.
#
# The untrusted user reads it for the same reason: its server programs, their
# bundles and the wrapper are all here, and it has no access to the work tree
# copy of anything.
sudo setfacl -R -m "u:${TOOL_USER}:rX" "$${MACHINERY_ROOT_VAR}"
sudo setfacl -R -m "u:${UNTRUSTED_USER}:rX" "$${MACHINERY_ROOT_VAR}"

# And the libraries the servers import, which sit beside the machinery for module
# resolution to find. Read-only for the same reason.
if [ -d "\${RUNNER_TEMP}/node_modules" ]; then
  sudo setfacl -R -m "u:${TOOL_USER}:rX" "\${RUNNER_TEMP}/node_modules"
  sudo setfacl -R -m "u:${UNTRUSTED_USER}:rX" "\${RUNNER_TEMP}/node_modules"
fi

mkdir -p "${WORKSPACE_DIR}"
sudo setfacl -R -m "u:${TOOL_USER}:rwX" "${WORKSPACE_DIR}"
sudo setfacl -R -m "u:${UNTRUSTED_USER}:rwX" "${WORKSPACE_DIR}"
sudo setfacl -R -d -m "u:${TOOL_USER}:rwX" "${WORKSPACE_DIR}"
sudo setfacl -R -d -m "u:${UNTRUSTED_USER}:rwX" "${WORKSPACE_DIR}"
sudo setfacl -R -d -m "u:$(id -un):rwX" "${WORKSPACE_DIR}"

# And a directory for the credentials file that the TOOL USER owns, so atoma can
# unlink it. Owned by them, writable by us: the runner writes the file into it and
# hands it over, and the delete that keeps the file and the servers from coexisting
# then succeeds. Without this the delete fails and every credential stays readable.
#
# NOTHING for the untrusted user, and that is the point of the second uid. The
# directory is 0700 and no ACL names the other user, so the shell cannot read the
# file before atoma deletes it and cannot list the directory afterwards. The
# parent's traversal grant stops at \${RUNNER_TEMP}; it does not descend into this.
sudo install -d -o "${TOOL_USER}" -m 0700 "${CREDENTIALS_DIR}"
sudo setfacl -m "u:$(id -un):rwx" "${CREDENTIALS_DIR}"

# Close the world-writable directories on PATH.
#
# The design rests on the untrusted user having no sudo. That is worth nothing
# while it can write a directory the RUNNER's own later steps search: this job goes
# on to run \`git status\`, \`grep\` and \`gh issue comment\` as the runner, which does
# have passwordless sudo. Measured on ubuntu-latest: /opt/pipx_bin,
# /usr/local/.ghcup/bin and /usr/local/bin are all drwxrwxrwx and all precede
# /usr/bin.
#
# The same writability is a path into the trusted class: a \`gh\` planted in one of
# those directories is executed by the server that holds GH_TOKEN. The shipped
# servers narrow their own PATH as well; this closes the directories for everything
# else.
#
# Computed from PATH rather than named, so an image that adds a fourth is covered.
#
# ORDER MATTERS, and this step is placed for it: every install this job performs
# has to have happened already. The MCP packages, the environment setup -- and the
# atoma CLI itself, which is written to /usr/local/bin. That last one is why this
# step sits after "Install Atoma CLI": it did not, and the first real run failed
# with
#   curl: (23) Failure writing output to destination
# because the directory curl was writing into had just been closed.
for dir in \${PATH//:/ }; do
  [ -d "$dir" ] || continue
  case "$(stat -L -c '%A' "$dir" 2>/dev/null)" in
    *w?) sudo chmod go-w "$dir" && echo "closed world-writable PATH entry: $dir";;
  esac
done

# Git as the tool user, over a checkout the runner owns.
#
# \`actions/checkout\` writes this into the runner's own gitconfig, which the tool
# users can read through the traversal granted above -- but that is a default of a
# third-party action, and \`commit_and_push\` and every \`git\` the agent runs
# depend on it. Said explicitly, at system level, so it does not.
sudo git config --system --add safe.directory "$GITHUB_WORKSPACE" 2>/dev/null || true

echo "tool servers run as ${TOOL_USER} (credentials) and ${UNTRUSTED_USER} (shell and third-party), caches in ${TOOL_CACHE}"
`,
  }),
  // Immediately before the agent, because its output is what keys the secret
  // lookups in that step's own `env:`.
  toolSecretsStep,
  writeCredentialsStep,
  startStopWatcherStep,
  runAgentStep,
  // Immediately after it: the second turn it decided on runs here, in the one step
  // that holds a credential, and the ending is read in the step after that, which
  // holds none. Every output the post steps consume is the last one's.
  reaskStep,
  finishStep,
  // After the run and before the two steps that need it: the park is a fact about
  // the thread, read once (#1118), and the result comment and the ending decision
  // both consume this one value.
  openUnderStep,
  // The other fact the two consumers share, read once for the same reason: whether a run
  // this turn started is still on its way (#1105).
  chainContinuesStep,
  tokenUsageStep,
  postResultCommentStep,
  reportCancelledStep,
  recordRunMetadataStep,
  saveSessionStep,
  // Takes the root issue from the restore step rather than resolving the chain
  // again: two resolutions can disagree if a parent tag changed mid-run, and then
  // the run reads from one workspace and writes to another with nothing saying so.
  new TypedOutputsStep({
    name: "Save the agent's workspace",
    if: `${finishStep.rawOutcome} == 'success'`,
    shell: "bash",
    run: `${scriptCommandWithArgs(EXPORTED_MACHINERY, saveWorkspaceRef, {
      "root-issue": restoreWorkspaceStep.outputs.root_issue,
      source: WORKSPACE_DIR,
      agent: "${{ inputs.agent }}",
    })}\n`,
  }),
  // After the session is saved, so this run counts itself. `always()`: a run that
  // failed is one of the more interesting rows in the report, and the failure is
  // already reported elsewhere. The script never fails the job either way -- see its
  // module comment for why a report must not become the thing that breaks the work.
  new TypedOutputsStep({
    name: "Write the metrics report",
    if: "always()",
    shell: "bash",
    env: { GH_TOKEN: "${{ github.token }}", GITHUB_REPOSITORY: "${{ github.repository }}" },
    run: `${scriptCommand(EXPORTED_MACHINERY, writeMetricsReportRef)}\n`,
  }),
  dirtyStep,
  configFindingsStep,
  new TypedOutputsStep({
    name: "Inject uncommitted changes into session",
    if: `${dirtyStep.rawOutputs.has_changes} == 'true'`,
    shell: "bash",
    // The path, explicitly. This used to search the work tree for the first file
    // called `session.json` -- which was merely redundant while the session sat in
    // the repository root, and becomes a hazard once it does not: an adopter whose
    // project has a `session.json` of its own would get this notice appended to
    // THEIR file.
    run: `${scriptCommandWithArgs(EXPORTED_MACHINERY, injectUncommittedNoticeRef, { session: `${RUN_DIR}/session.json` })}\n`,
  }),
  new TypedOutputsStep({
    name: "Notify that the run reached its limit",
    // Every ceiling the run can stop ITSELF on: the clock, an iteration ceiling if a
    // project sets one, the repetition circuit breaker, and the context window. Each
    // is a run that gave up on its own with the session surviving, and a person has to
    // decide what happens next; a stop is reported by the result comment instead.
    //
    // The list is `reachedLimit`'s (`lib/post-result/ending.ts`), read here as the
    // output `read-run-ending.ts` publishes, and it is NOT spelled a second time in
    // this expression. It was: the domain grew `context_limit` as the fourth ceiling
    // and this `if:` kept three, so the one ceiling whose way out is least obvious —
    // a bigger window or a smaller task, neither of which waiting supplies — was the
    // one that reached nobody. `loop` is on the list for the same reason as the rest:
    // the run gave up by itself, and it is the one where retrying is most likely to
    // work, which is why the notice names it rather than saying "ran out of time".
    //
    // And only when the result comment did NOT name the person. For a runtime or
    // iteration limit that comment already mentions the same login and says to
    // resume or retry, and this notice then repeated both — two notifications for
    // one event. The tally it used to be the only carrier of is on that comment's
    // footer now. When the comment was skipped, or stayed silent by design (a
    // closed sub-issue), `notified` is empty or false and this notice still speaks:
    // the fallback is unchanged.
    //
    // The notice is a person-ward handover, so it passes the shared handover judgment
    // (#998) inside the script before it writes — the same shape #1001 wired the four
    // paths with, and the reason this step grew the anchor's arguments: the run's own
    // ask/run identity, and the ending comment the step above wrote when it wrote
    // one. The judgment is not in this `if` — an Actions expression cannot read the
    // thread — and `notified` stays what it was: the double-notification guard, not
    // the judgment's word.
    if: `${finishStep.rawOutputs.limit_reached} == 'true' && ${postResultCommentStep.rawOutputs.notified} != 'true'`,
    shell: "bash",
    env: {
      GH_TOKEN: "${{ github.token }}",
      NUMBER: "${{ inputs.number }}",
      NOTIFY: notifyStep.outputs.notify,
      AGENT: "${{ inputs.agent }}",
    },
    run: `${scriptCommandWithArgs(EXPORTED_MACHINERY, notifyLimitReachedRef, {
      number: "\${NUMBER}",
      agent: "\${AGENT}",
      notify: "\${NOTIFY}",
      "ended-because": finishStep.outputs.ended_because,
      // The turn's identity (#285), the same ids the result comment carried: empty
      // `inputs.ask` — a body-started run — falls to the minted marker's id (#636).
      ask: `\${{ inputs.ask || ${claimTurnStep.rawOutputs.ask} }}`,
      "run-id": "${{ github.run_id }}",
      // The ending comment the step above wrote, when it wrote one: the thread word
      // this notice rides behind. Empty when the writer stood down on the judgment or
      // its write failed, and the claim is the word instead — the script reads both
      // shapes off these three ids.
      "ending-comment-id": postResultCommentStep.outputs.comment_id,
    })}
`,
  }),
  loopControlStep,
  turnEndingStep,
  removeLabelStep,
  stripClosedLabelsStep,
  dispatchNextAgentStep,
  armChecksWaitStep,
  expireChecksWaitStep,
  loopLimitCommentStep,
  // Last, and after every writer that decides a turn, because these two report a run
  // that never owned one: the comment is the settlement a failed or cancelled setup owes
  // the thread, and the label step takes back the `atomaton/in-progress` the run's
  // predecessor left for a successor that never came (#791). Both sit behind one gate —
  // see `diedBeforeClaim` — so nothing a run that DID take the turn owns is touched here.
  preClaimFailureCommentStep,
  preClaimFailureLabelStep,
]);

export const atomatonRunner = new Workflow("atomaton-runner", {
  name: "Atomaton Runner",
  // The run's own name, carrying the node it works on. A `workflow_run` event
  // carries no inputs, so the display title is the only place an OUTSIDE reader —
  // the run watch (atomaton-run-watch), triggered by this workflow's completion —
  // can learn which agent was asked and on which node. Without this every run's
  // title is the workflow's name, and a watch that cannot read the node stays
  // silent on all of them. It also makes the Actions list readable: one line per
  // run, naming the agent and the issue, instead of twenty identical names.
  "run-name": "${{ inputs.agent }} on #${{ inputs.number }}",
  // Cast: the generated `WorkflowDispatchInput.default` type is an upstream
  // json-schema-to-typescript quirk (typed as a generic object, not the
  // string/boolean/number the real schema allows) -- see
  // https://github.com/emmanuelnk/github-actions-workflow-ts. Structurally
  // this object is valid workflow_call/workflow_dispatch YAML.
  on: {
    workflow_call: {
      inputs: {
        agent: { description: AGENT_INPUT_DESC, required: true, type: "string" },
        number: { description: NUMBER_INPUT_DESC, required: true, type: "string" },
        type: { description: "Context type", required: true, type: "string" },
        notify: { description: NOTIFY_INPUT_DESC, required: false, type: "string", default: "" },
        session_mode: { description: SESSION_MODE_INPUT_DESC, required: false, type: "string", default: "continue" },
        atoma_version: { description: ATOMA_VERSION_DESC, required: false, type: "string", default: ATOMA_DEFAULT_VERSION },
        reload_count: { description: RELOAD_COUNT_INPUT_DESC, required: false, type: "string", default: "0" },
        dispatched_by: { description: DISPATCHED_BY_INPUT_DESC, required: false, type: "string", default: "" },
        ask: { description: ASK_INPUT_DESC, required: false, type: "string", default: "" },
      },
    },
    workflow_dispatch: {
      inputs: {
        agent: { description: AGENT_INPUT_DESC, required: true, type: "string" },
        number: { description: NUMBER_INPUT_DESC, required: true, type: "string" },
        type: { description: "Context type", required: true, type: "choice", options: [...NODE_TYPES] },
        notify: { description: NOTIFY_INPUT_DESC, required: false, type: "string", default: "" },
        session_mode: { description: SESSION_MODE_INPUT_DESC, required: false, type: "choice", options: [...SESSION_MODES], default: "continue" },
        atoma_version: { description: ATOMA_VERSION_DESC, required: false, type: "string", default: ATOMA_DEFAULT_VERSION },
        reload_count: { description: RELOAD_COUNT_INPUT_DESC, required: false, type: "string", default: "0" },
        dispatched_by: { description: DISPATCHED_BY_INPUT_DESC, required: false, type: "string", default: "" },
        ask: { description: ASK_INPUT_DESC, required: false, type: "string", default: "" },
      },
    },
  } as unknown as GWT.Workflow["on"],
}).addJob(runJob);

/**
 * The `workflow_call.inputs` contract above, mirrored as a TS type. This is
 * the single source of truth every caller (`atomaton-entry.wac.ts`,
 * `atoma-auto-trigger.wac.ts`, `atomaton-manual-comment.wac.ts`,
 * `atoma-pr-review.wac.ts`) is checked against -- required vs. optional here
 * matches `required`/`default` above, so a caller forgetting `agent` (or
 * typo-ing it) is a compile error, not a silent no-op input.
 */
export interface AtomaRunnerInputs {
  agent: string;
  number: string;
  type: string;
  notify?: string;
  session_mode?: string;
  atoma_version?: string;
  /**
   * Optional here and defaulted above, and it was missing from this mirror entirely
   * — so a `workflow_call` caller that wanted to carry the rebuild count forward
   * could not name it without a type error, in the one place that claims to be the
   * single source of truth for these inputs.
   */
  reload_count?: string;
  /**
   * The agent that started this run, or empty when a person or the machinery did.
   * Carried so the run can report back to whoever is waiting on it; see
   * `RunnerDispatch.dispatchedBy`.
   */
  dispatched_by?: string;
  /**
   * The ask comment id this run claims at start (#285) — `claim-turn.ts` writes
   * `atomaton:took=<ask> run=<run>` from it, and the ending the run eventually
   * writes names the same ask back. Empty is the honest "the ask is the node's
   * body, which is not a comment": that run mints its own ask from a dispatch
   * marker at claim time (#636), so the thread still names the turn it took, and
   * the run watch reads the claim-claiming pair by id like any other run.
   */
  ask?: string;
}

/** Type-safe `workflow_call` invocation of this workflow from other `*.wac.ts` files. */
export const atomatonRunnerWorkflow = defineCallableWorkflow<AtomaRunnerInputs>(atomatonRunner);

/**
 * Every caller of this workflow (`atomaton-entry`, `atoma-auto-trigger`,
 * `atomaton-manual-comment`, `atoma-pr-review`) follows the exact same shape:
 * a "route" job resolves `agent`/`number`/`type`/`notify` as its own job
 * outputs, then hands off to `atomaton-runner` gated on `agent` being non-empty.
 * That `needs:`/`if:`/`with:` wiring was near-identically hand-copied 4
 * times -- this collapses it to one call. The route job itself still needs
 * a name at the call site (GitHub Actions' own job graph requires a stable
 * reference to appear in both the `jobs:` map and any `needs:`/output read
 * -- no TS wrapper can make that indirection disappear, it isn't a styling
 * choice), but everything *after* that reference is now one line instead of
 * eight.
 */
export function dispatchToAtomaRunner<TOutputs extends Record<"agent" | "number" | "type" | "notify", string>>(
  routeJob: DefinedJob<TOutputs>,
  secrets?: "inherit" | Record<string, string>,
  sessionMode = "continue",
  /**
   * An extra condition on top of "an agent was named".
   *
   * One caller needs it: a command on a pull request goes through validation rather
   * than straight to the runner, because the run is a judgement about a commit and
   * CI has to finish first. That caller still resolves an agent name -- the waiting
   * comment names it -- so "an agent was named" is not enough to decide whether to
   * start one here.
   *
   * A `JobCondition`, not a string, and that is the whole of why this parameter is
   * typed at all. It was a string, and the one caller passed
   * `targetStep.rawOutputs.type` -- a STEP reference in a JOB-level `if:`. GitHub
   * refuses the whole workflow file with "Unrecognized named-value: 'steps'", and
   * the run fails in zero seconds with no jobs and no log. A `JobCondition` can
   * only be built from a `JobOutputRef`, which only a `DefinedJob` makes, so the
   * same mistake is now a compile error rather than a dead workflow.
   */
  extraIf?: JobCondition,
  /**
   * The ask comment id the started run should claim (#285), as a raw expression.
   *
   * It rides as a `with:` value rather than a route-job output because it usually
   * comes from the EVENT — a person's command is `github.event.comment.id`, which
   * the route job never resolves. A caller that does not pass it starts a run that
   * writes no claim, which is the shape of the body-started paths and of every
   * caller that has not been given an ask to name.
   */
  ask?: string,
): ReturnType<typeof atomatonRunnerWorkflow.call> {
  const condition = JobCondition.isNot(routeJob.rawOutputs.agent, "");
  return atomatonRunnerWorkflow.call("run", {
    needs: [routeJob],
    if: extraIf ? condition.and(extraIf) : condition,
    with: {
      agent: routeJob.outputs.agent,
      number: routeJob.outputs.number,
      type: routeJob.outputs.type,
      notify: routeJob.outputs.notify,
      session_mode: sessionMode,
      ask: ask ?? "",
    },
    secrets,
  });
}

