/**
 * tools-file.ts — the tools file the core is handed, written from the one config.
 *
 * `tools.servers` in `config.yaml` is the core's own tools-file format, one level
 * in. This turns it back into the shape `atoma --tools-file` reads: the file-wide
 * `watch` becomes the reserved top-level `hooks` key, each server becomes a
 * top-level entry, and `settings` is removed.
 *
 * ## Why a generator rather than a second file
 *
 * A project configures Atomaton; it does not configure the binary Atomaton runs. Two
 * files made an adopter answer a question they have no way to answer -- which of
 * these two is mine? -- and the answer was never "both", it was "the boundary is
 * an implementation detail of the thing you adopted".
 *
 * ## Why `settings` is stripped rather than passed through
 *
 * `settings` is the one key this project reserves: the server reads it back through
 * `adapters/runner/config.ts`, from the same config file, so it never needs to travel through
 * here. Everything else is passed on untouched, so a key a later core release adds
 * -- `url` and `headers` for a remote server, whatever comes next -- works the day
 * it ships without this file learning it.
 *
 * ## Why `max_output_chars` is added here rather than written in `defaults.yaml`
 *
 * The core caps every tool result as well, and until this line the two caps agreed
 * only by accident -- this project's servers cap themselves at
 * `TOOL_OUTPUT_BUDGET`, the core defaults to the same number, and neither knew about
 * the other. The dependency was real and invisible, and the day either moved, one
 * result carried two truncation notes.
 *
 * So the value is passed, from the module that owns it. It is NOT a line in
 * `defaults.yaml`, because the servers spend the same number at run time from
 * `shared/tool-output.ts` and a YAML copy of it is the same defect one file along:
 * two spellings of one fact, agreeing until somebody changes one. `TOOL_OUTPUT_BACKSTOP`
 * is derived from that budget and says there why it is not equal to it.
 *
 * A project's own entry still wins -- an adopter who writes `max_output_chars` on a
 * server means it -- and a server this project does not ship gets nothing, so the
 * core's default keeps covering the servers nobody here measured.
 *
 * ## Why the hook paths come out absolute
 *
 * The core resolves a hook path against the directory the tools file is IN
 * (`tool_def.rs`, `base_dir = path.parent()`). That was invisible while the file
 * lived at one fixed path and was shipped beside the scripts it named. It is not
 * invisible now: this file is generated per run, into wherever the caller wants it,
 * and a relative path would follow the output rather than the scripts.
 *
 * So `hookBase` is required, and every hook path is resolved against it here. One
 * rule with no exceptions beats a rule that holds for the output locations somebody
 * thought of. The generated file is a run's ephemeral input, not something a person
 * reads, so the loss of a short relative path costs nothing.
 *
 * `hookBase` itself may be relative -- `validate-deliverable.ts` checks out a pull
 * request into `pr-head/` and passes that -- so this resolves against the working
 * directory rather than merely joining. Joining made the promise above false for
 * exactly that caller: every hook came out relative, the core resolved it against
 * the temp directory it had just been handed the file in, and every agent pull
 * request was refused with three identical `Hook script not found` problems.
 *
 * ## Why some servers are wrapped here
 *
 * The `shell` server and every server a project adds run as a second OS user; the
 * servers this project ships keep the credentials and stay where they are. That
 * decision belongs here because this is the one place every run's server entries
 * pass through: `write-tools-file.ts` writes the file from it, and
 * `validate-deliverable.ts` validates a pull request through it. See
 * `untrusted-servers.ts` for the rule and `run_as_untrusted.sh` for the exec.
 *
 * It is deliberately not in `defaults.yaml`. A project's own server needs the same
 * treatment, and a wrapper written into the shipped file would cover only the
 * shipped ones -- and would put an OS user name into a file an adopter reads as
 * configuration.
 */
import { isAbsolute, join, resolve } from "node:path";
import { TOOL_OUTPUT_BACKSTOP } from "../../shared/tool-output.ts";
import { toolDefaults } from "./shipped-servers.ts";
import type { ConfiguredServer, ToolDefaults, ToolsSection } from "./tool-server.ts";
import { asUntrustedServer, isUntrustedServer } from "./untrusted-servers.ts";

export type { ConfiguredServer, ToolsSection } from "./tool-server.ts";

/**
 * The tools file's content, as a plain object ready to be serialised.
 *
 * Returns the structure rather than the text so the caller chooses the writer and
 * this stays testable without a filesystem. The key order is deliberate: `hooks`
 * first, because it applies to everything below it, then the servers in the order
 * the config declared them.
 */
export function toolsFileFrom(
  tools: ToolsSection | undefined,
  hookBase: string,
  defaultsPath?: string,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};

  const defaults = toolDefaults(defaultsPath);
  const watch = mergedWatch(tools?.watch, defaults);
  if (Object.keys(watch).length > 0) out.hooks = absoluteHooks(watch, hookBase);

  const shippedNames = new Set(Object.keys(defaults.servers));
  for (const [name, server] of Object.entries(mergedServers(tools?.servers, defaults))) {
    const { settings: _delivery, ...forTheCore } = server;
    if (isRecord(forTheCore.hooks)) forTheCore.hooks = absoluteHooks(forTheCore.hooks, hookBase);
    // `Object.hasOwn` rather than `in`, so a server named `toString` is a server.
    if (Object.hasOwn(defaults.servers, name) && forTheCore.max_output_chars === undefined) {
      forTheCore.max_output_chars = TOOL_OUTPUT_BACKSTOP;
    }
    out[name] = isUntrustedServer(name, shippedNames) ? asUntrustedServer(forTheCore, hookBase) : forTheCore;
  }
  return out;
}

/**
 * The shipped servers, with the project's own merged over them.
 *
 * A name the shipped set does not have is an addition. A name it does have is an
 * override, field by field: a project raising `request_timeout_secs` on `shell`, or
 * routing a credential to `github` through `env`, says only that, and inherits the
 * rest. Replacing the whole entry would make the smallest change require copying an
 * argv the project has no reason to know.
 *
 * One level deep, and deliberately: `hooks` is replaced rather than merged into,
 * because a project narrowing a server's `tool_allowlist` means the list it wrote
 * and not the union — a union could only ever widen, which is the wrong direction for
 * something whose purpose is to restrict.
 */
function mergedServers(
  configured: Record<string, ConfiguredServer> | undefined,
  defaults: ToolDefaults,
): Record<string, ConfiguredServer> {
  const out: Record<string, ConfiguredServer> = {};
  for (const [name, server] of Object.entries(defaults.servers)) {
    // `description` is this project's own, like `settings`: it exists so the
    // defaults file can say what a server is for, and the core has never heard of it.
    const { description: _ours, ...rest } = server;
    out[name] = { ...rest };
  }
  for (const [name, server] of Object.entries(configured ?? {})) {
    out[name] = { ...(out[name] ?? {}), ...server };
  }
  return out;
}

/**
 * The shipped file-wide hooks, with the project's appended.
 *
 * Appended, never replaced. These are the hooks that hold the run together --
 * `workspace-guard` is how an agent finds out its scratch directory has outgrown what
 * the next run will carry -- and a project adding an audit hook is not asking for that
 * to stop. Order is the contract for `before_tool`, where the first refusal wins, so
 * the machinery's rule is asked first.
 *
 * Written as a list, which the core has accepted since v0.1.33. Its `Hooks` always
 * held one; only the tools file's shape was singular.
 */
function mergedWatch(configured: Record<string, unknown> | undefined, defaults: ToolDefaults): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, scripts] of Object.entries(defaults.watch)) out[key] = [...scripts];
  for (const [key, added] of Object.entries(configured ?? {})) {
    const theirs = Array.isArray(added) ? added : [added];
    out[key] = [...((out[key] as unknown[]) ?? []), ...theirs];
  }
  return out;
}

/** The three hook keys that name a script. The rest of a `hooks` block is tool patterns. */
const HOOK_SCRIPT_KEYS = ["before_tool", "after_tool", "before_compaction"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * A hooks block with its script paths resolved against `base`.
 *
 * `before_compaction` is resolved like the other two, but its SCRIPTS live in the
 * runner's machinery tree -- the hook runs inside the agent step, where
 * `ATOMATON_MACHINERY_ROOT` is the machinery checkout -- so the caller passes the
 * base the script paths are relative to. `tool_allowlist` and `tool_denylist` hold
 * tool-name globs, and rewriting those as paths would turn a pattern into a
 * filename the core then refuses to find.
 *
 * Either spelling, because the file-wide block is a list (the machinery's hooks plus
 * whatever the project appended) while a server's own is usually one script. Both
 * reach the core, which has accepted both since v0.1.33.
 *
 * Exported because `mcp/delegate.ts` writes a second tools file -- the one a sub-run
 * starts with -- into a temp directory, and faces the same problem from the other
 * side: `atoma` resolves a hook against the directory the file is in, so a relative
 * path there would point at the temp directory and nothing else. One rule, used by
 * both writers, is what keeps the two files from disagreeing about it.
 */
export function absoluteHooks(hooks: Record<string, unknown>, base: string): Record<string, unknown> {
  const out: Record<string, unknown> = { ...hooks };
  for (const key of HOOK_SCRIPT_KEYS) {
    const declared = out[key];
    if (Array.isArray(declared)) {
      out[key] = declared.map((script) => absolutePath(script, base));
    } else if (typeof declared === "string") {
      out[key] = absolutePath(declared, base);
    }
  }
  return out;
}

/**
 * One hook path, against `base`.
 *
 * An already-absolute path is left alone, so an adopter who names one gets what they
 * asked for rather than a path joined onto a path. Anything that is not a string is
 * returned untouched: this resolves paths, and reporting that one is the wrong type
 * belongs to the core, which says so with the file in front of it.
 */
function absolutePath(script: unknown, base: string): unknown {
  if (typeof script !== "string" || script.length === 0) return script;
  if (isAbsolute(script)) return script;
  // Posix separators: this is written for a Linux runner, and a Windows-style
  // separator would reach the core as part of the filename.
  // The base is made absolute first, rather than resolving base and script
  // together: resolving both rewrites an already-absolute POSIX base onto the
  // current drive on Windows, where the tests for this also run.
  const from = isAbsolute(base) ? base : resolve(base);
  return join(from, script).split("\\").join("/");
}

/**
 * Names in `tools.servers` that would collide with the core's reserved key.
 *
 * `hooks` at the top level of a tools file is the file-wide hook declaration, not
 * a server. A server called `hooks` would be written into that slot and silently
 * become one -- the config would say a server exists, the core would read a hook
 * configuration, and nothing would report either.
 */
export function reservedServerNames(tools: ToolsSection | undefined): string[] {
  return Object.keys(tools?.servers ?? {}).filter((name) => name === "hooks");
}
