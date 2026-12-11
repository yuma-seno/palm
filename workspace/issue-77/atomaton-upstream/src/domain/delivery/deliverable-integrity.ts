/**
 * deliverable-integrity.ts — whether the `.github/atomaton/` a pull request would
 * merge is internally consistent, decided from its content and nothing else.
 *
 * ## What this is for
 *
 * A name in configuration that resolves to nothing is the one class of defect
 * this project keeps producing and cannot see. `mcp_servers: [acme]` with
 * no `acme` in tools.yaml aborts the whole run before a single server
 * starts; `chain.labels.in_progres` guards work with a label nobody applies; a
 * `merge.gates` entry that fails validation resolves the WHOLE list to empty,
 * so every trigger stops firing. Each of those is silent at merge time and
 * surfaces on whoever triggers the next run.
 *
 * ## What it deliberately does not do
 *
 * No new validator is written here. Every rule below is either a reference that
 * either resolves or does not, or a call to a resolver that already exists and
 * already runs — `resolveMergeGates`,
 * `resolveDeployTargets`, `resolveDeclaredSecrets`. All four are pure functions of
 * a config value, and all four currently run too late to matter: at merge time, at
 * deploy time, when a credential is handed out. Running them at pull-request time
 * adds no opinion, it moves an existing one earlier.
 *
 * Anything that needs a run to find out is out of scope and stays out. Whether a
 * `checks` entry passes, whether a deploy target's shell works, whether a model
 * answers — none of that is knowable from the files, and pretending otherwise
 * would make this a second, worse CI.
 *
 * ## Where the agent definitions and tools.yaml are checked
 *
 * Not here. `atoma validate --agent-def X.md --tools-file tools.yaml` already
 * checks the parse, `mcp_servers` against the tools file, `knows_about` targets,
 * `extra_body` reserved keys and the hook paths the tools
 * file names — using the same code the run itself uses. `validate-deliverable.ts`
 * calls it once per agent definition rather than reimplementing any of that in
 * TypeScript, which would be the same facts in two languages.
 *
 * So this module owns exactly one format: config.yaml, which is delivery's own and
 * which the core has never heard of.
 */
import { CHECKS, resolveChecks } from "./check-jobs.ts";
import { AGENT_ISSUE_OFF } from "../../domain/work/filed-issue.ts";
import { resolveDeclaredSecrets, TOOL_SECRETS } from "./declared-secrets.ts";
import { DECLARED_JOB_KEYS } from "./declared-jobs.ts";
import type { DeclaredJobsRules } from "./declared-jobs.ts";
import { CONDITION_KEYS, GATE_KEYS, resolveMergeGates } from "./merge-gates.ts";
import { DEPLOY_ARMS, resolveDeployJobs } from "./deploy-jobs.ts";
import type {
  AtomatonConfig,
  AlternativeSection,
  ConfigDeclaration,
  ConfigSchema,
  ConfigSection,
  ConfigValueRule,
  RequiredAgentKey,
} from "./declared-config.ts";
import {
  CHAIN_LABELS,
  MERGE_POLICIES,
  NEW_RELEASE_MODES,
  NEW_RELEASE_SCOPES,
  PATROL_MODES,
} from "./declared-config.ts";
import { DEFAULT_CD_WORKFLOW, DEFAULT_CI_WORKFLOW } from "./shipped-workflows.ts";

/**
 * The `agents` keys every config.yaml must set, and the one value each may take
 * instead of a name.
 *
 * One list, read by the check below, so a key added here is reported with the same
 * sentence as the others. Each is a workflow that reacts to a condition rather than to
 * a request, which is why it has no thread to read a name from -- see
 * `AtomatonConfig.agents`.
 *
 * `also` is the escape a key may offer instead of a name. Only `on_agent_issue` has
 * one: an issue the machinery filed is a report nobody asked to be acted on, and
 * starting nobody is a setting a project can mean. The rest name a run that always
 * happens, so a value that is not a name is a name with no definition behind it.
 */
const REQUIRED_AGENT_KEYS: readonly RequiredAgentKey[] = [
  { key: "on_config_finding" },
  { key: "on_agent_issue", also: AGENT_ISSUE_OFF },
];

/**
 * config.yaml's recognised keys.
 *
 * `AtomatonConfig` in `domain/delivery/declared-config.ts` is the definition; this is
 * the runtime mirror, because an interface is erased before anything can consult it.
 * [`ConfigSchema`] is the annotation that keeps the two honest: a key added or renamed
 * in the interface and not here does not compile. Without it the two drift in the
 * worst direction -- a key the code reads, reported here as a typo.
 */
const CONFIG_SCHEMA: ConfigSchema = {
  children: {
    base_branch: null,
    environment: { children: { setup_commands: null, max_reloads: null } },
    checks: {
      children: {
        // `null` here says only that this file does not describe the list's interior.
        // `resolveChecks` does, below: what a malformed entry means, and what a
        // duplicate name does.
        jobs: null,
        your_workflow: null,
      },
    },
    deploy: {
      children: {
        // Three lists, one per event, and `null` for the same reason as `checks`:
        // `resolveDeployJobs` describes their interior, including which of
        // `branches:` and `tags:` each one has. A key in the wrong list is a typo
        // here, which is the whole point of splitting them.
        on_merge: null,
        on_tag: null,
        on_demand: null,
        your_workflow: null,
      },
    },
    // `policy`'s two values are enumerated by `configProblems` below, for the reason
    // given under `update`: a rule about the value, not about the key's name.
    merge: { children: { policy: null, governed_paths: null, gates: null } },
    // One value, enumerated by `configProblems` below rather than by this tree:
    // `null` says only that a level this file does not describe decides what may be
    // in it, and the rule that a mode is one of three words is a rule about the
    // value, not about the key's name.
    update: { children: { on_new_release: null, detection_scope: null } },
    chain: {
      children: {
        after_runs_without_change: null,
        // The four names come from `CHAIN_LABELS`, which is also what
        // `AtomatonConfig.chain.labels` names: `labels`'s index signature lets a
        // project add its own, which is why this level is one the compiler cannot
        // see inside and why the four have to come from one list.
        labels: { children: Object.fromEntries(CHAIN_LABELS.map((name) => [name, null])), anyName: null },
      },
    },
    // One value, enumerated by `configProblems` below for the reason given under
    // `update`: whether `on`/`off` is one of the modes is a rule about the value.
    patrol: { children: { mode: null } },
    // The agents a workflow starts when no thread can name one. Enumerated rather
    // than `anyName`, because each key is a specific workflow's decision and a
    // misspelled one would silently start nobody -- the failure this whole module
    // is about. `REQUIRED_AGENT_KEYS` below is what makes an absent one a problem.
    agents: { children: { on_config_finding: null, on_update_conflict: null, on_agent_issue: null } },
    // `watch` and `servers` are the two levels the compiler cannot see inside:
    // `Record<string, …>` names no keys to check, so what may be in them is written
    // here by hand -- and for `servers` the reason is the core's: every key inside a
    // server entry is passed through verbatim, so listing them would refuse a setting
    // the core accepts -- `url` and `headers` for a remote server, and whatever a
    // later release adds.
    tools: {
      children: {
        secrets: null,
        watch: { anyName: null },
        servers: { anyName: { anyName: null } },
        packages: { children: { npm: null, bun: null, pip: null } },
      },
    },
  },
};

/**
 * Every key the schema recognises, as dotted paths, with `*` for a level where
 * any name is legal.
 *
 * Exported for the documentation: `config-contract.test.ts` requires every settable
 * key to have a reference entry and a row in the index, and `config-paths.test.ts`
 * requires every key the machinery names in a message to be one this accepts.
 */
export function knownConfigKeys(): string[] {
  const paths: string[] = [];
  const walk = (section: ConfigSection, prefix: string): void => {
    for (const [name, child] of Object.entries(section.children ?? {})) {
      const path = `${prefix}${name}`;
      paths.push(path);
      if (child) walk(child, `${path}.`);
    }
    if (section.anyName !== undefined) {
      const path = `${prefix}*`;
      paths.push(path);
      if (section.anyName) walk(section.anyName, `${path}.`);
    }
  };
  walk(CONFIG_SCHEMA, "");
  return paths.sort();
}

/**
 * Whether a parsed document is a mapping.
 *
 * Exported for the config boundary, which asks this of the same document twice — once to
 * decide what the readers are handed, once here to report it — and two copies of the test
 * would be two chances for those two answers to disagree.
 */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * A closed set's values as a sentence names them: `` `all` or `marked` ``, or three of
 * them with commas.
 */
function valueList(values: readonly string[]): string {
  const quoted = values.map((name) => `\`${name}\``);
  return quoted.length === 2 ? quoted.join(" or ") : quoted.join(", ");
}

/** The value at a dotted path, or undefined when anything along it is not a mapping. */
function valueAt(config: Record<string, unknown>, path: string): unknown {
  let node: unknown = config;
  for (const name of path.split(".")) {
    if (!isRecord(node)) return undefined;
    node = node[name];
  }
  return node;
}

/** Keys present in `value` that the schema does not recognise, as dotted paths. */
function unknownKeys(value: unknown, section: ConfigSection, prefix: string): string[] {
  if (!isRecord(value)) return [];
  const unknown: string[] = [];
  for (const [name, child] of Object.entries(value)) {
    const path = `${prefix}${name}`;
    const declared = section.children?.[name];
    if (declared !== undefined) {
      if (declared) unknown.push(...unknownKeys(child, declared, `${path}.`));
      continue;
    }
    if (section.anyName !== undefined) {
      if (section.anyName) unknown.push(...unknownKeys(child, section.anyName, `${path}.`));
      continue;
    }
    unknown.push(path);
  }
  return unknown;
}

/** The keys one list of jobs accepts: the shared ones plus whatever its own arm owns. */
function jobKeys(rules: DeclaredJobsRules): readonly string[] {
  return [...DECLARED_JOB_KEYS, ...(rules.extra?.keys ?? [])];
}

/**
 * The sections that are a list of Atomaton's or a workflow of the project's.
 *
 * Read off the key tree rather than written again: a section holding `your_workflow`
 * is one of these, and its other children are the lists that exclude it. `checks` and
 * `deploy` are the two today, and a third would be declared here by existing.
 */
function alternativeSections(schema: ConfigSection): AlternativeSection[] {
  const sections: AlternativeSection[] = [];
  for (const [section, level] of Object.entries(schema.children ?? {})) {
    const children = Object.keys(level?.children ?? {});
    if (!children.includes("your_workflow")) continue;
    sections.push({ section, lists: children.filter((key) => key !== "your_workflow") });
  }
  return sections;
}

/**
 * Every rule of this version that can differ between releases, as data.
 *
 * Each part is taken from the definition that already holds it — the key tree the
 * compiler checks against `AtomatonConfig`, the closed sets the readers and the check
 * share, the required agents, the lists, and the key sets the resolvers accept — so
 * declaring a version adds no second copy of anything. What this function does is put
 * them in one value that can be serialized into a release and read back by another
 * version's validator.
 *
 * See `ConfigDeclaration` for what it carries and what it deliberately does not.
 */
export function configDeclaration(version?: string): ConfigDeclaration {
  const values: ConfigValueRule[] = [
    { path: "update.on_new_release", values: NEW_RELEASE_MODES, noun: "mode" },
    { path: "update.detection_scope", values: NEW_RELEASE_SCOPES, noun: "scope" },
    { path: "merge.policy", values: MERGE_POLICIES, noun: "policy" },
    { path: "patrol.mode", values: PATROL_MODES, noun: "mode" },
  ];
  return {
    ...(version === undefined ? {} : { version }),
    schema: CONFIG_SCHEMA,
    values,
    requiredAgents: REQUIRED_AGENT_KEYS,
    alternatives: alternativeSections(CONFIG_SCHEMA),
    entryKeys: {
      checks: jobKeys(CHECKS),
      deploy: Object.fromEntries(Object.values(DEPLOY_ARMS).map((arm) => [arm.key, jobKeys(arm.rules)])),
      gates: { gate: GATE_KEYS, when: CONDITION_KEYS },
    },
  };
}

/**
 * The rules this code was built with — the ones an ordinary pull request is judged by.
 *
 * Built here rather than read from disk: a validator that had to download the rules for
 * its own release could not say "cannot check" and also could not judge the tree it was
 * built for, which is every pull request that changes nothing about the release. It is
 * also why this carries no version: the rules are this source tree's, and the source
 * tree is not a release.
 */
export const DEPLOYED_CONFIG_DECLARATION: ConfigDeclaration = configDeclaration();

/**
 * What the deliverable's own files say about itself, gathered by the caller.
 *
 * Passed in rather than read here so this module stays a pure function of its
 * input and the whole rule set is testable without a directory on disk.
 */
export interface DeliverableFacts {
  /** Parsed config.yaml. */
  readonly config: unknown;
  /** Agent names available, one per `agent-definitions/<name>.md`. */
  readonly agentNames: readonly string[];
  /** File names present in `.github/workflows/`, e.g. `atomaton-check.yml`. */
  readonly workflowFiles: readonly string[];
  /**
   * The rules to judge by: the declaration of the release this tree came from.
   *
   * A parameter rather than something read here, because which release's rules apply
   * is a decision with a provenance question behind it (see
   * `entrypoints/machinery/validate-deliverable.ts`), and this module stays a pure
   * function of its input. Absent means this code's own rules, which is what an
   * ordinary pull request is judged by.
   */
  readonly declaration?: ConfigDeclaration;
}

/** Kept for the agent-name check below; see its call site. */
function triggerAgent(agent: string): string {
  // `$dispatch-agent` and anything else `$`-prefixed is filled in from the event
  // — see `match_trigger.ts`. There is no name here to check against a file.
  return agent.startsWith("$") ? "" : agent;
}

/**
 * Every way this config.yaml is inconsistent with the deliverable around it.
 *
 * Returns all of them rather than the first, so one pull request reports
 * everything an agent has to fix instead of one thing per round trip.
 */
export function configProblems(facts: DeliverableFacts): string[] {
  const problems: string[] = [];
  const declaration = facts.declaration ?? DEPLOYED_CONFIG_DECLARATION;
  const { config, agentNames, workflowFiles } = facts;

  if (!isRecord(config)) {
    return ["`config.yaml` must be a YAML mapping."];
  }

  // ── keys nothing reads ───────────────────────────────────────────────────────
  //
  // The failure this catches is total silence. A misspelled `merge.governed_path`
  // is not an error anywhere: the reader asks for `merge.governed_paths`, gets
  // undefined, takes the default, and the setting the author wrote has no effect
  // at all.
  //
  // The key tree is the DECLARATION's, not this file's, because which keys exist is
  // what a release adds: judging an update pull request's tree by an older release's
  // tree is the defect this whole mechanism exists for.
  for (const key of unknownKeys(config, declaration.schema, "").sort()) {
    problems.push(`\`${key}\` in config.yaml is not a setting Atomaton reads. Check the spelling.`);
  }

  // ── the lists, and exactly one of them ─────────────────────────────────
  //
  // The Atomaton lists and `your_workflow` are alternatives, and the structure says so
  // by putting them side by side. Saying it again here is what turns "both are set"
  // from a precedence puzzle -- which one wins, and does the reader remember? --
  // into a sentence naming the one to delete.
  //
  // A section's Atomaton side is one list for `checks` and three for `deploy`,
  // since a deployment is selected by the event that starts it. Any of them beside
  // `your_workflow` is the same mistake.
  for (const { section, lists } of declaration.alternatives) {
    const value = config[section];
    if (!isRecord(value) || value.your_workflow === undefined) continue;
    const declared = lists.filter((list) => value[list] !== undefined);
    if (declared.length === 0) continue;
    const named = declared.map((list) => `\`${list}\``).join(" and ");
    problems.push(
      `\`${section}\` sets ${named} and \`your_workflow\`. They are alternatives: \`your_workflow\` ` +
        `dispatches a workflow of your own and nothing reads ${named}. Remove whichever you did not mean.`,
    );
  }

  // ── the resolvers, run early ──────────────────────────────────────────────
  const merge = isRecord(config.merge) ? config.merge : {};
  problems.push(...resolveMergeGates(merge.gates, declaration.entryKeys.gates).problems);

  // `deploy` and `checks` are read for their SHAPE only, which is not the same as
  // taking direction from them. Letting an adopter's pipeline configure this
  // validation — running their commands, deciding what to check from their config
  // — is ruled out. Asking whether `deploy.on_tag` is a well-formed list of
  // deployments is this deliverable validating itself, and the alternative is what
  // happened before: the resolver reported it after the merge, from the deploy run,
  // where nobody is watching.
  //
  // Every list's credentials come with it, entry by entry, so this covers them too:
  // the declaration that says what Atomaton runs is the declaration that says what
  // that run may reach. A project naming its own workflow hands that workflow its own
  // secrets. `tools` is the one list belonging to a whole workflow, because the
  // servers are always Atomaton's.
  problems.push(...resolveDeployJobs(config.deploy, declaration.entryKeys.deploy).problems);

  // Every check, read here so a malformed one fails the pull request that wrote it
  // rather than the planning job that later cannot use it. The import for this
  // existed and nothing called it, so a `secrets:` typo or an empty `commands:`
  // reached the default branch and failed there, where the message belongs to a job
  // nobody was reading.
  problems.push(...resolveChecks(config.checks, declaration.entryKeys.checks).problems);

  const tools = isRecord(config.tools) ? config.tools : {};
  problems.push(...resolveDeclaredSecrets(tools.secrets, TOOL_SECRETS).problems);

  // ── names that have to resolve to a file ──────────────────────────────────
  //
  // Only checked when the definitions were found at all. An empty set means the
  // directory was not there, and reporting every agent as missing would bury the
  // one problem that matters under noise.
  if (agentNames.length === 0) {
    problems.push("No agent definitions were found. `.github/atomaton/agent-definitions/*.md` is empty or missing.");
  }

  // ── the agents a workflow starts with no thread to read ───────────────────
  //
  // Required rather than defaulted, and the reason is the whole point of the
  // section: a default here would be this file naming an agent, which is the
  // hardcoding `agents` exists to remove. A project that renamed its engineer
  // would get a run for an agent that does not exist -- and it would get it from
  // a workflow reacting to a condition, which is the one place nobody is watching.
  //
  // Checked against `agentNames` as well as for presence, because a name that
  // resolves to no definition is the same failure one step later.
  const agents = isRecord(config.agents) ? config.agents : {};
  for (const { key, also } of declaration.requiredAgents) {
    const value = agents[key];
    if (typeof value !== "string" || value.trim() === "") {
      problems.push(
        `\`agents.${key}\` is required in config.yaml. It names the agent a workflow starts when no ` +
          `issue or pull request can name one, so there is nothing to fall back to.` +
          (also === undefined ? "" : ` Set it to \`${also}\` to start nobody.`),
      );
      continue;
    }
    const name = value.trim();
    if (also !== undefined && name === also) continue;
    // Only when the definitions were found; otherwise the message above already
    // says the directory is missing and every name would be reported as unknown.
    if (agentNames.length > 0 && !agentNames.includes(name)) {
      problems.push(
        `\`agents.${key}\` names '${name}', which has no agent-definitions/${name}.md.` +
          (also === undefined ? "" : ` Write \`${also}\` to start nobody.`),
      );
    }
  }

  // ── closed sets of values ─────────────────────────────────────────────────
  //
  // Each of these is the same silence in its own place. The reader answers a value it
  // does not recognise with a default — the notice-only mode, `all`, `manual`, `on` —
  // so a project that wrote `on_new_release: pr_agent`, or `patrol.mode: disabled`
  // meaning to stop the patrol, gets behaviour it did not ask for and no sentence
  // anywhere saying why.
  //
  // The sets come from the declaration for the same reason the key tree does: a release
  // may add a value, and the value list is as much a part of what it declares as the
  // key is.
  for (const rule of declaration.values) {
    const value = valueAt(config, rule.path);
    if (value === undefined) continue;
    if (rule.values.includes(value as string)) continue;
    problems.push(
      `\`${rule.path}\` is '${String(value)}', which is not a ${rule.noun}. ` +
        `Set ${valueList(rule.values)} (the first is the default).`,
    );
  }
  // `pr-agent` is a rule about a PAIR of keys rather than about one value, so it stays
  // in this file: the mode asks for an agent to take a collision, and there is nothing
  // to fall back to -- the run that would start it is the one place nobody is watching.
  const mode = valueAt(config, "update.on_new_release");
  // The one conditional requirement in this file, and the reason both names are in
  // the sentence: either key is the edit that fixes it. `pr-agent` is the repository
  // asking for an agent to take a collision, and there is nothing to fall back to --
  // the run that would start it is the one place nobody is watching.
  const conflictAgent = typeof agents.on_update_conflict === "string" ? agents.on_update_conflict.trim() : "";
  if (mode === "pr-agent" && conflictAgent === "") {
    problems.push(
      "`update.on_new_release` is `pr-agent`, so `agents.on_update_conflict` must name the agent " +
        "to start on an update pull request that stops on a conflict.",
    );
  }
  // Checked whether or not the mode is on, because the name is read the moment
  // somebody turns the mode on -- and a name that resolves to no definition is the
  // same failure however long it sat unused.
  if (conflictAgent !== "" && agentNames.length > 0 && !agentNames.includes(conflictAgent)) {
    problems.push(
      `\`agents.on_update_conflict\` names '${conflictAgent}', which has no agent-definitions/${conflictAgent}.md.`,
    );
  }

  // ── the two workflows a dispatch names ────────────────────────────────────
  //
  // A name that is not a file fails at `gh workflow run`, which is the moment
  // there is no longer anywhere to report it: the CI dispatch fails inside
  // `validate-pull-request.ts` and the pull request loses its required check with
  // no agent scheduled after it.
  if (workflowFiles.length > 0) {
    const present = new Set(workflowFiles);
    // The other arm of `checks` and `deploy`, not a section of its own: a project
    // either hands Atomaton its commands or hands it a workflow.
    for (const [section, fallback] of [
      ["checks", DEFAULT_CI_WORKFLOW],
      ["deploy", DEFAULT_CD_WORKFLOW],
    ] as const) {
      const named = isRecord(config[section]) ? (config[section] as Record<string, unknown>).your_workflow : undefined;
      const configured = typeof named === "string" ? named.trim() : "";
      const effective = configured || fallback;
      if (!present.has(effective)) {
        problems.push(
          `\`${section}.your_workflow\` resolves to '${effective}', which is not a file in .github/workflows/. ` +
            (configured ? "Check the name." : "The shipped default is missing from this repository."),
        );
      }
    }
  }

  // ── labels ───────────────────────────────────────────────────────────────
  //
  // A label configured as "" is applied as "" and matched as "", so a filter on it
  // finds nothing and the count that gates a parent's dispatch never reaches zero.
  // They live under `chain`, with the rest of the vocabulary one run leaves for
  // the next to read.
  const chain = isRecord(config.chain) ? config.chain : {};
  if (isRecord(chain.labels)) {
    for (const [key, value] of Object.entries(chain.labels)) {
      if (typeof value !== "string" || value.trim() === "") {
        problems.push(`\`chain.labels.${key}\` must be a non-empty label name.`);
      }
    }
  }

  return problems;
}
