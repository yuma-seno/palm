/**
 * declared-config.ts — `AtomatonConfig`, the shape of `.github/atomaton/config.yaml`,
 * the closed sets of values its keys accept, and the `ConfigDeclaration` a release
 * carries so a validator of another version can judge the same file.
 *
 * The definition and nothing else: `adapters/runner/config.ts` reads the file, and
 * `domain/delivery/deliverable-integrity.ts` holds the runtime key tree a pull request
 * is validated against and builds the declaration from it.
 *
 * A closed set of values is one runtime list here, with the type derived from it
 * (`NEW_RELEASE_MODES`, `NEW_RELEASE_SCOPES`, `MERGE_POLICIES`, `CHAIN_LABELS`). The
 * list is what a reader checks a value against; a type written on its own has no such
 * counterpart, and the two drift with nothing to notice.
 */

/**
 * The three modes `update.on_new_release` accepts.
 *
 * One list, so the interface, the runtime schema's check and the reader cannot
 * disagree about what a mode is called. Written in the child's own words
 * deliberately: `pr-agent` is a mode, and the agent's name is not part of it --
 * naming one is `agents.on_update_conflict`'s job, the same way
 * `agents.on_config_finding` names the agent for a config finding.
 */
export const NEW_RELEASE_MODES = ["issue", "pr", "pr-agent"] as const;

/** One of [`NEW_RELEASE_MODES`]. */
export type NewReleaseMode = (typeof NEW_RELEASE_MODES)[number];

/**
 * Whether a value read out of YAML is one of the modes.
 *
 * Both ends ask this of the same list: `configProblems` reports a value that is not
 * a mode, and the reader falls back to the default rather than acting on one it does
 * not understand. A type predicate rather than a cast at each call site, because the
 * narrowing is the point.
 */
export function isNewReleaseMode(value: unknown): value is NewReleaseMode {
  return typeof value === "string" && (NEW_RELEASE_MODES as readonly string[]).includes(value);
}

/**
 * The two scopes `update.detection_scope` accepts.
 *
 * `all` is every release newer than the tree's own, which is what every adoption
 * noticed before this key existed. `marked` is only the releases whose own notes
 * carry the adoption mark.
 *
 * Not a version-bump width, deliberately. patch/minor says what the change is
 * compatible with and nothing about whether it matters: a patch can close a
 * vulnerability and a minor can be a feature nobody is waiting for. Whether a
 * release is worth interrupting every adopter for is the release's claim to make.
 */
export const NEW_RELEASE_SCOPES = ["all", "marked"] as const;

/** One of [`NEW_RELEASE_SCOPES`]. */
export type NewReleaseScope = (typeof NEW_RELEASE_SCOPES)[number];

/** Whether a value read out of YAML is one of the scopes. Same both-ends rule as [`isNewReleaseMode`]. */
export function isNewReleaseScope(value: unknown): value is NewReleaseScope {
  return typeof value === "string" && (NEW_RELEASE_SCOPES as readonly string[]).includes(value);
}

/**
 * The two policies `merge.policy` accepts.
 *
 * `auto` is a tool merging into the base branch when nothing else objects; `manual` is
 * a person, always. `auto` is written first because the first entry is the default,
 * and it is what an unset key means.
 *
 * A closed set rather than a free string, for the reason [`NEW_RELEASE_MODES`] gives:
 * the reader and the pull request's own check ask the same list, so they cannot
 * disagree about what a policy is called.
 */
export const MERGE_POLICIES = ["auto", "manual"] as const;

/** One of [`MERGE_POLICIES`]. */
export type MergePolicy = (typeof MERGE_POLICIES)[number];

/** Whether a value read out of YAML is one of the policies. Same both-ends rule as [`isNewReleaseMode`]. */
export function isMergePolicy(value: unknown): value is MergePolicy {
  return typeof value === "string" && (MERGE_POLICIES as readonly string[]).includes(value);
}

/**
 * The two values `patrol.mode` accepts.
 *
 * `on` is written first because the first entry is the default, and it is what an unset
 * key means: the patrol exists to catch a turn nobody is taking up, and a repository
 * that has to opt in to being rescued is a repository that discovers the setting by
 * losing a day to a stalled chain.
 *
 * `off` is for a project that does not want the machinery starting runs on its own. The
 * scheduled workflow is not removed by it — the workflow file is Atomaton's, and a
 * project deleting it would be editing the delivered tree — so the switch has to be a
 * value the run reads on its way in, and a file it cannot remove.
 *
 * Strings rather than booleans, like every other closed set here: `on` and `off` are
 * what the rest of the file's switches say (`agents.on_agent_issue`), and a YAML
 * `on:`/`off:` written bare is a boolean in YAML 1.1 while `config.yaml` is read as
 * YAML 1.2 — a value whose meaning depends on the parser is the one thing a switch
 * must not be.
 */
export const PATROL_MODES = ["on", "off"] as const;

/** One of [`PATROL_MODES`]. */
export type PatrolMode = (typeof PATROL_MODES)[number];

/** Whether a value read out of YAML is one of the modes. Same both-ends rule as [`isNewReleaseMode`]. */
export function isPatrolMode(value: unknown): value is PatrolMode {
  return typeof value === "string" && (PATROL_MODES as readonly string[]).includes(value);
}

/** The value that means "do not start anything on your own". Read by name where it is compared. */
export const PATROL_OFF: PatrolMode = "off";

/**
 * The four `chain.labels` entries the machinery reads by name.
 *
 * One list, read by the interface, by `CONFIG_SCHEMA` in
 * `domain/delivery/deliverable-integrity.ts`, and by `DEFAULT_LABELS` in
 * `adapters/runner/config.ts`, whose keys are [`ChainLabelName`] and so cannot be a
 * different set. `labels` also carries an index signature — a project may name labels
 * of its own — and an index signature makes `keyof` `string`, so no mapped type can
 * enumerate these four. All three read this list instead, which is the only way they
 * can be spelled the same.
 */
export const CHAIN_LABELS = ["in_progress", "waiting_for_person", "sub_issue", "launched"] as const;

/** One of [`CHAIN_LABELS`]. */
export type ChainLabelName = (typeof CHAIN_LABELS)[number];

/**
 * `.github/atomaton/config.yaml`, as the readers in `adapters/runner/config.ts` see it.
 *
 * Grouped by who consumes the value. Every field is optional because a project
 * that declares nothing still runs -- the readers carry the defaults, in one place
 * each, so two callers cannot disagree about what an absent setting means.
 *
 * The reasons are in `docs/` rather than here, one entry per key, indexed by
 * `docs/config/reference.md`. They used to be in both, and a reason written twice
 * is a reason that will disagree with itself.
 */
export interface AtomatonConfig {
  /** Where work branches from and merges back to. Empty means the default branch. */
  base_branch?: string;

  /** What has to be installed before checks, deployments and agent runs. */
  environment?: {
    setup_commands?: string[];
    /** Bounds environment rebuilds. The refusal goes to the agent, which carries on. */
    max_reloads?: unknown;
  };

  /**
   * How a change is verified: one list of checks, or a workflow of your own.
   * Declaring both is a configuration error.
   *
   * Every check runs commands read from the DEFAULT BRANCH, against the pull request's
   * tree. So an entry may name its own `secrets` — a pull request cannot add a check,
   * rename one, or widen one, because the list it could edit is not the list that runs.
   */
  checks?: {
    /**
     * The checks, each entry its own job.
     *
     * Validated by `resolveChecks`, which owns what a malformed entry means, what a
     * duplicate name means, and which names an entry may not use because its job
     * environment already holds them.
     */
    jobs?: unknown;
    your_workflow?: string;
  };

  /**
   * How a merged change ships: one list per event that ships it, or a workflow of
   * your own. Declaring both is a configuration error.
   *
   * Three lists rather than one with an `on:` key, because the entries are not the
   * same shape — a merge deployment is selected by branch and a tag deployment by
   * tag pattern. `resolveDeployJobs` owns their interior, including which of
   * `branches:` and `tags:` each list has; see `domain/delivery/deploy-jobs.ts` for why the
   * combination nobody should write has no spelling.
   */
  deploy?: {
    /** Deploys when a change lands on a branch. Naming none means the default branch. */
    on_merge?: unknown;
    /** Deploys when a matching tag is pushed. */
    on_tag?: unknown;
    /** Deploys only when someone dispatches the workflow. */
    on_demand?: unknown;
    your_workflow?: string;
  };

  /** When a person, not an agent, performs the merge. Any member firing is enough. */
  merge?: {
    /** `auto` (default) or `manual`. An unset key means `auto`. */
    policy?: MergePolicy;
    governed_paths?: string[];
    /** Validated by `resolveMergeGates`, which owns what a malformed one means. */
    gates?: unknown;
  };

  /**
   * What the machinery does when it notices a newer release of the template.
   *
   * `issue` is the notice and nothing else: a person decides when to take the
   * release, with `!upgrade` or the Actions button. `pr` takes it as soon as it is
   * noticed -- the update applies the plan, opens its pull request, and merges it
   * itself when nothing collided. `pr-agent` is `pr` plus an agent on the pull
   * request when it stops on a conflict.
   *
   * A mode is a policy for the COLLISION, not a property of how the update was
   * started: `pr-agent` on a repository where a person typed `!upgrade` still starts
   * the agent if that run stops on a conflict, and `issue` starts none however the
   * run was started. `plan.kept` is not a collision -- the plan declined to decide,
   * and a person decides -- so no mode starts an agent for it.
   */
  update?: {
    /**
     * `issue` (default), `pr` or `pr-agent`. An unset key means `issue`, and any
     * other value is a configuration problem rather than a mode.
     */
    on_new_release?: NewReleaseMode;

    /**
     * Which newer releases are noticed at all: `all` (default) or `marked`.
     *
     * `marked` narrows the comparison to releases whose notes carry the adoption
     * mark, so a project that only wants the releases the template flagged as
     * important can say so. An unset key means `all`, which is what every adoption
     * noticed before this key existed.
     */
    detection_scope?: NewReleaseScope;
  };

  /** When a chain of runs stops and asks a person. */
  chain?: {
    after_runs_without_change?: unknown;
    /**
     * State one run leaves for the next, not presentation.
     *
     * The four named entries are [`CHAIN_LABELS`]; the index signature beside them
     * is a project's own labels, and it is also what stops a mapped type from
     * enumerating the four.
     */
    labels?: { [K in ChainLabelName]?: string } & { [key: string]: string | undefined };
  };

  /**
   * The scheduled pass that finds a turn nobody is taking up, and starts it.
   *
   * `on` (default) or `off`. See `docs/work/reference.md` for what the pass looks at
   * and what it leaves alone; this is the switch, and the only thing a project decides
   * about it.
   */
  patrol?: {
    /**
     * `on` (default) or `off`. An unset key means `on`, and any other value is a
     * configuration problem rather than a mode.
     */
    mode?: PatrolMode;
  };

  /**
   * The agents a workflow starts when no issue or pull request can name one.
   *
   * ## Why this exists, and what does not belong in it
   *
   * Almost every run is started by something that already knows who it wants: a
   * person types `/<agent>`, an agent writes a handoff, a pull request carries the
   * agent that opened it, a parent issue carries the agent that was working on it.
   * Those are resolved from the thread at run time, and naming one here would be a
   * second answer to a question the thread already answers -- the kind that goes
   * stale the moment somebody renames an agent.
   *
   * What is left is the handful of runs with no thread to read: a workflow that
   * reacts to a condition rather than to a request. `on_config_finding` is one --
   * `atoma` reports a defect in the tools file it was handed as an
   * `ATOMA_CONFIG_FINDING` line and carries on, and something has to open an issue
   * about it and put an agent on that issue. `on_agent_issue` is the other: an issue
   * an agent files with `create_root_issue` carries no request, because the machinery
   * created it with the token whose own events GitHub does not deliver.
   *
   * ## Required, or required when its mode is on
   *
   * The keys a workflow always starts have no default: a default would be this file
   * naming an agent, which is the hardcoding this section exists to remove -- and a
   * project that renamed its engineer would get a run for an agent that does not
   * exist. `configProblems` reports a missing key, so the pull request that would
   * ship it fails its check instead of the run failing later.
   *
   * `on_update_conflict` is required only when `update.on_new_release` is
   * `pr-agent`: that setting is the repository asking for a run on a collision, and
   * nothing else needs a name until it is set.
   */
  agents?: {
    /** The agent to start on an issue opened for an `ATOMA_CONFIG_FINDING`. */
    on_config_finding?: string;
    /**
     * The agent to start on a root issue an agent filed with `create_root_issue`, or
     * `off` to file the issue and start nobody.
     *
     * Required, and the one key in this section whose value is not only a name: the
     * machinery filing an issue is a report nobody asked to be acted on, and a project
     * that wants to triage those itself says `off` rather than leaving the key out.
     * `configProblems` refuses an absent key, an empty value and anything that is
     * neither `off` nor a name with a definition behind it.
     */
    on_agent_issue?: string;
    /**
     * The agent to start on an update pull request that stopped on a conflict.
     *
     * Required only when `update.on_new_release` is `pr-agent` -- the mode is the
     * repository saying a run should take the collision, and this names which one.
     * `configProblems` reports the pair when the mode is set and this is not.
     *
     * No default, for the reason above: a default would be this file naming an
     * agent, and only the project knows what its engineer is called.
     */
    on_update_conflict?: string;
  };

  /**
   * What an agent can reach beyond what Atomaton ships, and under what extra watch.
   *
   * Additive. The eight servers a run starts with and the hooks that watch all of
   * them are in `domain/machinery/shipped-servers.ts`, not here: deleting one breaks a run, and
   * the file this interface describes is the one an adopter is told is theirs. See
   * that module for the line -- hide what breaks when edited wrong, show what
   * degrades.
   *
   * `servers` is passed through to the core's own tools-file format verbatim, so a
   * key the core gains works here the day it ships. A name Atomaton ships is overridden
   * field by field; a name it does not is added. `settings` is the one key this
   * project reserves inside a server entry: the generator strips it, and the server
   * reads it back through `adapters/runner/config.ts`.
   */
  tools?: {
    secrets?: string[];
    /**
     * Hooks appended to the machinery's, per hook key.
     *
     * A string or a list of them. Both reach the core, which has accepted both since
     * v0.1.33 -- its `Hooks` always held a list and only the tools file's shape was
     * singular, which left a delivery shipping a required hook with no way to let a
     * project add one beside it.
     */
    watch?: Record<string, string | string[]>;
    // Not enumerated, and `settings` is not either: the runtime schema passes every
    // key inside a server entry through, so naming them here would make the two
    // disagree about what a known key is -- which a contract test catches, and which
    // would otherwise surface as an adopter's valid config being refused.
    servers?: Record<string, Record<string, unknown>>;
    /**
     * Packages a server of YOUR OWN needs, installed before a run.
     *
     * The shipped servers name theirs in the deliverable, beside their own
     * declarations, because they are not a project's decision. This is the other
     * half: a server you added under `servers` that is started by a binary, or that
     * imports something the bundle cannot carry.
     *
     * Both lists are installed as one set, and both are hashed into the cache key.
     */
    packages?: { npm?: string[]; bun?: string[]; pip?: string[] };
  };
}

/**
 * One level of the key tree a declaration carries: the recognised names, or `null` for
 * a value whose interior config.yaml does not describe.
 *
 * `null` is not "anything goes" — it is "the key is recognised and something else
 * decides what may be in it". `merge.gates` and `deploy.on_merge` are both `null` here
 * and both validated by their own resolver.
 */
export interface ConfigSection {
  /** Keys recognised by name. */
  readonly children?: Readonly<Record<string, ConfigSection | null>>;
  /**
   * Present when any name is legal at this level, and the shape each one takes.
   *
   * `chain.labels` is the case that needs it: four names with meanings, and an index
   * signature for a project's own.
   */
  readonly anyName?: ConfigSection | null;
}

/**
 * A level whose names the compiler cannot enumerate.
 *
 * Two things make one: `Record<string, …>`, whose keys are `string` rather than a list
 * a mapped type can walk, and `chain.labels`, whose index signature puts a project's
 * own names beside the four that mean something. What may be inside them is written by
 * hand rather than derived, so each carries a comment saying what it holds.
 */
interface ArbitraryNames extends ConfigSection {
  readonly anyName: ConfigSection | null;
}

/**
 * One value of [`AtomatonConfig`], as the declaration's key tree describes it.
 *
 * A scalar, a list, and a value only passed through (`checks.jobs` is `unknown`) are
 * all `null`: the key is recognised, and something else decides what may be in it. An
 * object becomes a level of named children, each child derived the same way from its
 * own type. An index signature becomes [`ArbitraryNames`].
 *
 * `unknown` is asked about first, because `NonNullable<unknown>` is `{}` and the object
 * test below would otherwise read it as a level with no keys.
 */
export type SectionFor<T> = unknown extends T
  ? null
  : NonNullable<T> extends readonly unknown[]
    ? null
    : NonNullable<T> extends object
      ? string extends keyof NonNullable<T>
        ? ArbitraryNames
        : { readonly children: { readonly [K in keyof NonNullable<T>]-?: SectionFor<NonNullable<T>[K]> } }
      : null;

/**
 * The declaration's key tree, derived from [`AtomatonConfig`]'s.
 *
 * This is what makes the tree in `CONFIG_SCHEMA` a mirror the compiler holds rather
 * than one somebody has to keep in step: it is annotated with this, so a key renamed in
 * the interface and not in the tree fails `bun run typecheck` instead of becoming a
 * typo reported to an adopter for a setting the code reads.
 */
export type ConfigSchema = {
  readonly children: { readonly [K in keyof AtomatonConfig]-?: SectionFor<AtomatonConfig[K]> };
};

/** One closed set of values, and the word a message calls one of them. */
export interface ConfigValueRule {
  /** The dotted path the value sits at, e.g. `patrol.mode`. */
  readonly path: string;
  /** Every value the path accepts. The first is what an absent key means. */
  readonly values: readonly string[];
  /** What one of them is called in a message: `mode`, `scope`, `policy`. */
  readonly noun: string;
}

/**
 * A key in `agents` every config must set, and the one value it may take instead of an
 * agent's name.
 *
 * One list, read by the check, so a key added here is reported with the same sentence
 * as the others. Each names a workflow that reacts to a condition rather than to a
 * request, which is why it has no thread to read a name from — see
 * `AtomatonConfig.agents`.
 */
export interface RequiredAgentKey {
  readonly key: string;
  /** A value that may be written instead of a name, when the key offers one. */
  readonly also?: string;
}

/** A section that is a list of Atomaton's or a workflow of the project's, never both. */
export interface AlternativeSection {
  /** The section: `checks` or `deploy`. */
  readonly section: string;
  /** The lists inside it, each of which is an alternative to `your_workflow`. */
  readonly lists: readonly string[];
}

/**
 * The keys one level of an entry accepts, for the levels a resolver reads.
 *
 * The interior of `checks.jobs` and `deploy.on_*` is one entry per list item, and
 * `merge.gates` has two levels of its own. A key added to any of them is a key a newer
 * release accepts and an older resolver would report as a typo, so which keys a level
 * accepts is part of what a version declares.
 */
export interface EntryKeySets {
  readonly checks: readonly string[];
  /** By the key of the list in `deploy`: `on_merge`, `on_tag`, `on_demand`. */
  readonly deploy: Readonly<Record<string, readonly string[]>>;
  readonly gates: { readonly gate: readonly string[]; readonly when: readonly string[] };
}

/**
 * Every rule that can differ between releases, as data.
 *
 * ## Why this exists
 *
 * A pull request's `config.yaml` is judged by the validator on the DEFAULT BRANCH, and
 * an update pull request's tree is a NEWER release than that validator. Judged by the
 * older release's rules, a key the newer release added is "not a setting Atomaton
 * reads", so the update pull request cannot get the check its own merge requires. That
 * is the defect this type answers: the rules that can differ are named here as values,
 * and the newer release ships its own.
 *
 * ## What it is not
 *
 * Not a second validator, and not a way for a tree to declare itself valid. It is
 * produced by the release's own source (`configDeclaration`), and a validator judging
 * another version reads it from THAT VERSION'S release asset — never from the tree under
 * review, whose own claim is only which version it is. The judging code and the
 * permission to judge stay on the default branch.
 *
 * What it carries is the VOCABULARY: which key paths exist, which values each closed
 * set accepts, which keys are required, which lists exclude one another, and which keys
 * the entry-level resolvers accept. What a name MEANS — that a job needs commands, that
 * a pattern cannot have a wildcard in the middle — stays in the judging code, because a
 * rule about a value's form is not something a release adds without the code that reads
 * it.
 */
export interface ConfigDeclaration {
  /**
   * The release these rules belong to, as its tag names it.
   *
   * Present in the file a release ships, where it is what binds the rules to the tag
   * they were downloaded by. Absent from the one this code derives for itself: a source
   * tree is not a release, and judging a config never needs to name one.
   */
  readonly version?: string;
  /** Every key path, with `*` for a level where any name is legal. */
  readonly schema: ConfigSection;
  readonly values: readonly ConfigValueRule[];
  readonly requiredAgents: readonly RequiredAgentKey[];
  readonly alternatives: readonly AlternativeSection[];
  readonly entryKeys: EntryKeySets;
}

/** Whether a parsed document is a mapping. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * A key tree, or null when the value is not one.
 *
 * A node is an object with `children`, `anyName`, or both; a child is a node or `null`
 * for a leaf. Anything else — a string where a level should be, a name this type does
 * not know — is refused rather than half-read, because the tree decides which keys are
 * typos and a malformed one would either accept everything or reject valid keys.
 */
function sectionFrom(value: unknown): ConfigSection | null | undefined {
  if (value === null) return null;
  if (!isRecord(value)) return undefined;
  const section: { children?: Record<string, ConfigSection | null>; anyName?: ConfigSection | null } = {};
  for (const [name, child] of Object.entries(value)) {
    if (name === "children") {
      if (!isRecord(child)) return undefined;
      const children: Record<string, ConfigSection | null> = {};
      for (const [key, node] of Object.entries(child)) {
        const parsed = sectionFrom(node);
        if (parsed === undefined) return undefined;
        children[key] = parsed;
      }
      section.children = children;
    } else if (name === "anyName") {
      const parsed = sectionFrom(child);
      if (parsed === undefined) return undefined;
      section.anyName = parsed;
    } else {
      return undefined;
    }
  }
  return section.children === undefined && section.anyName === undefined ? undefined : section;
}

function strings(value: unknown): string[] | null {
  return Array.isArray(value) && value.every((entry) => typeof entry === "string") ? (value as string[]) : null;
}

/**
 * A declaration read out of a release, or null when it is not one.
 *
 * A validator in an older release reads a NEWER release's declaration — data from
 * outside its own source, so every field is checked before anything walks it. Null
 * means "this cannot be trusted", and the caller answers that with "could not check"
 * rather than with a verdict about the tree.
 */
export function readConfigDeclaration(value: unknown): ConfigDeclaration | null {
  if (!isRecord(value)) return null;
  const { version, schema, values, requiredAgents, alternatives, entryKeys } = value;
  if (version !== undefined && (typeof version !== "string" || version.trim() === "")) return null;

  const tree = sectionFrom(schema);
  if (tree === undefined || tree === null) return null;

  if (!Array.isArray(values)) return null;
  const valueRules: ConfigValueRule[] = [];
  for (const rule of values) {
    if (!isRecord(rule)) return null;
    const allowed = strings(rule.values);
    if (typeof rule.path !== "string" || typeof rule.noun !== "string" || allowed === null) return null;
    valueRules.push({ path: rule.path, values: allowed, noun: rule.noun });
  }

  if (!Array.isArray(requiredAgents)) return null;
  const required: RequiredAgentKey[] = [];
  for (const entry of requiredAgents) {
    if (!isRecord(entry) || typeof entry.key !== "string") return null;
    if (entry.also !== undefined && typeof entry.also !== "string") return null;
    required.push(entry.also === undefined ? { key: entry.key } : { key: entry.key, also: entry.also });
  }

  if (!Array.isArray(alternatives)) return null;
  const sections: AlternativeSection[] = [];
  for (const entry of alternatives) {
    if (!isRecord(entry) || typeof entry.section !== "string") return null;
    const lists = strings(entry.lists);
    if (lists === null) return null;
    sections.push({ section: entry.section, lists });
  }

  if (!isRecord(entryKeys)) return null;
  const checks = strings(entryKeys.checks);
  if (checks === null || !isRecord(entryKeys.deploy) || !isRecord(entryKeys.gates)) return null;
  const deploy: Record<string, readonly string[]> = {};
  for (const [key, list] of Object.entries(entryKeys.deploy)) {
    const keys = strings(list);
    if (keys === null) return null;
    deploy[key] = keys;
  }
  const gate = strings(entryKeys.gates.gate);
  const when = strings(entryKeys.gates.when);
  if (gate === null || when === null) return null;

  return {
    ...(version === undefined ? {} : { version }),
    schema: tree,
    values: valueRules,
    requiredAgents: required,
    alternatives: sections,
    entryKeys: { checks, deploy, gates: { gate, when } },
  };
}
