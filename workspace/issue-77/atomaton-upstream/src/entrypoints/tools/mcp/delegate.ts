#!/usr/bin/env bun
/**
 * delegate.ts — MCP server that runs one small piece of work in a sub-run of
 * `atoma` and returns what it found.
 *
 * ## What this is for
 *
 * An agent holding a large task often has a part of it that is cheaper to do
 * somewhere else: read a handful of files and say which one defines a symbol, run one
 * command and report its output, search a tree for a call site. Doing it in the
 * agent's own session means the reading, the searching and the dead ends all stay
 * in that session and are resent on every later inference. `delegate` does it
 * in a separate run whose transcript is thrown away, and hands back one paragraph.
 *
 * ## What it is not
 *
 * It is not a second agent. There is no session, nothing resumes it, and it cannot
 * hand work on: the sub-run is given `files` and `shell` and nothing else, so it
 * cannot reach GitHub, cannot dispatch, and cannot delegate again. See
 * `content/agent-definitions/delegate.md` for the role prompt it is started with.
 *
 * ## Why MCP rather than the shell
 *
 * `atoma` is a CLI binary and it is already on the agent's PATH — the runner puts
 * it at `/usr/local/bin/atoma` and `shell-guard` does not block it. Wrapping it
 * here is the "everything through MCP" rule: the agent calls a named tool with a
 * described argument rather than composing an argv it has to get right, and the
 * confinement (which servers the sub-run gets, which credentials it holds) is
 * decided here rather than by whatever the agent typed.
 *
 * ## The credentials, which are the hard part
 *
 * This process holds the provider keys, because a tool server receives a
 * credential only through its `env:` block in `tools/defaults.yaml`. It hardens
 * itself at startup for that reason — see `../lib/harden.ts`.
 *
 * The sub-run is handed the keys through `--credentials-file`, NOT through the
 * environment, and the environment it is spawned with has every credential name
 * REMOVED. That is the whole point: `atoma` reads the file and deletes it before
 * starting any tool server, so the key is never in the sub-run's environment block
 * and `/proc/<pid>/environ` has no window in which to read it. Inheriting the
 * environment instead would put the key there for the sub-run's whole lifetime.
 *
 * `GH_TOKEN` is deliberately not written to the file. The sub-run has no `github`
 * server, so it has nothing to authenticate with it, and a token it cannot use is
 * a token that can only leak.
 *
 * IMPORTANT: this process's `process.stdout` IS the JSON-RPC transport — never
 * `console.log()` anywhere in this file or in anything it calls in-process;
 * always `console.error()` (stderr) for logging.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { existsSync } from "node:fs";
import { parseArgs } from "node:util";
import { buildMcpTools, defineMcpTool, serveMcpServer, z, type BuiltMcpTool, type McpToolResult } from "../../../adapters/mcp/mcp-tool.ts";
import { hardenCredentialHolder } from "../lib/harden.ts";
import { machineryPath } from "../../../adapters/runner/machinery.ts";
import { AGENT_DEFINITIONS_DIR, DELEGATES_DIR, TOOLS_DIR } from "../../../domain/machinery/machinery-layout.ts";
import { absoluteHooks } from "../../../domain/machinery/tools-file.ts";
import { asUntrustedServer } from "../../../domain/machinery/untrusted-servers.ts";
import {
  requestedServersIn,
  resolveRoster,
  serverNamesOf,
  serversOutsideCaller,
  type DelegateDef,
} from "../../../domain/machinery/delegates.ts";
import { runAgent } from "../lib/turn-identity.ts";
import { reportFrom } from "../../../domain/machinery/delegates.ts";
import { TOOL_OUTPUT_BACKSTOP } from "../../../shared/tool-output.ts";
import { RUN_CREDENTIALS } from "../../../domain/delivery/declared-secrets.ts";
import { literalsFrom, redact } from "../../../shared/redaction.ts";
import { capText, TOOL_OUTPUT_BUDGET } from "../../../shared/tool-output.ts";

function log(message: string): void {
  console.error(`[atomaton-delegate] ${message}`);
}

// On the trusted OS user: the shell and every third-party server run as a
// different one, so none of them can read this environment. It holds the provider
// keys, which is exactly the situation `../lib/harden.ts` exists for — and within
// this class it still guards them against its peers too.
hardenCredentialHolder(log);

/**
 * Where the delegates are, when nothing says otherwise.
 *
 * `DELEGATES_DIR` from the layout, resolved through `machineryPath` — the same
 * mechanism every other layout path uses, and what makes this correct in both trees
 * without a relative step from `import.meta.url`. That trick worked while the
 * definitions were beside this script under the runtime root, and stopped working
 * when they moved under `.github/atomaton/`, which is a different tree entirely.
 *
 * A caller passes `--delegates-dir` when the machinery root is not the working
 * directory, and the workflow does.
 */
function defaultDelegatesDir(): string {
  return machineryPath(DELEGATES_DIR);
}

/**
 * Everything one definition contributes: its sub-run's servers and its role prompt.
 *
 * The servers decide whether the description promises a change, and the role prompt
 * is where the case for this delegate over another is argued, so both are read from
 * the files the definition names rather than restated here.
 *
 * A file that cannot be read is fatal rather than defaulted. A sub-run with no
 * tools looks like a confused delegate rather than a broken configuration, and the
 * log line here names the path.
 */
function readDefinition(defPath: string): string {
  try {
    return readFileSync(defPath, "utf8");
  } catch (e) {
    console.error(`[atomaton-delegate] could not read ${defPath}: ${(e as Error).message}`);
    process.exit(2);
  }
}

/**
 * The servers a sub-run is given, from its tools file.
 *
 * A sub-run with no servers is a run with no tools, which looks like a confused
 * delegate rather than a broken configuration. Fail at startup, where the log line
 * names the cause.
 */
function serverNames(tools: Record<string, unknown>, toolsPath: string): string[] {
  const servers = Object.keys(tools).filter((name) => name !== "hooks");
  if (servers.length === 0) {
    console.error(`[atomaton-delegate] ${toolsPath} declares no servers; refusing to start`);
    process.exit(2);
  }
  return servers;
}

/**
 * The definition's frontmatter, as the pairs it is written in.
 *
 * A small reader rather than a YAML parse: the frontmatter of every definition here
 * is `key: value` with no nesting, and parsing it as YAML would make a role prompt
 * that contains `---` an error about a document rather than about this file. A
 * malformed block is fatal, for the same reason a missing tools file is.
 */
function frontmatter(text: string, defPath: string): Map<string, string> {
  const out = new Map<string, string>();
  const block = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!block) {
    console.error(`[atomaton-delegate] ${defPath} has no frontmatter block`);
    process.exit(2);
  }
  for (const line of (block[1] ?? "").split(/\r?\n/)) {
    const at = line.indexOf(":");
    if (at === -1) continue;
    out.set(line.slice(0, at).trim(), line.slice(at + 1).trim());
  }
  return out;
}

/**
 * The body of the definition: the role prompt, with the frontmatter removed.
 *
 * This is what the tool's description is built from, so it is the part of the
 * definition a model reads when it is choosing between delegates. The frontmatter
 * above it is metadata for `atoma`, and repeating it here would spend the tool
 * schema on something the caller is not choosing by.
 */
function rolePrompt(text: string): string {
  return text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "").trim();
}

/**
 * The sub-run's tools file, read, given the core's output cap, and put on the
 * untrusted user.
 *
 * The cap is added here rather than written into the YAML, for the reason
 * `domain/machinery/tools-file.ts` gives about the project's own file: the servers
 * spend `TOOL_OUTPUT_BUDGET` from `shared/tool-output.ts`, and a YAML copy of the
 * number the core is asked for is the same fact spelled twice, agreeing until
 * somebody changes one.
 *
 * Every server a sub-run starts is wrapped, including `files`. The sub-run has no
 * credential-holding server: atoma reads the provider key from the file this
 * process hands it and deletes that file before starting anything, and the
 * definitions below declare no `env`. So there is nothing a trusted uid would buy
 * here, and a project that edits its own `delegates/<folder>/tools.yaml` to add a
 * server gets the untrusted class without that server needing to be known here.
 *
 * ## Why the hook paths are made absolute here
 *
 * The file this returns is written into a `mkdtemp` directory, and `atoma` resolves a
 * hook path against the directory the tools file is in — so `./hooks/x.ts` as written
 * in `delegates/` would name a file in the temp directory. The declarations are
 * therefore resolved against the tools directory the machinery ships, which is the
 * rule `absoluteHooks` applies and the same one a run's own generated file follows.
 *
 * A hook that was resolved to a path with nothing at it is not checked for here. The
 * deployed machinery carries its hooks, and the core refuses to start a hook it cannot
 * find — `before_tool` is fail-closed, so the failure arrives as a tool call denied
 * with a path in the message rather than as a guard that quietly stops applying.
 */
/**
 * The servers THIS run holds, read from its own agent definition.
 *
 * ## Which definition, and why that one can be believed
 *
 * `AGENT` is what the runner exports before the session starts, and `runAgent()` is the
 * existing reader of it — the same value `attachments` uses for the commit identity, so
 * there is one spelling of "which agent is this" rather than two that can disagree. The
 * path is resolved through `machineryPath`, the one place that reads
 * `ATOMATON_MACHINERY_ROOT`.
 *
 * In the runner job that root is the machinery checkout — the DEFAULT BRANCH's
 * `.github/atomaton/` — and not the pull request's tree. So the definition read here is
 * the one the run was actually started from, and a pull request that edited its own
 * `agent.md` to add a server cannot widen what this check believes the run holds. It is
 * the same root the delegate folders and `delegates.yaml` come from, which is what makes
 * the two sides of the comparison trustworthy for the same reason rather than two.
 *
 * ## Absent means refuse, not skip
 *
 * A run that cannot say which agent it is, or whose definition cannot be read, has no
 * answer to "is this sub-run a subset of its caller" — and a check that passed when it
 * could not read its own input would pass in exactly the case it exists for. So both are
 * refusals, one line each, naming what could not be read.
 */
function callerServers(): string[] {
  const agent = runAgent();
  if (!agent) {
    throw new Error(
      "Cannot delegate: this run does not know which agent it is — `AGENT` is unset — so the servers " +
        "a sub-run would be handed cannot be checked against the ones this run holds. A sub-run's " +
        "servers must be a subset of its caller's, so no sub-run was started. Call the delegate from " +
        "an agent run rather than from outside one.",
    );
  }
  const path = join(machineryPath(AGENT_DEFINITIONS_DIR), `${agent}.md`);
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch (e) {
    throw new Error(
      `Cannot delegate: ${path} could not be read (${(e as Error).message}), so what this run may ` +
        "reach is unknown and a sub-run's servers cannot be checked against it. A sub-run's servers " +
        "must be a subset of its caller's, so no sub-run was started.",
    );
  }
  return requestedServersIn(text);
}

function readToolsFile(path: string, toolsDir: string): Record<string, unknown> {
  let parsed: { watch?: Record<string, unknown>; servers?: Record<string, unknown> };
  try {
    parsed = Bun.YAML.parse(readFileSync(path, "utf8")) as typeof parsed;
  } catch (e) {
    const message = (e as Error).message;
    console.error(`[atomaton-delegate] could not read ${path}: ${message}`);
    process.exit(2);
  }

  const out: Record<string, unknown> = {};
  const watch = parsed.watch ?? {};
  if (Object.keys(watch).length > 0) out.hooks = absoluteHooks(watch, toolsDir);
  for (const [name, server] of Object.entries(parsed.servers ?? {})) {
    const entry: Record<string, unknown> = {
      max_output_chars: TOOL_OUTPUT_BACKSTOP,
      ...(server as Record<string, unknown>),
    };
    if (isRecord(entry.hooks)) entry.hooks = absoluteHooks(entry.hooks, toolsDir);
    out[name] = asUntrustedServer(entry, toolsDir);
  }
  return out;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Which servers the sub-run is given, and which definition it is started with.
 *
 * The roster decides, and it lives with the definitions rather than here:
 *
 *   delegate:          [delegate, delegate_large]
 *   delegate_readonly: [delegate_readonly, delegate_readonly_large]
 *
 * The implementation is one program. What differs is what the sub-run may reach,
 * and that is the whole of the confinement: `delegate_readonly` exists so an agent
 * that holds `files_readonly` — the reviewer — cannot reach a writing server by
 * delegating to one.
 *
 * A sub-run's servers must be a subset of its caller's, and that is checked when a
 * delegate is CALLED rather than believed because two files agree: `handleDelegateRun`
 * reads the calling agent's own `mcp_servers` from `agent-definitions/` and refuses the
 * call when the folder's `tools.yaml` declares a server outside it. The pair of entries
 * is still what makes the rule visible in a file a person reads; the check is what makes
 * an edit to either side of it fail instead of silently widening the sub-run.
 *
 * The definition and its tools file are checked against each other at startup,
 * because atoma resolves the definition's `mcp_servers` against the tools file it
 * is handed: a name in one that is not in the other is a server that does not start,
 * reported as a missing tool rather than as a file that disagrees.
 *
 * ## Why the definitions are NOT in `agent-definitions/`
 *
 * They were, and it was wrong. `agent-definitions/` is the namespace a PERSON
 * dispatches from: `/<name>` on an issue starts a run, `{{COLLEAGUES_LIST}}` is
 * built from it, `extract-directive.ts` accepts a `/<name>` handoff only when
 * `<name>.md` is there, and `agents.on_config_finding` may name any of them. A
 * delegate is none of those things — it is started by this server and by nothing
 * else, and it has no `task` argument a person could supply. Sitting in that
 * directory made `/delegate` a dispatchable agent that would fail on its first
 * turn, put it in every agent's colleague list, and offered it as a value for a
 * config key that starts a run.
 *
 * ## Why they are under `.github/atomaton/` rather than the runtime root
 *
 * They were under the runtime root, beside this script, and that was wrong too —
 * for the reason `docs/runtime/boundaries.md` gives. `.github/atomaton-runtime/` is
 * a build output: an upgrade replaces it wholesale. A `model:` line is the single
 * thing a project most wants to change about a delegate, and it was in a file that
 * the next release overwrote.
 */
const { values } = parseArgs({
  args: Bun.argv.slice(2),
  options: {
    roster: { type: "string" },
    "delegates-dir": { type: "string" },
  },
});

/**
 * Where the delegates are, and the roster that names them.
 *
 * `--delegates-dir` when given, resolved through `machineryPath` so a workflow can
 * pass the layout-relative path; otherwise the layout constant. The roster is
 * `delegates.yaml` inside it, so one flag moves both.
 */
const DELEGATES_ROOT = values["delegates-dir"]
  ? machineryPath(values["delegates-dir"])
  : defaultDelegatesDir();

/**
 * Which of them this server offers.
 *
 * Required, and there is no default. A default would be a name, and this program is
 * two servers in `tools/defaults.yaml` — a writing one and a read-only one — so
 * which roster entry is wanted is the whole of what tells them apart. Guessing wrong
 * starts a server with the wrong reach.
 */
const ROSTER_KEY = values["roster"] ?? "";
if (!ROSTER_KEY) {
  console.error(
    "[atomaton-delegate] no --roster given. Pass the roster key this server should offer, " +
      "which is its own name in `tools/defaults.yaml`: `delegate` offers the writing folders " +
      "and `delegate_readonly` the read-only ones. There is no default, because which entry is " +
      "wanted is what tells the two apart.",
  );
  process.exit(2);
}

/**
 * One definition this server offers, with its two files read.
 *
 * The roster resolves the paths and checks that the pair exists; this adds what the
 * server needs to run one, which is the parsed tools file and the role prompt. The
 * division is deliberate: what a roster MEANS is `domain/machinery/delegates.ts` and
 * is tested there, and this file only does the reading.
 */
interface ResolvedDelegate extends DelegateDef {
  /** The sub-run's tools file, read at startup and handed over as it is. */
  tools: Record<string, unknown>;
  /** The servers the sub-run gets, read from that file. */
  servers: string[];
  /** Whether the sub-run may change the tree — see the `canWrite` branch below. */
  canWrite: boolean;
  /** Whether the sub-run has a shell, and so can run a command — see the `hasShell` branch below. */
  hasShell: boolean;
  /** The role prompt, which the tool's description is built from. */
  role: string;
}

const { defs, problems } = resolveRoster(
  join(DELEGATES_ROOT, "delegates.yaml"),
  (path) => readFileSync(path, "utf8"),
  (path) => existsSync(path),
);

// Every problem at once, then stop. A roster is read once at startup, so the log is
// the only place a person will see this, and one round trip per mistake in a file
// they are editing is the difference between a fix and a guess.
if (problems.length > 0) {
  for (const problem of problems) console.error(`[atomaton-delegate] ${problem}`);
  process.exit(2);
}

/**
 * The definitions this server's roster entry names, in roster order.
 *
 * Empty is fatal here where an unlisted FOLDER is not: the roster deliberately does
 * not care about folders nobody offers, but a server that was started with a key
 * this project does not declare is a `tools/defaults.yaml` that disagrees with
 * `delegates.yaml`, and a server with no tools starts and offers nothing.
 */
const MINE = defs.filter((def) => def.server === ROSTER_KEY);
if (MINE.length === 0) {
  console.error(
    `[atomaton-delegate] the roster declares no folders under \`${ROSTER_KEY}\`, so this server ` +
      `would offer no tools. Declared: ${[...new Set(defs.map((d) => d.server))].join(", ") || "(nothing)"}. ` +
      "Add the entry to delegates.yaml, or take the server out of tools/defaults.yaml.",
  );
  process.exit(2);
}

const DEFAULTS: ResolvedDelegate[] = MINE.map((def) => {
  const tools = readToolsFile(def.toolsFile, machineryPath(TOOLS_DIR));
  const servers = serverNamesOf(tools);
  // `files` and not `files_readonly`: the writing delegate is the one that can change
  // the tree. What makes the other read-only is the `--mode readonly` in its tools file
  // — the same program, started so that `edit` and `write` do not exist.
  const canWrite = servers.includes("files");
  // `shell` is a separate reach, and a second false promise waits where it is
  // assumed: the read-only sub-run has no shell — a shell is a way to write, as its
  // own tools file says — so the command promise belongs to the branch that has one.
  const hasShell = servers.includes("shell");
  return { ...def, tools, servers, canWrite, hasShell, role: rolePrompt(readFileSync(def.agentFile, "utf8")) };
});

/**
 * How long the sub-run may take, in seconds.
 *
 * Ten minutes, and the number is a budget rather than a preference. The outer run
 * is blocked for the whole of it and its own time limit is checked only at
 * iteration boundaries — see `docs/tools/reference.md` and the note in
 * `atomaton-runner.wac.ts` — so a sub-run that runs long is time the outer run
 * cannot get back. Ten minutes is enough for reading and one command, and small
 * enough that an outer run with a normal budget survives it.
 */
const SUB_RUN_MAX_RUNTIME_SECS = 600;

/**
 * How long this server waits before killing the sub-run.
 *
 * Above the sub-run's own limit, so the sub-run stops itself and reports why
 * rather than being killed mid-inference with nothing to say. The gap is the time
 * `atoma` needs to write its envelope after the limit fires.
 */
const WRAPPER_TIMEOUT_MS = (SUB_RUN_MAX_RUNTIME_SECS + 60) * 1000;

/**
 * The provider keys, and only those.
 *
 * `RUN_CREDENTIALS` minus `GH_TOKEN`: the sub-run needs a provider key to call a
 * model, and has no use for a GitHub token. Written as a filter rather than a
 * second list, so a provider added to `RUN_CREDENTIALS` reaches the sub-run
 * without this file learning about it.
 */
const PROVIDER_CREDENTIALS = RUN_CREDENTIALS.filter((name) => name !== "GH_TOKEN");

/** Read once, at startup: the values do not change during a run. */
const SECRET_LITERALS = literalsFrom(process.env, RUN_CREDENTIALS);

const DELEGATE_RUN_SCHEMA = z.object({
  task: z
    .string()
    .min(1)
    .describe(
      "What to do, as an instruction to the delegate. One small piece of work: read and report, " +
        "search and report. Whether this delegate can also change files or run a command is said " +
        "in its own description, not here — every delegate this server offers reads this text, " +
        "and they do not all have the same reach. It cannot reach GitHub, cannot open " +
        "an issue or a pull request, and cannot delegate further. " +
        "It CAN look around on its own, so a task that is a question rather than a file is " +
        "delegatable too — and that is often the better call, because the searching is what fills " +
        "this session with transcripts. Write four things: WHAT you want to know, in the words of " +
        "the answer you are hoping for; WHERE it may be (a directory, a file, the whole tree) if " +
        "you know, and say so when you do not; WHAT counts as an answer, so a partial one is not " +
        "mistaken for a complete one; and WHEN to stop — for a search, say outright that finding " +
        "nothing is a useful report, because a delegate that has not found something will " +
        "otherwise keep looking until its ten minutes are gone.",
    ),
  context: z
    .string()
    .optional()
    .describe(
      "What the delegate should start from: files and line numbers you already know are " +
        "relevant, what is already known, what has been ruled out, and anything about the " +
        "repository it would otherwise have to rediscover. It starts with no memory of this " +
        "conversation, so anything you do not write here it has to find or do without.",
    ),
});

/**
 * The prompt the sub-run is started with.
 *
 * `task` first and `context` under a heading, because the delegate's report is
 * judged against the task and the context is only there to be read. A single
 * concatenation with no structure is what makes a delegate answer the context
 * instead of the task.
 */
function buildPrompt(task: string, context: string | undefined): string {
  const trimmed = (context ?? "").trim();
  if (!trimmed) return task.trim();
  return `${task.trim()}\n\n## Context\n\n${trimmed}`;
}

/**
 * The credentials the sub-run is handed, as the file `--credentials-file` reads.
 *
 * Empty values are omitted rather than written as `""`, for the reason
 * `write-credentials-file.ts` gives: a present-but-empty key tells atoma's provider
 * detection that a provider is configured when it is not.
 */
function providerCredentials(env: Record<string, string | undefined>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const name of PROVIDER_CREDENTIALS) {
    const value = env[name];
    if (value) out[name] = value;
  }
  return out;
}

/**
 * The environment the sub-run is spawned with: this process's, minus every
 * credential.
 *
 * The removal is the point of the whole arrangement. `atoma` is given the keys
 * through `--credentials-file` and reads them from there, so it does not need them
 * in its environment — and a key that is not in the environment block is a key
 * `/proc/<pid>/environ` cannot show to a peer process for the sub-run's lifetime.
 *
 * `ATOMA_PROVIDER` is deliberately NOT removed: it is not a credential, it is how
 * the run is told which provider to use, and `resolve_provider` reads it from the
 * environment directly. Removing it would make the sub-run auto-detect from the
 * credential instead, which is the same answer only when exactly one key is set.
 */
function subRunEnv(env: Record<string, string | undefined>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, value] of Object.entries(env)) {
    if (value === undefined) continue;
    if (RUN_CREDENTIALS.includes(name)) continue;
    out[name] = value;
  }
  return out;
}

/** What the sub-run's `--output json` envelope carries that this tool reads. */
type RunEnvelope = Parameters<typeof reportFrom>[0];

async function handleDelegateRun(def: ResolvedDelegate, args: z.infer<typeof DELEGATE_RUN_SCHEMA>): Promise<McpToolResult> {
  // Before anything starts, and at the call rather than at startup: what this run holds
  // is read here, from the definition the runner started it with, and compared with the
  // servers this folder's tools file would hand the sub-run. The read-only entry exists
  // so that an agent that must not write cannot reach a writing server by delegating;
  // that argument is only worth making if something checks it.
  const caller = callerServers();
  const outside = serversOutsideCaller(caller, def.servers);
  if (outside.length > 0) {
    throw new Error(
      `Cannot delegate: \`${def.name}\` would hand its sub-run servers this run does not hold — ` +
        `${outside.join(", ")}. A sub-run's servers must be a subset of its caller's, so no sub-run ` +
        `was started. This run holds [${caller.join(", ")}]; \`${def.name}/tools.yaml\` declares ` +
        `[${def.servers.join(", ")}]. Give the delegate a folder whose servers this agent has, or ` +
        "do the work here instead.",
    );
  }

  const credentials = providerCredentials(process.env);
  if (Object.keys(credentials).length === 0) {
    // A sub-run with no provider key fails at its first inference with a message
    // about a provider, which names nothing near the real cause. Say it here.
    throw new Error(
      "Cannot delegate: this run holds no provider credential, so the sub-run could not call a model. " +
        "Do the work here instead.",
    );
  }

  const dir = mkdtempSync(join(tmpdir(), "atomaton-delegate-"));
  const toolsFile = join(dir, "tools.yaml");
  const credentialsFile = join(dir, "credentials.json");

  try {
    // The tools file, read at startup from `delegates/` and handed to the sub-run
    // as it is.
    //
    // It is NOT selected out of `tools/defaults.yaml`. That file is the servers
    // every agent run starts with, hooks and all, and a sub-run that inherited
    // them would inherit the next routing rule added there — `shell-guard` sends
    // `gh` to `github`, which a delegate does not have, so the first such rule
    // would break every delegate. The sub-run's surface is its own file, and the
    // core's output cap is added by `readToolsFile` from the module that owns it.
    writeFileSync(toolsFile, Bun.YAML.stringify(def.tools, null, 2));

    // Mode 0600, and it is not only a gesture: atoma deletes this file before
    // starting any server, and until then it is the only place the keys are.
    writeFileSync(credentialsFile, JSON.stringify(credentials), { mode: 0o600 });

    const agentDef = def.agentFile;
    const prompt = buildPrompt(args.task, args.context);

    log(`delegating: ${args.task.slice(0, 120).replace(/\s+/g, " ")}`);

    const child = Bun.spawn(
      [
        "atoma",
        "run",
        "--agent-def",
        agentDef,
        "--credentials-file",
        credentialsFile,
        "--tools-file",
        toolsFile,
        "--max-runtime-secs",
        String(SUB_RUN_MAX_RUNTIME_SECS),
        "--output",
        "json",
      ],
      {
        cwd: process.cwd(),
        env: subRunEnv(process.env),
        stdin: "pipe",
        stdout: "pipe",
        stderr: "pipe",
      },
    );

    if (!child.stdin) throw new Error("the sub-run's stdin is unavailable");
    child.stdin.write(prompt);
    child.stdin.end();

    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, WRAPPER_TIMEOUT_MS);

    const [exitCode, stdout, stderr] = await Promise.all([
      child.exited,
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
    ]).finally(() => clearTimeout(timer));

    // Redacted before it is returned or logged: a sub-run's stderr can carry a
    // provider error that quotes a request, and this value enters the outer
    // session, which GitHub Actions does not mask.
    const safeErr = redact(stderr, SECRET_LITERALS);

    if (timedOut) {
      log(`sub-run killed after ${WRAPPER_TIMEOUT_MS}ms`);
      return (
        `The delegate was stopped after ${Math.round(WRAPPER_TIMEOUT_MS / 1000)}s without finishing. ` +
        "Nothing was returned to report. If the task needs longer, do the work here instead."
      );
    }

    // The envelope is the last non-empty line of stdout: `--output json` prints one
    // JSON object there, and anything before it is a stray write this tool does not
    // control.
    const lastLine = stdout
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .pop();

    if (!lastLine) {
      log(`sub-run exited ${exitCode} with no output`);
      return (
        `The delegate produced no output (exit ${exitCode}). ` +
        (safeErr.trim() ? `It reported: ${capText(safeErr.trim(), 2_000, "tail").text}` : "It reported nothing.")
      );
    }

    let envelope: RunEnvelope;
    try {
      envelope = JSON.parse(lastLine) as RunEnvelope;
    } catch {
      // Not JSON: the sub-run died before it could print an envelope, and what it
      // printed instead is the only thing worth returning.
      log(`sub-run exited ${exitCode} with unparseable output`);
      return capText(redact(stdout, SECRET_LITERALS).trim(), TOOL_OUTPUT_BUDGET, "both").text;
    }

    const report = reportFrom(envelope, safeErr, exitCode);
    log(`sub-run ended: ${envelope.ended_because ?? "?"} in ${envelope.seconds ?? 0}s`);

    // The report is the delegate's own text and is returned whole up to the shared
    // budget. A delegate that overran it is a delegate that was asked for too much.
    return capText(report, TOOL_OUTPUT_BUDGET, "both").text;
  } finally {
    // The credentials file is normally already gone — atoma deletes it — and this
    // is the path where the sub-run never started. Best-effort, because a failure
    // to clean up must not replace the report with an error.
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch (e) {
      // The message is pulled out first rather than interpolated inline: a log
      // line whose literal text contains the word `Error` is read by atoma's
      // stderr fallback as a severity, and promoted in front of an agent as a
      // problem. See `tests/contract/server-reports.test.ts`.
      const message = (e as Error).message;
      log(`could not remove ${dir}: ${message}`);
    }
  }
}

/**
 * The description a model reads when it is choosing between this delegate and another.
 *
 * Written once and shared by every delegate this server offers, because the
 * differences that matter are facts about the definition rather than about the
 * program: `canWrite` and `hasShell` decide one sentence each, and the role prompt
 * says the rest. A description per definition would be four copies of this drifting apart.
 *
 * The middle sentences — what the sub-run holds — are the ones a caller cannot see
 * for itself, and the `canWrite` and `hasShell` branches are why they are here rather
 * than in the definition: the servers decide the reach, and the servers come from the
 * tools file. A promise left in the shared text reached every roster regardless of
 * reach, and the caller learned it was hollow only after spending a run on it.
 *
 * ## Why the tier is described here rather than in the caller's prompt
 *
 * The caller is told which delegate to reach for by THIS text, and not by a line in
 * its own role prompt, for a reason that is the whole point of the roster: which
 * delegates exist is a project's decision. A prompt that named `delegate_free`
 * said something that stopped being true the moment that project renamed a folder,
 * changed `provider:`, or pointed both entries at one model — and a prompt cannot be
 * edited without editing an agent definition, which is the file a project least
 * wants to fork.
 *
 * So the caller's prompt says "delegate this" and this text says "which one", and
 * the roster is what keeps the second sentence honest.
 *
 * ## The four kinds of reading, because "reading you will not use again" named none
 *
 * The trigger was already here and in the caller's prompt, and delegate calls were
 * still 0.32% of all tool calls over 185 sessions — 1 call in the 67 sessions of the
 * two days before this was written. A rule stated twice and obeyed by nobody is a
 * rule a model cannot see the edge of: "will I use this again?" has no obvious answer
 * at the moment a file is opened, so the cheap answer is to read it. The four cases
 * below are the ones an owner of this project read as unambiguously delegate-able,
 * and they are stated as shapes rather than as examples about a particular file,
 * because the shape is what a caller can match against the tree in front of it.
 *
 * They are also chosen so the boundary survives them. Every one of the four is a read
 * whose *product* is a line, a shortlist, or a yes; a file being edited, or one
 * consulted again later in the run, is not one of them, and that sentence is here
 * rather than left to be inferred — a description that only ever says "delegate
 * more" is how a run ends up editing a file it has never read.
 */
function delegateDescription(def: ResolvedDelegate, shared: string): string {
  return (
    "Do one small piece of work in a separate run and return what it found. Use it for the " +
    "reading you will not use again — the transcript you do not want in this session. It is for " +
    "a large file, or several, opened for one thing you will not edit (a signature, a config " +
    "value, a line); for candidate files opened in turn to narrow down, when only the last one " +
    "is kept; for grep hits you would otherwise read one by one, when the few that match are " +
    "enough; and for a question whose answer is one line, such as whether something still " +
    "exists. What it saves is the transcript: what you read here is resent on every later turn, " +
    "and one report comes back. The file you are about to edit, and anything you will consult " +
    "again during this run, stay here. " +
    "It has its own `grep`, `glob` and `read`, and no memory of this conversation: put everything " +
    "it needs in `task` and `context`, name the files you know and the ground to cover, and say " +
    "what a useful answer looks like. " +
    "It CANNOT reach GitHub, dispatch an agent, or delegate again. " +
    (def.canWrite
      ? "It can also change files in the same tree, so what it writes is what you commit. "
      : "It CANNOT change anything: a change it was asked to make comes back as a description, " +
        "not an edit. ") +
    (def.hasShell
      ? "It can also run one command to answer a question — a measurement no reading can give you. "
      : "It CANNOT run commands: no shell, so a measurement — stdout, an exit code, a test run — " +
        "comes back as a reading. Ask a run with a shell, or a person, for that. ") +
    "Ten minutes, one report, no session: if the task is larger, or needs a decision, do it here." +
    shared
  );
}

/**
 * The tier this definition runs on, said in the words a caller chooses by.
 *
 * Read from the definition's frontmatter rather than written here, because the
 * frontmatter is what a project edits: a folder that has been pointed at a paid
 * model must stop being offered as the free one, and that is a change to the file
 * that says `model:`, not to this program.
 *
 * `orcarouter/free` is the one value that means the shared tier. It is a literal
 * rather than a classifier of the model name because the tier is not a property of
 * a name — it is what this particular deployment serves without charge and with a
 * request cap shared by every agent using it.
 *
 * A caller told "try the free one and read a refusal as an answer" needs to know
 * which tool that is, and this is where it finds out. Nothing else about the
 * difference is here: that a paid model also costs more is something a caller does
 * not spend, so it is not something the caller is asked to weigh.
 *
 * The free tier's refusal is described by its OBSERVED shape, never by the paid
 * delegates' names (#238): those are files a project renames and deletes, and a
 * name spelled here would outlive the file it named — the same layering rule that
 * keeps every other definition fact in the definitions. "Paid" is a property the
 * caller can check against its own tool list, so the fallback is named by that
 * property. On a 402 the sub-run never reaches a model and returns nothing, so
 * there is no report to read: the caller is pointed at the paid delegates
 * outright (#459).
 */
function tierText(frontmatter: Map<string, string>): string {
  const free = (frontmatter.get("model") ?? "").endsWith("/free");
  return free
    ? " This one is FREE, and its request limit is shared with every other agent using that tier " +
        "— so the way to find out whether a task fits is to try it. A refusal before you get an " +
        "answer means the task was too large for the tier, not that the task was wrong: ask for " +
        "less, or do the work here instead. When the shared allowance itself is used up, the " +
        "refusal says so (a 402 that names the exhausted free allowance) and no task fits: send " +
        "the task to one of the paid delegates in your tool list instead, or do the work here."
    : " This one is PAID, so reach for the free delegate first and come here when it has said the " +
        "task is too large or its allowance is used up — or when the task is obviously big enough " +
        "that the refusal is certain.";
}

/**
 * How this delegate differs from the others this server offers.
 *
 * Read from the definition's own body rather than written here, so adding a delegate
 * is adding a file. That body is a role prompt for the sub-run, so its first
 * paragraph is a fair description of what the caller would get — which is what a
 * model needs to choose between this one and its siblings.
 */
function distinguishingText(role: string): string {
  const firstParagraph = role.split(/\n\s*\n/)[0]?.trim() ?? "";
  return firstParagraph ? ` ${firstParagraph.replace(/\s+/g, " ")}` : "";
}

/** One definition as the MCP tool a model calls. */
function definitionTool(def: ResolvedDelegate): BuiltMcpTool {
  const front = frontmatter(readFileSync(def.agentFile, "utf8"), def.agentFile);
  return defineMcpTool({
    name: def.name,
    description: delegateDescription(def, distinguishingText(def.role) + tierText(front)),
    schema: DELEGATE_RUN_SCHEMA,
    handler: (args) => handleDelegateRun(def, args),
  });
}

const { tools, dispatch } = buildMcpTools(DEFAULTS.map(definitionTool));

/**
 * The hooks each definition's tools file resolved to, for the startup log.
 *
 * Nothing reads a hook path between `readToolsFile` and the core spawning one, so a
 * path resolved somewhere other than the shipped tools directory is a guard that never
 * runs and says nothing about it. The log line already names the servers a sub-run gets;
 * naming the hooks beside them is the same fact from the same file, and it is the only
 * place the resolution can be observed without a sub-run — which needs an `atoma`
 * binary and a provider key, neither of which a `bun test` run has.
 */
function hookSummary(tools: Record<string, unknown>): string {
  const found: string[] = [];
  for (const [server, entry] of Object.entries(tools)) {
    if (server === "hooks" || !isRecord(entry) || !isRecord(entry.hooks)) continue;
    const declared = entry.hooks.before_tool;
    for (const script of Array.isArray(declared) ? declared : [declared]) {
      if (typeof script === "string") found.push(`${server}:${script}`);
    }
  }
  return found.length > 0 ? ` (before_tool ${found.join(", ")})` : "";
}

async function main(): Promise<void> {
  log(
    `Starting atomaton-delegate-mcp-server (stdio transport): ` +
      DEFAULTS.map((def) => `${def.name}=${def.servers.join("+")}${hookSummary(def.tools)}`).join(", "),
  );
  await serveMcpServer({ name: "atomaton-delegate-mcp", version: "1.0.0", tools, dispatch, log });
}

if (import.meta.main) void main();
