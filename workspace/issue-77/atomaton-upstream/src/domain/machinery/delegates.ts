/**
 * delegates.ts — the roster, and the folder shape it names.
 *
 * Pure, and separate from `mcp/delegate.ts` for the reason every other rule in
 * `domain/` is: the server cannot be asked what it would do with a roster without
 * being started, and what it would do is the part worth getting right. The server
 * reads files and this decides what they mean.
 *
 * ## The shape it names
 *
 *   <dir>/delegates.yaml      server name -> folder names, one tool per folder
 *   <dir>/<folder>/agent.md   the sub-run's definition
 *   <dir>/<folder>/tools.yaml the servers that sub-run is handed
 *
 * ## The subset rule, and where it is decided
 *
 * A sub-run's servers must be a subset of its caller's — an agent given a delegate must
 * not reach, one tool call later, a server it was never given. Two readers decide it and
 * `serversOutsideCaller` compares them: the caller's own `agent.md` (`requestedServersIn`)
 * against the folder's `tools.yaml` (`serverNamesOf`). `mcp/delegate.ts` refuses the call
 * when the answer is not empty, and refuses it too when it cannot tell what the caller
 * holds. The rule lives here rather than in the server because it is a statement about
 * two file contents, which is what this module is, and because a server cannot be asked
 * what it would do with two files without being started.
 *
 * A folder is the unit because its NAME is the tool name: `delegate/tools.yaml`
 * cannot disagree with `delegate/agent.md` about which delegate they describe,
 * where a `.tools.yaml` beside a `.md` had to be derived from it and could be
 * derived wrongly.
 *
 * ## What is fatal and what is not
 *
 * Fatal, because the symptom is otherwise a sub-run that does not start and a
 * report about a tool rather than about a file:
 *
 *   - the roster is unreadable, or is not a map of name to list
 *   - a server's entry is not a list of strings
 *   - a listed folder has no `agent.md`, or no `tools.yaml`
 *   - the two files name different servers
 *
 * Not fatal, and not even a warning: a folder that no server lists. A folder being
 * written, or one kept for reference, is an ordinary state — and a warning about it
 * would fire on every run of a project that has one.
 */
import { capText } from "../../shared/tool-output.ts";

/** One folder, resolved to the two files it must have. */
export interface DelegateDef {
  /** The folder name, which is the tool name. */
  readonly name: string;
  /** The server this definition belongs to, from the roster's key. */
  readonly server: string;
  /** Absolute path to `<folder>/agent.md`. */
  readonly agentFile: string;
  /** Absolute path to `<folder>/tools.yaml`. */
  readonly toolsFile: string;
}

/** What went wrong, as a sentence naming the file — or null when nothing did. */
export interface RosterProblem {
  readonly message: string;
}

export interface RosterResult {
  /** One entry per folder, in roster order with each server's list in its order. */
  readonly defs: readonly DelegateDef[];
  /** Non-empty means the server must refuse to start. */
  readonly problems: readonly string[];
}

/**
 * The server names in a tools file, whether it is the file as written or as
 * normalized.
 *
 * Both spellings of the reserved key are excluded, and that is the point of the
 * function rather than an accident: a tools file as a person writes it puts its hooks
 * under `watch`, and `readToolsFile` in `mcp/delegate.ts` renames that to `hooks` on
 * the way to the core. The two are compared against each other in `resolveRoster` —
 * a raw file against an `agent.md` — so excluding only the normalized name would read
 * a folder with hooks as declaring a server called `watch`.
 */
export function serverNamesOf(tools: unknown): string[] {
  if (!tools || typeof tools !== "object") return [];
  return Object.keys(tools as Record<string, unknown>).filter(
    (name) => name !== "hooks" && name !== "watch",
  );
}

/**
 * The servers an `agent.md` asks for, from its `mcp_servers` list.
 *
 * Walks the frontmatter block line by line rather than matching a list with one
 * regex: a pattern anchored on `mcp_servers:` followed by indented items also matches
 * every LATER indented line, so a definition with `knows_about:` under it would report
 * that field's values as servers. The walk stops at the first line that is not an
 * item, which is where the list ends and the next key begins.
 *
 * A deliberately small reader rather than a YAML parse of the whole file: the
 * frontmatter is `key: value` where the values that matter are scalars and one list,
 * and parsing the document would make a role prompt containing `---` an error about a
 * document rather than about this file. A list it cannot read produces an empty
 * answer, which disagrees with every non-empty tools file — a refusal rather than a
 * silent pass.
 */
export function requestedServersIn(agentText: string): string[] {
  const block = /^---\r?\n([\s\S]*?)\r?\n---/.exec(agentText);
  if (!block) return [];

  const lines = (block[1] ?? "").split(/\r?\n/);
  const at = lines.findIndex((line) => /^mcp_servers:\s*$/.test(line));
  if (at === -1) return [];

  const names: string[] = [];
  for (const line of lines.slice(at + 1)) {
    // Blank lines and comments are skipped rather than stopping the walk: every
    // shipped definition annotates its list, and the first annotation is usually the
    // one before the first name.
    if (/^\s*(#.*)?$/.test(line)) continue;
    // A run of `  - name` ends at the first line that is neither an item nor a
    // comment, which is where the next key begins.
    const item = /^\s+-\s*([^\s#]+)/.exec(line);
    if (!item) break;
    names.push(item[1] ?? "");
  }
  return names.filter(Boolean);
}

/**
 * The servers a sub-run would be handed that its caller does not hold.
 *
 * The rule is that a sub-run's servers are a subset of its caller's: an agent given a
 * delegate must not reach, one tool call later, a server it was never given. It used to
 * be kept by the configuration agreeing with itself — the reviewer holds
 * `files_readonly`, so the reviewer is given the delegate whose folders hold
 * `files_readonly` — and a configuration that agrees with itself today is one edit from
 * disagreeing tomorrow, with no reading of either file that says so.
 *
 * Both arguments are read rather than assumed: what the caller holds comes from its own
 * `agent.md` (`requestedServersIn`), and what the sub-run gets comes from the folder's
 * `tools.yaml` (`serverNamesOf`). The answer is in the sub-run's order, so the first
 * name in a refusal is the first server the folder would have started.
 *
 * Empty is the pass. There is no partial credit and no list of servers that are "fine
 * here": the rule is about the whole set.
 */
export function serversOutsideCaller(
  callerServers: readonly string[],
  subRunServers: readonly string[],
): string[] {
  const held = new Set(callerServers);
  return subRunServers.filter((name) => !held.has(name));
}

/**
 * Read the roster and resolve every folder it names.
 *
 * `read` and `exists` are passed in rather than imported so this is a pure function
 * of its inputs: the rules above are then testable without a directory on disk, and
 * the server supplies the real ones.
 */
export function resolveRoster(
  rosterPath: string,
  read: (path: string) => string,
  exists: (path: string) => boolean,
): RosterResult {
  const problems: string[] = [];
  const defs: DelegateDef[] = [];

  let parsed: unknown;
  try {
    parsed = Bun.YAML.parse(read(rosterPath));
  } catch (error) {
    return { defs, problems: [`${rosterPath} is not valid YAML: ${(error as Error).message}`] };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return {
      defs,
      problems: [`${rosterPath} must be a map of server name to the folders it offers.`],
    };
  }

  // The directory the roster is in, which is where the folders are. Taken from the
  // path rather than passed separately: the roster and what it names move together,
  // and a second argument would be a second thing to keep in step.
  const dir = rosterPath.replace(/[\\/][^\\/]*$/, "");

  for (const [server, value] of Object.entries(parsed as Record<string, unknown>)) {
    if (!Array.isArray(value) || value.some((name) => typeof name !== "string" || name.trim() === "")) {
      problems.push(`${rosterPath}: \`${server}\` must be a list of folder names.`);
      continue;
    }
    for (const raw of value as string[]) {
      const name = raw.trim();
      const agentFile = `${dir}/${name}/agent.md`;
      const toolsFile = `${dir}/${name}/tools.yaml`;

      if (!exists(agentFile) || !exists(toolsFile)) {
        problems.push(
          `${rosterPath} names \`${server}: ${name}\`, but ${!exists(agentFile) ? agentFile : toolsFile} ` +
            "does not exist. A delegate folder holds agent.md and tools.yaml.",
        );
        continue;
      }

      // The two files have to name the same servers. Atoma resolves the
      // definition's `mcp_servers` against the tools file it is handed, so a name
      // in one and not the other is a server that does not start — reported as a
      // tool that is missing rather than as a file that disagrees.
      //
      // Under `servers:`, not at the top level: a tools file's own keys are `watch`
      // and `servers`, and reading the top level would compare every definition
      // against the literal name `servers`.
      const requested = requestedServersIn(read(agentFile)).sort();
      const parsedTools = Bun.YAML.parse(read(toolsFile)) as { servers?: Record<string, unknown> };
      const declared = serverNamesOf(parsedTools?.servers).sort();
      if (requested.join(",") !== declared.join(",")) {
        problems.push(
          `${agentFile} asks for [${requested.join(", ")}] and ${toolsFile} declares ` +
            `[${declared.join(", ")}]. They must name the same servers.`,
        );
        continue;
      }

      defs.push({ name, server, agentFile, toolsFile });
    }
  }

  // Two servers offering one folder would be two tools of one name, which the core
  // refuses at registration with a message about the SERVER rather than about the
  // roster. Named here, where the list that caused it is.
  const seen = new Map<string, string>();
  for (const def of defs) {
    const previous = seen.get(def.name);
    if (previous) {
      problems.push(
        `${rosterPath}: \`${def.name}\` is offered by both \`${previous}\` and \`${def.server}\`, ` +
          "so two tools would carry one name. atoma refuses that at registration.",
      );
      continue;
    }
    seen.set(def.name, def.server);
  }

  return { defs, problems };
}

/**
 * What the sub-run's `--output json` envelope carries that a caller needs.
 *
 * Only the fields that decide what to say back. `response` is the report; the rest
 * describe an ending that produced none.
 */
export interface RunEnvelope {
  response?: string | null;
  finish_reason?: string | null;
  ended_because?: string;
  seconds?: number;
  iterations?: number;
}

/**
 * The text to hand a caller, from the sub-run's envelope and what it printed on
 * stderr.
 *
 * `response` is the delegate's report and is what the caller wants. It is `null` on
 * every ending that is not a completion — a time limit, a stop, a failure — and
 * there the envelope's own word for the ending is the honest answer, because the
 * delegate produced no report to return.
 *
 * `stderr` is appended when there is one, and it is the only place the cause of a
 * failure survives: the envelope says `failed` for a provider refusal, a missing
 * server and everything else, and a caller handed only the word cannot tell a task
 * that was too large from a tier that is not answering. The wrapper captures this
 * stream already; discarding it was what made a provider refusal read as a timeout.
 *
 * The advice is conditional on the ending it fits. `iterations` of zero means the
 * sub-run never reached a model, so nothing timed out and no prompt was measured —
 * pointing the caller at the task's size there is the mistake #178 recorded. An
 * exhausted free allowance is the one never-reached-a-model ending a paid delegate
 * can fix, so the advice names that case and its fallback; the stderr appended just
 * before it carries the cause verbatim, which is how the caller tells one from the
 * other (#459).
 */
export function reportFrom(envelope: RunEnvelope, stderr = "", exitCode?: number | null): string {
  const response = (envelope.response ?? "").trim();
  if (response) return response;
  const because = envelope.ended_because ?? "failed";
  const why = stderr.trim() ? ` It reported: ${capText(stderr.trim(), 2_000, "tail").text}` : "";
  const neverReachedAModel = (envelope.iterations ?? 0) === 0;
  const advice = neverReachedAModel
    ? " Nothing was returned to report. The sub-run never reached a model, so the task's size " +
      "is not the answer; if the error above names an exhausted free allowance, send the task " +
      "to one of the paid delegates in your tool list — otherwise do the work here."
    : " Nothing was returned to report. If the task needs longer than the sub-run's limit, " +
      "do the work here instead.";
  const status = exitCode === undefined || exitCode === null ? "" : ` (exit ${exitCode})`;
  return (
    `The delegate produced no report: the sub-run ended because of \`${because}\` ` +
    `after ${envelope.seconds ?? 0}s and ${envelope.iterations ?? 0} iteration(s)${status}.` +
    why +
    advice
  );
}

/**
 * ## The tool sets that are a promise
 *
 * A delegate's tools file decides what its sub-run can reach, and the read-only pair
 * makes its whole promise with `--mode readonly` — the program behind the server is
 * `mcp/files.ts`, the same program `files` runs, started so that the tools that write
 * are not there at all. What a sub-run is handed is therefore written out here server
 * by server, each with the tools its server offers, the way `effective-tools.ts` writes
 * out the shipped servers': not as the flags that are supposed to produce it.
 *
 * The same program appears twice under two names with two different sets, which is what
 * writing it out is for: `files` offers six tools and `files_readonly` four, and an
 * entry that said only "the files program" could not be checked for having passed the
 * mode.
 *
 * Three ways the set can change, each with something that notices:
 *
 *   - the mode in a tools file changes, or is left out — the program refuses to start
 *     without one, and `tests/contract/delegate-tool-sets.test.ts` holds the flag to the
 *     set the folder promises
 *   - a server's entry loses `unprefixed: true`, so every tool arrives as
 *     `server__tool` and a caller told "its own `grep`, `glob` and `read`" finds nothing
 *     by those names — held by the same test
 *   - the program behind a server renames or drops a tool, which the files read as
 *     unchanged configuration and the sub-run reads as a tool that is not there —
 *     `tests/contract/delegate-live-tools.test.ts` asks each running server what it
 *     offers, one launch per mode, and holds the answer to this table
 *
 * What is NOT held, and #737 dropped the comparison that only looked like it held it: a
 * reading tool deleted from a server leaves no flag behind, and the delegate tools files
 * are not among the servers `check-live-tools.ts` asks at release time. The live test
 * above runs on the pull request that would make that edit, which narrows the window
 * without closing it. What the loss looks like in a run is a sub-run that cannot reach
 * what its caller described.
 *
 * ## Whose promise this is
 *
 * Atomaton's, for the folders this repository ships. `delegates/` is the one
 * directory an adopter is told to edit, so a project that changes its own tools
 * files is making a different promise, and nothing here is a check on them.
 */

/** One server a delegate hands its sub-run, and what that server offers it. */
export interface DelegateServerTools {
  /** The server as the delegate's `tools.yaml` names it. */
  readonly server: string;
  /**
   * Everything the server offers the sub-run — after its mode, before anything a project
   * layers on top. For a `files` entry that is six names; for a `files_readonly` one,
   * four.
   */
  readonly provides: readonly string[];
}

/** One delegate's promise: the servers its sub-run is handed, and what is lost if they change. */
export interface DelegateToolSet {
  /** The folder under `delegates/`, whose name is also the tool the parent calls. */
  readonly delegate: string;
  /** The servers the sub-run is handed, each with what its program provides. */
  readonly servers: readonly DelegateServerTools[];
  /** What is lost if this stops being true. Printed with a failure. */
  readonly promise: string;
}

/**
 * What `mcp/files.ts` offers under `--mode readwrite` — every tool it has.
 *
 * Typed out because it is the program's own answer rather than a copy of a
 * configuration: a table derived from the tools files would agree with whatever they had
 * become. The live test holds this list to a running server.
 */
const FILES_PROGRAM_TOOLS: readonly string[] = ["read", "grep", "glob", "edit", "write", "list"];

/**
 * What the same program offers under `--mode readonly`: the four that read.
 *
 * A second list rather than `FILES_PROGRAM_TOOLS` minus the writers, because which four
 * is a promise and not a subtraction — a program that grew a seventh tool would still
 * offer four in this mode, and this is where a person says which four.
 */
const FILES_READONLY_PROGRAM_TOOLS: readonly string[] = ["read", "grep", "glob", "list"];

/** What `mcp/shell.ts` offers. */
const SHELL_PROGRAM_TOOLS: readonly string[] = ["bash"];

/** The four delegates this repository ships, each promising the tool set its sub-run must hold. */
export const EXACT_DELEGATE_TOOL_SETS: readonly DelegateToolSet[] = [
  {
    delegate: "delegate",
    servers: [
      { server: "files", provides: FILES_PROGRAM_TOOLS },
      { server: "shell", provides: SHELL_PROGRAM_TOOLS },
    ],
    promise:
      "The writing sub-run holds the whole file surface and a shell — the description its caller " +
      "chooses it by promises reading, searching and changing files and one command to answer a " +
      "question, and its caller commits whatever the sub-run changes.",
  },
  {
    delegate: "delegate_large",
    servers: [
      { server: "files", provides: FILES_PROGRAM_TOOLS },
      { server: "shell", provides: SHELL_PROGRAM_TOOLS },
    ],
    promise:
      "The paid writing sub-run holds the same surface as the free one: the tier is a property of " +
      "the model, not of the tools, and a task the free tier could not finish is not a smaller task.",
  },
  {
    delegate: "delegate_readonly",
    servers: [{ server: "files_readonly", provides: FILES_READONLY_PROGRAM_TOOLS }],
    promise:
      "The read-only sub-run holds the four reading tools and nothing that writes. The mode its " +
      "tools file passes is the whole of what makes the delegate safe to hand to an agent that " +
      "must not change the tree, and the tools arrive under their bare names because the " +
      'description promises its caller "its own `grep`, `glob` and `read`".',
  },
  {
    delegate: "delegate_readonly_large",
    servers: [{ server: "files_readonly", provides: FILES_READONLY_PROGRAM_TOOLS }],
    promise:
      "The paid read-only sub-run holds the same four reading tools as the free one, for the same " +
      "reason: nothing in this tier may write, whoever is paying for the reading.",
  },
];
