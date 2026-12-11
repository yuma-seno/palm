/**
 * effective-tools.ts — the tool sets that are a promise, written out as SETS rather
 * than as the patterns that are supposed to produce them.
 *
 * ## What `files_readonly` rests on, and what nothing else checks
 *
 * `files_readonly` is the same program as `files`, started `--mode readonly`: one
 * `mcp/files.ts`, which in that mode offers `read, grep, glob, list` and does not have
 * `edit` or `write` in it at all. `files-guard.ts` counts search misses and stops
 * nothing, so the mode is the whole of it — and it is the program's own answer rather
 * than a list beside it, which is what it used to be. A `tool_allowlist` in the entry
 * was a statement about the registry, kept in step with the program by whoever edited
 * either; one line written wrong left a server described as changing nothing that could
 * change a file, and nothing reported it.
 *
 * Two ways a promise like this can stop holding, and neither leaves a dead pattern
 * behind, so neither is visible to the check that looks for one:
 *
 *   1. **The narrowing stops being applied at registration.** Not measured -- said
 *      plainly, because this file is read as a record of what went wrong. atoma filters
 *      the advertised set per CONFIG, not by name (`McpRegistry::from_configs` walks
 *      `configs.iter().zip(offered)` and asks `access_denial_reason` with that config's
 *      own hooks), so the one measured defect of this shape did NOT widen any server:
 *      `unprefixed: true` broke `"read".split("__")` at CALL time, silently skipping
 *      that server's hooks there, while the advertised set stayed right. This phase
 *      would have been green throughout it, and is blind to that class by construction,
 *      since it calls no tool. What it holds is the registration filter, which nothing
 *      else here holds — and that filter is what `atomaton_env` still rests on, so the
 *      case is not history.
 *   2. **A tool is dropped.** A tool deleted from the program narrows the server: one
 *      tool the agent was handed is gone, and only a comparison written over full sets
 *      reports the missing side of it. `edit` or `write` appearing in the advertised set
 *      is the same comparison in the other direction, and it is the direction a guard
 *      failing open takes.
 *
 * A check that reads configuration cannot see either. Only the set of tools the agent is
 * actually handed can, which is why what is written below is that set.
 *
 * ## Why these names are typed out rather than read from the configuration
 *
 * Deriving the expectation from the entry it is checking is the obvious saving and it
 * destroys the check: case 2 above edits that entry, so the expectation would move with
 * the defect and the comparison would pass. For `files_readonly` the entry now says
 * `--mode readonly` and the set lives in the program, so a table read out of the
 * configuration could not state the set at all — which is the same point arriving one
 * step earlier. The expectation has to be a second, independent statement of the same
 * promise, which is exactly what makes it fail when the first one changes. Two spellings
 * that must agree is the mechanism, not a duplication to remove.
 *
 * ## Whose promise this is, and where it is held
 *
 * Atomaton's own. The table says what Atomaton ships, and a project that overrides one
 * of these servers in its `config.yaml` until it advertises something else is making a
 * different promise.
 *
 * Where the check runs comes in two shapes, by whose tree is changing. For an adopter,
 * `check-live-tools.ts` runs on their pull requests: their `.github/` is the thing being
 * edited, and `tools-file.ts` documents narrowing a shipped server — an allowlist, or a
 * `files` entry moved to `--mode readonly` — as a feature, so the check fails the change
 * that made it. For Atomaton, the comparison is the live one in the release script,
 * before anything publishes: the static item-for-item check beside it was dropped as
 * state-freezing (issue #737) -- it built its expectation from a second table, so every
 * allowlist edit was a second edit teaching the table. What that costs is where a widened
 * server is found: at the release, not at the pull request.
 *
 * Gating the expectation on the configuration is no fix, on either side: a comparison
 * that derives its expectation from what it compares agrees with whatever that has
 * become, and the dropped-tool case disappears with it.
 */

/**
 * The tools the core adds itself, so they are not read back as a server's.
 *
 * Two spellings hold the same tool. The prefix `atoma_builtin__` was the namespace
 * every built-in carried; the current core names its built-ins bare — `load_skill`
 * — because a name a model has to be taught to decorate is a name it calls wrong
 * (six all-time failed calls were exactly that guess). Runs against an atoma that
 * has not shipped the rename still advertise the prefixed spelling, so both are
 * recognized here. The bare list stays exact rather than endswith: the core refuses
 * an external server carrying the bare name at construction, so a bare `load_skill`
 * in an advertised set can only be the core's own.
 *
 * Filtered out before comparing, because nothing in this repository's configuration
 * decides whether they are there: they arrive with the binary, and a check that
 * listed them would fail on an atoma upgrade that had broken nothing. What is being
 * asserted is what the SERVER contributes.
 */
export const CORE_TOOL_PREFIX = "atoma_builtin__";

/** The built-ins whose names the current core spells without a namespace. */
export const CORE_TOOLS: readonly string[] = ["load_skill"];

/** A server whose advertised tools are fixed, and the reason they are. */
export interface ExactToolSet {
  /** The server as `tools/defaults.yaml` names it. */
  readonly server: string;
  /** Every tool it may advertise, and no others. Names as the agent sees them. */
  readonly tools: readonly string[];
  /** What is lost if this stops being true. Printed with a failure. */
  readonly promise: string;
}

/**
 * Every server this repository makes a fixed promise about.
 *
 * Two, and not more by accident: a server belongs here when its whole purpose is what
 * it does NOT offer. `files` is absent because its six tools are its feature, and
 * `github`, `web`, `search` and `atomaton` are absent because a tool added to one of
 * them is a capability rather than a hole.
 */
export const EXACT_TOOL_SETS: readonly ExactToolSet[] = [
  {
    server: "files_readonly",
    // `mcp/files.ts --mode readwrite` offers `read, grep, glob, edit, write, list`; in
    // `--mode readonly` it offers these four and does not have the two that write. So
    // `edit` or `write` appearing here is the mode having stopped deciding, whatever
    // the reason.
    tools: ["read", "grep", "glob", "list"],
    promise:
      "files_readonly is the same program as files, started `--mode readonly`, and that mode is the " +
      "only thing keeping edit and write away from the agents that must not change the tree — the " +
      "reviewer.",
  },
  {
    server: "atomaton_env",
    // `mcp/atomaton.ts` also offers `launch_sub_agent`. Withholding it is what
    // keeps an engineer from dispatching another agent; `request_close_issue`
    // stays, because concluding the issue it is working on is an engineer's own
    // post-merge outcome.
    tools: ["reload_environment", "request_close_issue"],
    promise:
      "atomaton_env is the atomaton server with `launch_sub_agent` withheld, so an engineer can rebuild " +
      "its environment, conclude its own issue, and cannot dispatch another agent.",
  },
];

/** What a server advertised that it should not have, and what it did not advertise. */
export interface ToolSetMismatch {
  readonly server: string;
  /** Advertised and not expected — the direction a guard failing open takes. */
  readonly unexpected: readonly string[];
  /** Expected and not advertised — a server that has lost a tool, or has not started. */
  readonly missing: readonly string[];
}

/**
 * The tools a server contributed, with the core's own removed.
 *
 * Takes what the agent was handed for a definition naming ONE server, which is why it
 * can be a filter rather than an attribution: with one server in the definition every
 * remaining name is that server's. Keying on `server__` instead would read an
 * `unprefixed` server's six tools as zero — the shape `probes/tool-servers.ts` was
 * caught by once already.
 */
export function serverContributed(advertised: readonly string[]): string[] {
  return advertised.filter(
    (name) => !name.startsWith(CORE_TOOL_PREFIX) && !CORE_TOOLS.includes(name),
  );
}

/**
 * Hold one server's advertised tools to its set, exactly.
 *
 * Both directions, and the less obvious one earns its place: a `missing` tool is how
 * a server that came up empty, or one whose allowlist has gone from narrowing to
 * forbidding, becomes a failure rather than a pass over an empty list. An expectation
 * that only refused extras would be satisfied by a server offering nothing.
 */
export function compareToolSet(expected: ExactToolSet, advertised: readonly string[]): ToolSetMismatch | undefined {
  const seen = new Set(serverContributed(advertised));
  const allowed = new Set(expected.tools);
  const unexpected = [...seen].filter((name) => !allowed.has(name)).sort();
  const missing = expected.tools.filter((name) => !seen.has(name));
  if (unexpected.length === 0 && missing.length === 0) return undefined;
  return { server: expected.server, unexpected, missing };
}

/** One line a person can act on, naming what changed and what it costs. */
export function describeMismatch(expected: ExactToolSet, mismatch: ToolSetMismatch): string {
  const parts: string[] = [];
  if (mismatch.unexpected.length > 0) {
    parts.push(`advertises ${mismatch.unexpected.join(", ")}, which it must not`);
  }
  if (mismatch.missing.length > 0) {
    parts.push(`does not advertise ${mismatch.missing.join(", ")}, which it must`);
  }
  return (
    `${expected.server} ${parts.join("; and ")}. Expected exactly {${expected.tools.join(", ")}}. ` +
    expected.promise
  );
}
