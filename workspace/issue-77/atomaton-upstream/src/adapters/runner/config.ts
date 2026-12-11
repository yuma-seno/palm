/**
 * config.ts — shared helper for reading .github/atomaton/config.yaml. The one
 * canonical copy used by every script and MCP server in this repo.
 *
 * Resolved through `adapters/runner/machinery.ts`, which is the one place that knows which tree
 * the machinery is in -- and `MACHINERY_ROOT_VAR`'s comment is the one place that
 * says which job sets it, and why the three jobs differ.
 */
import { readFileSync } from "node:fs";
import { DEFAULT_GOVERNED_PATHS } from "../../domain/delivery/merge-readiness.ts";
import { resolveChecks } from "../../domain/delivery/check-jobs.ts";
import { type DeclaredJobsResolution, resolveDeclaredJobs } from "../../domain/delivery/declared-jobs.ts";
import { configProblems, isRecord } from "../../domain/delivery/deliverable-integrity.ts";
import { resolveMergeGates, type MergeGatesResolution } from "../../domain/delivery/merge-gates.ts";
import type {
  AtomatonConfig,
  ChainLabelName,
  MergePolicy,
  NewReleaseMode,
  NewReleaseScope,
  PatrolMode,
} from "../../domain/delivery/declared-config.ts";
import {
  isMergePolicy,
  isNewReleaseMode,
  isNewReleaseScope,
  isPatrolMode,
} from "../../domain/delivery/declared-config.ts";
import { resolveAgentIssueLauncher, type AgentIssueSetting } from "../../domain/work/filed-issue.ts";
import { AGENT_DEFINITIONS_DIR, CONFIG_FILE } from "../../domain/machinery/machinery-layout.ts";
import { dispatchableWorkflow, type DispatchableWorkflow } from "../../domain/delivery/shipped-workflows.ts";
import { agentNamesIn, workflowFilesIn } from "./deliverable-facts.ts";
import { machineryPath } from "./machinery.ts";

/**
 * Where this project's configuration is read from.
 *
 * Through `machineryPath`, which is the one place that knows what an unset
 * `MACHINERY_ROOT_VAR` means, and whose comment holds the table of which job sets it
 * and why. This function used to resolve it itself, as one of three hand-written
 * copies of that rule.
 */
function configPath(): string {
  return machineryPath(CONFIG_FILE);
}

/**
 * The directory `configProblems` resolves `checks.your_workflow` against.
 *
 * GitHub's directory rather than the deliverable's layout, which is why it is not in
 * `machinery-layout.ts` beside `AGENT_DEFINITIONS_DIR`: nothing here gets to decide
 * where workflows live, and the layout module is about what a project owns.
 */
const WORKFLOWS_DIR = ".github/workflows";

/**
 * What reading a config.yaml produced.
 *
 * A config has exactly two ways of not being readable, and every reader in the tree
 * now answers them the same way: `missing` is a file that is not there — the ordinary
 * state of a project that configures nothing, and an answer rather than a failure —
 * and `broken` is a file that is there and cannot be turned into a config. They used
 * to be one `catch` per caller and each caller answered it differently: one continued
 * as though nothing were declared, another threw, a third warned and continued.
 * `getBaseBranch` and `getDocsBranch` had the shape worth copying: absence is an
 * answer, corruption is not.
 */
export type ConfigRead =
  | { readonly status: "read"; readonly path: string; readonly config: unknown }
  | { readonly status: "missing"; readonly path: string }
  | { readonly status: "broken"; readonly path: string; readonly reason: string };

/** config.yaml's text, parsed. `unknown`, because what a file claims is not yet the interface. */
function parseConfig(text: string): unknown {
  return Bun.YAML.parse(text);
}

/**
 * Read one config.yaml, telling a file that is not there from one that will not parse.
 *
 * The one place in the tree that parses a config.yaml. It takes a path rather than
 * resolving one, because three of its callers are handed the file they must read --
 * `read-secret-names.ts` gets the default branch's copy, `write-tools-file.ts` the
 * machinery checkout's, `merge-tool-packages.ts` a path from its own command line --
 * and which file may be believed is a property of the job, not of the reader.
 */
export function readConfigFile(path: string): ConfigRead {
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch (error) {
    // Only ENOENT is `missing`. A file that is there and cannot be read is not an
    // absence, and calling it one is how a permission mistake goes unnoticed.
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { status: "missing", path };
    return { status: "broken", path, reason: (error as Error).message };
  }
  try {
    return { status: "read", path, config: parseConfig(text) };
  } catch (error) {
    return { status: "broken", path, reason: (error as Error).message };
  }
}

/**
 * "There is no config.yaml here", as distinct from one that will not parse.
 *
 * `loadConfig` throws this when the file is absent, because a reader asking for a key
 * has nothing to answer with and no business inventing one. The callers that CAN
 * answer — `getBaseBranch`, `getDocsBranch` — narrow on this type rather than on an
 * errno string: the whole point is that "the file is not there" and "the file is
 * broken" are different facts, and only the first is ordinary.
 */
export class ConfigMissing extends Error {
  constructor(path: string) {
    super(`${path} is not there, so there is no configuration to read`);
  }
}

/** Set by the first `loadConfig`, and the answer every later reader in this process reuses. */
let loaded: { readonly config: AtomatonConfig } | undefined;

/**
 * What that first read found, so "reported once" is observable rather than claimed.
 *
 * Set only by a read that reached `configProblems`, and before `loaded` — so `loaded`
 * being set implies this is set, and no reader can hold a cache this does not describe.
 */
let found: readonly string[] | undefined;

/**
 * The problems the config boundary found, or `undefined` when no read has finished.
 *
 * Exported because a report written to `console.error` cannot be counted from inside
 * the process that wrote it, and "validated once, not once per reader" is the whole
 * claim the boundary makes.
 *
 * `undefined` rather than an empty list for "not read yet", because an empty list is
 * the answer of a validation that ran and found nothing. The two used to be one value,
 * and a read that threw after parsing left this answering `[]` — a caller asking
 * whether the config was judged got "judged, clean" from a boundary that had not
 * reached `configProblems` at all. This returns `found` itself and nothing else, so
 * what is cached and what is answered here are always the same completed read.
 */
export function configProblemsFound(): readonly string[] | undefined {
  return found;
}

/**
 * Load and parse the configuration, cached after the first read in a process.
 *
 * YAML rather than JSON so a setting can carry its reason beside it. `Bun.YAML`
 * follows YAML 1.2, where `no`, `on` and `y` are strings and only `true`/`false`
 * are booleans -- the coercion trap that makes YAML risky for a file full of branch
 * and label names is not present here. Measured, not assumed.
 *
 * ## The one validation
 *
 * `configProblems` used to run only on a pull request, from `validate-deliverable.ts`,
 * so a config changed without one -- by hand, or by the update machinery -- met no
 * check at all, and the readers below went on with whatever they could find. It runs
 * here, once per process, against the tree this process is actually reading.
 *
 * The problems are REPORTED, not thrown, and `getNewReleaseMode`'s comment is the
 * reason: a reader that cannot read a value takes its default on purpose, and a run
 * that refused to start over a misspelled key would be a worse machine than one that
 * starts and says so. What this buys is that the sentence exists at all in a run that
 * passed no pull request. The one switch that reverses this decision is here.
 *
 * ## A document that parses to nothing
 *
 * A 0-byte config.yaml, or one holding only comments, parses to `null`. That is a third
 * state, neither `missing` nor `broken`: the file is there and it is not wrong, it
 * declares nothing. The readers are handed `{}`, so a key they ask for is absent and
 * their own default is the answer; passing the `null` through instead is a `TypeError`
 * on the first reader, which is a fallback reached by nobody. `configProblems` is handed
 * the document as it parsed, so it reports the missing mapping as well. Continuing on
 * `{}` is defensible only because that report goes up: coercing before `configProblems`
 * too would delete it and leave an empty config a silent success.
 *
 * `console.error` rather than stdout: it is a CI annotation in a step and a line in
 * the run log in a server, which is the same treatment `merge-tool-packages.ts` gives
 * a config it cannot read.
 */
export function loadConfig(): AtomatonConfig {
  if (loaded) return loaded.config;
  const read = readConfigFile(configPath());
  if (read.status === "missing") throw new ConfigMissing(read.path);
  // A file that will not parse is not an absence to guess around: every reader that
  // can answer without a config asks for a key it does not have, and this is the one
  // case where the honest answer is that there is nothing to read.
  if (read.status === "broken") throw new Error(`${read.path}: ${read.reason}`);
  // Two questions about the same bytes: the readers want a mapping to ask keys of, and
  // `configProblems` below wants what actually parsed -- hand it the coerced object and an
  // empty config reports nothing.
  const config = isRecord(read.config) ? (read.config as AtomatonConfig) : {};
  // The validation runs BEFORE the cache is set. `agentNamesIn` and `workflowFilesIn`
  // throw when the tree holds a file where a directory belongs, and caching first is
  // how that one throw left this process with a config no validation ever judged: every
  // later reader took the cache, and `configProblemsFound` answered an empty list. A
  // failed read is not remembered, so the next reader retries it and throws again.
  const problems = configProblems({
    config: read.config,
    agentNames: agentNamesIn(machineryPath(AGENT_DEFINITIONS_DIR)),
    workflowFiles: workflowFilesIn(machineryPath(WORKFLOWS_DIR)),
  });
  for (const problem of problems) console.error(`::warning::${read.path}: ${problem}`);
  found = problems;
  loaded = { config };
  return config;
}

/**
 * The label each key means when `config.yaml` does not say.
 *
 * One place, because a default written at the call site is written at every call site: the
 * sub-issue label's fallback appeared in `sibling-check.ts` and in `mcp/github.ts`, the
 * launched one in `sibling-check.ts` and `dispatch-sub-agent.ts`, the in-progress one in
 * two scripts. Change the writer's and not the reader's and `countOpenSiblings` filters on
 * a label nothing applies, so the sibling count never reaches zero and the parent is never
 * dispatched — with every run green.
 *
 * Keyed by [`ChainLabelName`] rather than declared as a set of its own, so the keys are
 * [`CHAIN_LABELS`]' and nothing else: a name added to the list without a default here, or
 * a default for a name the list does not carry, does not compile.
 */
export const DEFAULT_LABELS: Record<ChainLabelName, string> = {
  in_progress: "atomaton/in-progress",
  /** The complement of `in_progress`: the turn came back and a person holds it (#223). */
  waiting_for_person: "atomaton/waiting-for-person",
  sub_issue: "atomaton/sub-issue",
  launched: "atomaton/launched",
};

/**
 * Look up a label from the `chain.labels` section of config.yaml.
 *
 * The fallback comes from [`DEFAULT_LABELS`] rather than from the caller, so two callers
 * asking for the same label cannot disagree about what it is called.
 */
export function getLabel(key: ChainLabelName): string {
  return loadConfig().chain?.labels?.[key] ?? DEFAULT_LABELS[key];
}

/**
 * `merge.policy` from config.yaml, as one of [`MERGE_POLICIES`].
 *
 * An absent key answers `fallback`, which is `auto`. A value that is not one of the two
 * answers `manual` rather than the fallback: this is the setting that decides whether an
 * agent may merge into the base branch, and a spelling this list cannot hear must not be
 * the one that lets it — the direction the old "anything but `auto` is a person's merge"
 * reading already had. `configProblems` reports it on the pull request that wrote it, so
 * the misspelling is learned about there rather than from a merge that stopped.
 */
export function getMergePolicy(fallback: MergePolicy = "auto"): MergePolicy {
  const policy = loadConfig().merge?.policy;
  if (policy === undefined) return fallback;
  return isMergePolicy(policy) ? policy : "manual";
}

/**
 * What the machinery does when it notices a newer release: `issue`, `pr` or
 * `pr-agent`.
 *
 * `issue` is the default, and it is also what an absent key, an unreadable value and
 * a value that is not a mode all answer. That is deliberate for the same reason
 * `getMergePolicy` defaults rather than throws: the notice-only behaviour changes
 * nothing in the tree, so a project that misspelled the key learns about it from
 * `configProblems` on its pull request rather than from a run that took the release
 * on its behalf.
 */
export function getNewReleaseMode(fallback: NewReleaseMode = "issue"): NewReleaseMode {
  const mode = loadConfig().update?.on_new_release;
  return isNewReleaseMode(mode) ? mode : fallback;
}

/**
 * Whether a root issue an agent files starts a run, and which agent.
 *
 * Resolved here rather than at the tool, for the reason every reader in this file
 * exists: two callers asking what the setting means cannot disagree about it.
 * `off` answers "nobody" and nothing more: it is the written decision to file the
 * issue and start no run. An absent, empty or unusable value answers "nobody" WITH a
 * problem, because the key is required -- reaching the runtime without it means the
 * config never passed its own check, and the caller writes the problem to the ops log
 * rather than letting the silence look like `off`.
 */
export function getAgentIssueLauncher(): AgentIssueSetting {
  return resolveAgentIssueLauncher(loadConfig().agents?.on_agent_issue);
}

/**
 * The agent `agents.on_config_finding` names, or "" when the repository names none.
 *
 * Empty rather than a default, for the reason `AtomatonConfig.agents` gives: a default
 * would be this file naming an agent. The key is required, so an empty answer is a tree
 * that never passed its own check -- and the reader that needs a name to start a run
 * says so and stops rather than opening an issue nobody is put on.
 */
export function getConfigFindingAgent(): string {
  return (loadConfig().agents?.on_config_finding ?? "").trim();
}

/**
 * Which newer releases are noticed: `all` or `marked`.
 *
 * `all` is the default, and it is what an absent key, a value that is not a scope and
 * an unreadable value all answer. The trade is the same one `getNewReleaseMode`
 * makes and lands the other way round on purpose: a setting that cannot be read
 * notices MORE than it asked to, and a project that misspelled the key learns about
 * it from `configProblems` rather than by silently missing the release it wanted.
 */
export function getNewReleaseScope(fallback: NewReleaseScope = "all"): NewReleaseScope {
  const scope = loadConfig().update?.detection_scope;
  return isNewReleaseScope(scope) ? scope : fallback;
}

/**
 * Whether the scheduled patrol may start a run on its own: `on` (default) or `off`.
 *
 * `on` is what an absent key, a value that is not a mode and an unreadable value all
 * answer, and it is the deliberate direction: the patrol exists to catch a chain that
 * stopped with nothing saying so, and a repository whose setting cannot be read is
 * better served by the pass running than by a silent chain. A project that wants the
 * other reading says `off`, which is read exactly.
 *
 * The workflow file itself is not removed by `off`: it is Atomaton's tree, replaced on
 * every release, so the switch has to be a value the run reads rather than a file the
 * project edits.
 */
export function getPatrolMode(fallback: PatrolMode = "on"): PatrolMode {
  const mode = loadConfig().patrol?.mode;
  return isPatrolMode(mode) ? mode : fallback;
}

/**
 * The agent `update.on_new_release: pr-agent` starts on a conflicted update pull
 * request, or "" when the repository names none.
 *
 * Empty rather than a default, for the reason `AtomatonConfig.agents` gives: a default
 * would be this file naming an agent. `configProblems` reports the pair when the
 * mode is `pr-agent` and this is unset, so the empty answer is a tree that never
 * passed its own check -- and the update then stops for a person, which is what
 * `issue` and `pr` do.
 */
export function getUpdateConflictAgent(): string {
  return (loadConfig().agents?.on_update_conflict ?? "").trim();
}

/**
 * The collision policy, read from a tree this run has just written itself.
 *
 * Every other reader in this file throws on a config.yaml that exists and will not
 * parse, and that is right for a caller deciding what to do before anything is
 * written. The update is the one caller that reads the file AFTER it has applied the
 * plan, committed and pushed: when config.yaml is itself one of the paths both sides
 * changed, what it reads carries conflict markers. A throw there lands between the
 * push and the pull request, so the marker-carrying branch is all that survives — no
 * pull request, no comment, nobody told (#638).
 *
 * So this answers instead of throwing. `readable: false` means the policy could not
 * be read, and the only honest use of it is what the default mode does: stop at the
 * pull request and leave the decision to a person.
 */
export function tryGetUpdateConflictPolicy(): { agent: string; readable: boolean } {
  try {
    return {
      agent: getNewReleaseMode() === "pr-agent" ? getUpdateConflictAgent() : "",
      readable: true,
    };
  } catch {
    return { agent: "", readable: false };
  }
}

/**
 * Branch an issue's work starts from and targets, or "" for the default branch.
 *
 * Empty is deliberately the normal answer: callers pass it straight to `gh`,
 * which falls back to the repository's default branch on its own, so a project
 * that never sets this needs no special case anywhere.
 */
export function getBaseBranch(fallback = ""): string {
  // One of the two readers here that tolerates a MISSING config.yaml. No config means
  // no base branch, which is the same answer as a config without the key, so
  // `create_pr` should not start failing over a setting whose absence is the normal
  // case. The others deliberately still throw: defaulting a merge policy or a label
  // because a file could not be read would act on a guess.
  //
  // Narrowed to the boundary's own `ConfigMissing`, having been a bare `catch` and
  // then an errno check. A bare `catch` also swallowed a config.yaml that exists and
  // will not parse -- the one case where every other reader here throws, and where
  // this one quietly aimed `create_pr` at the default branch instead. "The file is
  // not there" and "the file is broken" are different facts and only the first is
  // ordinary.
  try {
    return loadConfig().base_branch?.trim() || fallback;
  } catch (error) {
    if (error instanceof ConfigMissing) return fallback;
    throw error;
  }
}

/**
 * Default cross encoder for issue search.
 *
 * Multilingual, and chosen on measurement rather than on the language this
 * repository happens to be written in: on a Japanese corpus it reached 91% top-1
 * against 86% for the Japanese-specialised model it was compared with. A
 * multilingual default costs nothing here and is the only sensible default for
 * a template that ships to repositories in languages nobody here anticipated.
 *
 * This is the one model choice that changes the answer. Swapping the first
 * stage's model moved nothing; swapping this one moved top-1 from 27% to 91%.
 */
// Exported because the runner needs it too: it keys the model cache on the model
// name, and a fallback of its own would key on a different name than the one the
// server then loads -- so the cache would never hit and nothing would say why.
export const DEFAULT_RERANKER = "onnx-community/bge-reranker-v2-m3-ONNX";

/**
 * The cross encoder issue search ranks with.
 *
 * Configurable because the default was picked by measuring one repository, and
 * a repository in another language — or one that would rather not download 600MB
 * on the first search — should be able to say so.
 */
export function getRerankerModel(): string {
  // Narrowed here rather than in `AtomatonConfig`, which passes a server entry through
  // untyped so the schema and the interface agree about what a known key is. This is
  // the one reader of the one reserved key, so the cast lives with it.
  const settings = loadConfig().tools?.servers?.search?.settings as { reranker_model?: string } | undefined;
  return settings?.reranker_model?.trim() || DEFAULT_RERANKER;
}

/** The orphan branch documents are published onto, and its default. */
export const DEFAULT_DOCS_BRANCH = "business-docs";

/**
 * The branch `publish_draft` puts documents onto.
 *
 * Configurable because the default was picked for this template, and an adopter
 * whose document branch is named differently should be able to say so without
 * forking anything. It is also the ONLY way the branch is chosen: the tool takes no
 * branch argument, because naming a branch from the outside is what let a publish
 * land on somebody's work branch (#254). A settings mistake then surfaces on the
 * pull request that tried to publish — refused by the tool's own default-branch and
 * work-branch guards — rather than as a document in the tree people review.
 */
export function getDocsBranch(): string {
  // Tolerant of a MISSING config.yaml for the same reason `getBaseBranch` is: no
  // config means no override, which is the same answer as a config without the
  // key, and the tool should not start failing over a setting whose absence is
  // the normal case. A config that exists and will not parse still throws.
  // Narrowed here rather than in `AtomatonConfig`, like `getRerankerModel` above: the
  // cast lives with the one reader of the one reserved key.
  let branch: string | undefined;
  try {
    const settings = loadConfig().tools?.servers?.attachments?.settings as { branch?: string } | undefined;
    branch = settings?.branch;
  } catch (error) {
    if (!(error instanceof ConfigMissing)) throw error;
  }
  // `refs/heads/x` and `x` are the same branch, and the push below adds the prefix
  // itself — normalised rather than refused, because it is the spelling somebody
  // reading `ls-remote` output has in front of them.
  return branch?.trim().replace(/^refs\/heads\//, "") || DEFAULT_DOCS_BRANCH;
}

/**
 * Paths whose change makes a merge a person's to perform.
 *
 * Configurable because "how agents run here" is not the same set of files in
 * every repository — one that keeps its workflows generated from source has a
 * second place to name. An empty array in config.yaml is a deliberate choice to
 * turn the gate off, and is honoured; an absent key takes the default.
 */
export function getGovernedPaths(): readonly string[] {
  return loadConfig().merge?.governed_paths ?? DEFAULT_GOVERNED_PATHS;
}

/**
 * This project's conditional merge gates, validated.
 *
 * Problems come back rather than throwing, like the deploy lists do, because the
 * caller turns them into a blocker: a gate that cannot be read must stop the
 * merge, and a thrown error at this depth would surface as a tool failure that
 * loses the verdict instead of reporting it.
 */
export function getMergeGates(): MergeGatesResolution {
  return resolveMergeGates(loadConfig().merge?.gates);
}

// `getTriggerAgent` was here: it read which agent an unconditional `auto_triggers`
// entry routed an event to, and had exactly one caller -- `dispatchPrValidation`,
// asking who reviews a pull request.
//
// That coupling was removed. Which agent reviews is now a parameter the
// caller passes, because opening a pull request no longer starts anyone by itself.
// Nothing else ever asked this question, so the function went with the trigger.

// No `getDeclaredSecrets()` here on purpose, though every other setting has a
// reader in this file.
//
// The credential declaration is read from the default branch by
// `read-secret-names.ts`, which loads that file itself and refuses to guess a
// path. A convenience wrapper here would be a second route to the same answer,
// and the next caller would find it first.
//
// `configPath()` above now sends every other setting to the default branch too on
// a runner, which makes the two consistent -- but not interchangeable. That one
// resolves a path it was handed; this one resolves one from the environment. The
// separation is what keeps a missing `ATOMATON_MACHINERY_ROOT` from silently
// downgrading a credential decision to the working tree.

/**
 * The checks this project declares, from `checks.jobs`.
 *
 * Read from whichever config the caller was pointed at, and the workflow points the
 * planning job at the DEFAULT BRANCH's copy. That is what makes the promise true: a
 * pull request cannot add a check, rename one, or change which secret one receives.
 *
 * Empty means this project runs nothing through `atomaton-check.yml`, which is the
 * normal state for a repository pointing `checks.your_workflow` at its own workflow.
 */
export function getChecks(): DeclaredJobsResolution {
  return resolveChecks(loadConfig().checks);
}

/**
 * This project's whole `deploy` section, unvalidated.
 *
 * `resolveDeployJobs` is what reads it, and it lives in `domain/` so that
 * `deliverable-integrity.ts` can run the same reader over a pull request's config
 * without a file on disk. Handing back the raw section rather than the resolution
 * keeps one reader rather than two that can disagree about what a malformed list
 * means.
 */
export function getDeploySection(): unknown {
  return loadConfig().deploy;
}

/** Which of the two config keys names a workflow. */
type WorkflowKind = "ci" | "cd";

/**
 * Look up one of this project's own workflow names — `checks.your_workflow` for
 * ci, `deploy.your_workflow` for cd.
 *
 * Lives in config.yaml rather than in a repository variable because it is
 * project configuration: versioned, reviewable in a pull request, and one fewer
 * thing to remember when setting a repository up. That only works because
 * config.yaml is yours — the documented upgrade deliberately does not overwrite
 * it, unlike everything else under `.github/atomaton/`.
 *
 * ## Why the answer is a `DispatchableWorkflow | null`
 *
 * This is the declaration boundary for a name a project chose: it is the one place
 * a name typed into config.yaml becomes something Atomaton may start, so the
 * `dispatchableWorkflow` call is here rather than at each of the callers. `null`
 * rather than `""` when neither the project nor the caller named one, because an
 * empty string reads as a workflow whose name is empty and it is not — it is the
 * answer "nobody named a workflow", which every caller already had to special-case.
 *
 * The overload with a fallback is the shape of the two call sites that have a
 * shipped workflow to fall back to: with one, the answer is a name, and the caller
 * has no `null` to handle.
 */
export function getWorkflowName(kind: WorkflowKind, fallback: DispatchableWorkflow): DispatchableWorkflow;
export function getWorkflowName(kind: WorkflowKind): DispatchableWorkflow | null;
export function getWorkflowName(kind: WorkflowKind, fallback?: DispatchableWorkflow): DispatchableWorkflow | null {
  // `checks.your_workflow` and `deploy.your_workflow` are the other arm of those two
  // sections, not a third place that names a workflow. A project either hands Atomaton
  // its commands or hands it a workflow; there is no order of precedence to remember.
  const section = kind === "ci" ? loadConfig().checks : loadConfig().deploy;
  const named = (section?.your_workflow ?? "").trim();
  if (named) return dispatchableWorkflow(named);
  return fallback ?? null;
}

/**
 * How many consecutive runs may change nothing before a person is asked.
 *
 * Returned raw rather than defaulted here: `domain/work/progress.ts` owns what an
 * absent or nonsense value means, and owns the default the escalation comment quotes
 * back.
 */
export function getNoProgressLimit(): unknown {
  return loadConfig().chain?.after_runs_without_change;
}

/**
 * How many times one piece of work may rebuild its environment.
 *
 * Raw, for `resolveReloadLimit` to interpret. The domain module owns what absent,
 * zero and nonsense mean, and it owns the default the refusal message quotes back
 * to the agent -- two places deciding that is how a limit's message comes to name a
 * number that was not the limit.
 */
export function getReloadLimit(): unknown {
  return loadConfig().environment?.max_reloads;
}

// `getRunsOn` and `runsOnPath` were here, reading a single `deploy.atomaton_runs.runs_on`
// (as `deploy` was spelled then)
// for one job that ran every deployment. The machine moved onto the entry -- see
// `domain/delivery/declared-jobs.ts` -- because one runner for every deployment is what made a
// release and a cloud rollout the same job, exactly as it had made a macOS test and a
// Linux lint the same check.
//
// What they were guarding against survives in `config-paths.test.ts`: the warning they
// produced named `checks.runs_on`, a key that has never existed, because the message was
// assembled where it was used and could not notice that the reader had moved.
