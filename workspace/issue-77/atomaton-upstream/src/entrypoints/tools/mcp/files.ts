#!/usr/bin/env bun
/**
 * files.ts — read, search and change files, under the names every agent already knows.
 *
 * ## Why this exists rather than `@modelcontextprotocol/server-filesystem`
 *
 * The official server has no line range and no content search. Measured across two runs
 * of this project's own agents, 202 tool calls: 37 of the 63 shell calls were
 * `sed -n A,Bp` and `grep -rn`, the agent rebuilding both by hand. The reviewer,
 * which has no shell, could not — it read one 1,700-line file four times with `head`
 * and `tail`, which never reach the middle, and 43% of everything it read came back
 * truncated.
 *
 * Candidates with the missing capabilities were evaluated by starting them and reading
 * their real schemas, because the documentation was wrong about the official one. None
 * was both mature and complete: the server that is official lacks the primitives, and
 * the ones that have them are single-author projects, one without a licence. Adopting
 * any would also have meant 14 to 17 tools where six will do, with names and truncation
 * messages belonging to somebody else.
 *
 * ## The names
 *
 * `read`, `grep`, `glob`, `edit`, `write`, `list` — what OpenCode and Claude Code call
 * them, which is what a model has seen most. They arrive unprefixed because this server
 * sets `unprefixed: true`; see `ToolDef::unprefixed` in the core for why two servers
 * cannot both claim a name and what happens when they try.
 *
 * ## Two modes, and the entry that starts this server says which
 *
 * `--mode readwrite` offers all six; `--mode readonly` offers `read`, `grep`, `glob`
 * and `list`, and refuses `edit` and `write` in the handler as well as leaving them
 * out of the list. `files` and `files_readonly` in `tools/defaults.yaml` are this one
 * program in those two modes.
 *
 * It used to be a `tool_allowlist` on the read-only entry, and the mode replaces it
 * because of where the promise lived. An allowlist says which of the tools a registry
 * advertises; the promise was "this program cannot write", and a list is a statement
 * about a registry that a person has to keep in step with the program. One entry
 * written a line wrong left a server advertised as changing nothing that could change
 * a file, and nothing reported it: the list matched what it matched. A mode is the
 * program's own answer, so the two spellings that had to agree — the entry's list and
 * the program's tool table — are now one, and a start that does not say which mode it
 * is refuses to start (below).
 *
 * The mode is required and has no default. Half the starts of this program are meant
 * to write, so a default would be right for one of them and silently wrong for the
 * other; a start that cannot say which server it is, is not the server its entry
 * describes.
 *
 * A project may still put a `tool_allowlist` on a `files` entry in its own config and
 * narrow it further. That composes on top of the mode rather than replacing it: the
 * mode decides what a read-only server cannot do at all, and a project's list decides
 * what one deployment keeps back.
 *
 * ## The rule every result here follows
 *
 * A result that left something out says what to ask for to get the rest. A truncation
 * that stops mid-file with no next step is what produced four reads of one file: the
 * agent changed `head: 40` to `head: 760` because nothing told it that the number it
 * was changing does not decide how much comes back.
 */
import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  readdirSync,
  statSync,
  existsSync,
  realpathSync,
  lstatSync,
  readlinkSync,
} from "node:fs";
import { isAbsolute, resolve, relative, sep, dirname, basename } from "node:path";
import { spawnSync } from "node:child_process";
import { buildMcpTools, defineMcpTool, serveMcpServer, z, type McpToolResult } from "../../../adapters/mcp/mcp-tool.ts";
import { TOOL_OUTPUT_BUDGET } from "../../../shared/tool-output.ts";
import { WORKSPACE_PATH } from "../../../domain/work/workspace.ts";
import { MAX_IMAGE_BYTES, sniffMimeType } from "../../../adapters/github/issue-images.ts";
import { hardenCredentialHolder } from "../lib/harden.ts";

function log(message: string): void {
  console.error(`[atomaton-files] ${message}`);
}

hardenCredentialHolder(log);

/** What this program can be started as, and the only two values `--mode` has. */
type Mode = "readwrite" | "readonly";

/**
 * Stop before serving anything, saying why on stderr.
 *
 * Exit 2 rather than 1, the same as every other server here that refuses its own
 * arguments: 1 is a tool call that failed, and this is a server that never started.
 */
function refuseStart(reason: string): never {
  console.error(`[atomaton-files] ${reason}`);
  process.exit(2);
}

/**
 * The mode from the command line, which is required and must be exactly one value.
 *
 * Read by hand rather than with `parseArgs`, because the three failures worth
 * distinguishing — no `--mode`, more than one, a value that is not a mode — each get a
 * sentence naming what to pass, and a thrown parse error names the argv position
 * instead.
 */
function modeFrom(argv: readonly string[]): Mode {
  const spelled = argv.filter((arg) => arg === "--mode" || arg.startsWith("--mode="));
  if (spelled.length !== 1) {
    refuseStart(
      `--mode must be given exactly once, and this start gave it ${spelled.length} time(s). ` +
        "Pass `--mode readwrite` or `--mode readonly`: which tools this server offers is what the " +
        "mode decides, so a start that does not name one would be a server guessing at which of the " +
        "two entries started it — and a read-only entry that guessed wrong can change files.",
    );
  }
  const given = spelled[0] as string;
  const value = given.includes("=")
    ? given.slice(given.indexOf("=") + 1)
    : (argv[argv.indexOf(given) + 1] ?? "");
  if (value !== "readwrite" && value !== "readonly") {
    refuseStart(
      `--mode '${value}' is not a mode this server has. It has two: 'readwrite', which offers ` +
        "read, grep, glob, edit, write and list, and 'readonly', which offers the four that read.",
    );
  }
  return value;
}

/** The mode this process was started in, decided once at startup. */
const MODE: Mode = modeFrom(Bun.argv.slice(2));

/**
 * What a write attempt is answered with in `readonly` mode.
 *
 * Leaving `edit` and `write` out of the tool list is the first latch; this is the
 * second, in the handler that would otherwise write. A call that reaches it is a call
 * the advertised list did not offer, and the answer says what this server is rather
 * than reporting a change it did not make.
 */
const READONLY_REFUSAL =
  "This server was started with `--mode readonly`, so it cannot change a file: `edit` and `write` " +
  "are not offered here and neither is performed. An agent that may change the tree, or one started " +
  "as `files`, is the one to make this change.";

/**
 * How many links one path may be resolved through, which is the depth the kernel stops
 * following them at. Past it the path is refused rather than answered: a loop that
 * `realpathSync` will not resolve is not a path anything here can safely bound.
 */
const MAX_LINK_HOPS = 40;

/**
 * A path with every symlink in it resolved, whether or not the path itself exists.
 *
 * `realpathSync` answers for a path that is there. It refuses one that is not — and
 * that refusal covers two different shapes which have to be told apart, because only
 * one of them is safe to append lexically. A shape that is a symlink with no file
 * behind it (a dangling link) is the one a write follows out of the tree: the link is
 * in the tree and the file it creates is not. So a component `realpathSync` refuses is
 * `lstat`ed, and when it is a link its target is resolved against the link's own
 * directory and the same question asked of the result, bounded at the depth the kernel
 * itself stops following links.
 *
 * Only a component that is not there at all is appended lexically, and that tail cannot
 * hide a link: no component of it exists, so none of it is a symbolic link, and a write
 * under a parent that cannot be opened fails at the IO rather than reaching through it.
 *
 * What this does not cover is an ancestor the kernel refuses to read -- a directory
 * without execute permission, EACCES -- because nothing can be resolved through it.
 * That case ends as an error with no content, which is the answer this check wants,
 * so what is left uncovered is a reach discipline rather than a hole in a boundary.
 *
 * A second uncovered case is the tree changing between this call and the IO that
 * follows it (TOCTOU), which is deliberately out of scope here.
 */
function canonize(path: string, hops = 0): string {
  const tail: string[] = [];
  let at = path;
  for (;;) {
    try {
      return resolve(realpathSync(at), ...tail);
    } catch {
      // Not resolvable as a whole. Whether that is "a link to nothing" or "not there"
      // decides the answer, and only the component itself can say which.
    }
    const link = linkTarget(at);
    if (link !== null) {
      if (hops >= MAX_LINK_HOPS) {
        throw new Error(`'${path}' cannot be resolved: too many levels of symbolic links.`);
      }
      const target = isAbsolute(link) ? link : resolve(dirname(at), link);
      return canonize(resolve(target, ...tail), hops + 1);
    }
    const above = dirname(at);
    if (above === at) return resolve(at, ...tail);
    tail.unshift(basename(at));
    at = above;
  }
}

/** What the symlink at `path` points at, or null when what is there is not a link. */
function linkTarget(path: string): string | null {
  try {
    return lstatSync(path).isSymbolicLink() ? readlinkSync(path) : null;
  } catch {
    return null;
  }
}

/**
 * Where this server will look.
 *
 * The work tree, and the shared workspace. The official server was given the work tree
 * alone, so `/tmp/atomaton-workspace` was reachable from the shell and from nothing
 * else — while the prompt template told every agent it was "an ordinary directory, on
 * the same filesystem, at the same path for every tool". That sentence is true now.
 *
 * Canonicalized once, at startup: the comparison in `within` is between two resolved
 * paths, so the roots have to be resolved the same way a path handed in is.
 */
const ROOTS = [resolve(process.cwd()), WORKSPACE_PATH].map(canonize);

/** Lines returned by one `read` when the caller does not say. */
const DEFAULT_READ_LINES = 400;

/** Matching lines reported by one `grep` when the caller does not say. */
const DEFAULT_MAX_MATCHES = 60;

/**
 * A path inside one of the roots, or an error naming what is allowed.
 *
 * Resolved before comparing, so `../` cannot walk out of the tree; canonicalized
 * before comparing, so a symlink inside the tree cannot land outside it -- the lexical
 * step alone checks the spelling of a path, never where it ends up. Compared with a
 * separator appended so that `/tmp/atomaton-workspace-other` does not pass as the
 * workspace.
 *
 * **What comes back is the path the caller then reads, writes or lists with, and that
 * is the whole reason this one check binds the IO** rather than merely describing the
 * argument it was given. The consequence worth knowing: a write through a symlink
 * inside the tree lands at the file the link names — which, the link being inside the
 * tree, is a place this function has already checked.
 */
function within(path: string): string {
  const full = isAbsolute(path) ? resolve(path) : resolve(process.cwd(), path);
  const real = canonize(full);
  const inside = ROOTS.some(
    (root) => real === root || real.startsWith(root.endsWith(sep) ? root : root + sep),
  );
  if (!inside) {
    throw new Error(
      `'${path}' is outside the directories this tool can reach. They are: ${ROOTS.join(", ")}.`,
    );
  }
  return real;
}

/** How a path is shown back: relative to the work tree when it is inside it. */
function shown(full: string): string {
  const rel = relative(process.cwd(), full);
  return rel && !rel.startsWith("..") ? rel.split(sep).join("/") : full;
}

/** Whether `one` holds `other` as a strict subtree -- other sits beneath it, not at it. */
function contains(one: string, other: string): boolean {
  const rel = relative(one, other);
  return rel !== "" && !isAbsolute(rel) && !rel.split(sep).includes("..");
}

const READ_SCHEMA = z.object({
  path: z
    .string()
    .describe(
      "File to read. Relative to the working directory, or absolute. A line or a range may be written into it -- `src/x.ts:120-260`, both ends included -- and then no other argument is needed. A character position may follow the line as `src/x.json:1@5001`, which is how a line too wide for one result is continued.",
    ),
  offset: z
    .number()
    .int()
    .min(1)
    .optional()
    .describe(
      "First line to return, counting from 1. Default 1. To continue a read that stopped early, pass the offset its result named.",
    ),
  limit: z
    .number()
    .int()
    .min(1)
    .optional()
    .describe(
      `How many lines to return. Default ${DEFAULT_READ_LINES}. A larger number is clipped by the size budget, and the result says how far it actually got.`,
    ),
});

/**
 * A range written into the `path` argument: `src/x.ts:120-260`, or `src/x.ts:120` for
 * everything from there.
 *
 * One argument, because it is the only one that survives: a caller that loses the rest
 * of a call still sends `path` (#644, #658 -- their recorded calls held nothing else,
 * so there was no `offset` for the server to honour). It is also the notation this
 * project writes a place in, `path/file.ts:42`, so it is one a caller already uses.
 *
 * A file may hold a colon in its name: `read` tries the literal path first and only
 * reads the tail as a range when no such file exists. Hence null, rather than a guess,
 * when the tail is not one.
 *
 * `@` is a character position inside the line it follows -- `src/x.json:1@5001` starts
 * the first line at its 5,001st character. It exists because one line can be wider than
 * a whole result: the continuation of such a line is a position no line number can
 * name, and it is written in `path` for the same reason the range is (#607, #658).
 */
function rangeInPath(arg: string): { path: string; offset: number; limit?: number; column?: number } | null {
  const at = arg.lastIndexOf(":");
  if (at <= 0) return null;
  const found = /^([1-9]\d*)(?:@([1-9]\d*))?(?:-([1-9]\d*))?$/.exec(arg.slice(at + 1));
  if (!found) return null;
  const from = Number(found[1]);
  const column = found[2] === undefined ? undefined : Number(found[2]);
  const to = found[3] === undefined ? undefined : Number(found[3]);
  if (to !== undefined && to < from) {
    throw new Error(`'${arg}' is not a range: it ends at line ${to}, before line ${from}.`);
  }
  return { path: arg.slice(0, at), offset: from, limit: to === undefined ? undefined : to - from + 1, column };
}

/**
 * Lines of a file, numbered, and how to get the rest.
 *
 * Numbered because every error a compiler emits and every other tool here speaks in
 * line numbers, and a range asked for by line is unusable when what comes back is not.
 */
function readFile(a: z.infer<typeof READ_SCHEMA>): McpToolResult {
  const named = within(a.path);
  // The literal path wins: a file whose name holds a colon is that file, and the range
  // form is a reading of it only when no such file exists.
  const range = existsSync(named) ? null : rangeInPath(a.path);
  const full = range ? within(range.path) : named;
  if (!existsSync(full)) throw new Error(`'${a.path}' does not exist.`);
  if (statSync(full).isDirectory()) throw new Error(`'${a.path}' is a directory. Use list.`);

  // A picture comes back as a picture, which the server this replaces did through a
  // separate `read_media_file`. One tool rather than two, because the caller asking
  // for a screenshot is asking to read a file and should not have to know in advance
  // which kind it is. The type is sniffed from the bytes, not taken from the
  // extension: a file named `.png` holding something else is what a provider rejects.
  const bytes = new Uint8Array(readFileSync(full));
  const mimeType = sniffMimeType(bytes);
  if (mimeType) {
    const data = Buffer.from(bytes).toString("base64");
    if (data.length > MAX_IMAGE_BYTES) {
      throw new Error(`'${a.path}' is too large an image to include (${bytes.length} bytes).`);
    }
    log(`read ${shown(full)} as ${mimeType}, ${bytes.length}B`);
    return { text: `Image ${shown(full)} (${mimeType}).`, images: [{ type: "image", data, mimeType }] };
  }

  const lines = readFileSync(full, "utf8").split("\n");
  // A trailing newline leaves one empty last element, which is not a line of the file.
  if (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();

  const total = lines.length;
  const from = a.offset ?? range?.offset ?? 1;
  // Where a read starts inside its first line: 1 for the whole line, and the position a
  // split line's marker named for the next window of it.
  const column = range?.column ?? 1;
  if (total === 0) return { text: `${shown(full)} is empty.` };
  if (from > total) throw new Error(`'${a.path}' has ${total} lines; offset ${from} is past the end.`);
  const startsAt = lines[from - 1] ?? "";
  if (column > 1 && column > startsAt.length) {
    throw new Error(
      `line ${from} of '${a.path}' is ${startsAt.length} characters; character ${column} is past its end.`,
    );
  }

  const wanted = Math.min(a.limit ?? range?.limit ?? DEFAULT_READ_LINES, total - from + 1);
  const out: string[] = [];
  let used = 0;
  let last = from - 1;
  // Set when the line this read starts on is wider than the whole budget, so what comes
  // back of it is a window: `next` is the character the marker continues from.
  let split: { line: number; next: number; of: number } | null = null;
  for (let i = 0; i < wanted; i += 1) {
    const at = from + i;
    const whole = lines[at - 1] ?? "";
    // Only the first line shown is entered part-way: a column is a position in one line,
    // and every line after it is taken from its own start.
    const text = at === from ? whole.slice(column - 1) : whole;
    const numbered = `${at}\t${text}`;
    // The budget, rather than the line count, is usually what stops this. Both are
    // reported the same way, because to the caller they are the same event.
    if (used + numbered.length + 1 <= TOOL_OUTPUT_BUDGET) {
      out.push(numbered);
      used += numbered.length + 1;
      last = at;
      continue;
    }
    // Nothing is shown yet, so this one line alone is wider than the whole budget. No
    // line position gets past it -- the marker used to name the offset it had just been
    // given, so the answer was `lines 1-0 of 1`, an empty body and `Continue with
    // read(path: "...:1")`, and no read ever advanced (#1060). A window of its
    // characters is what the budget can afford instead, and the marker below continues
    // from the character after the window.
    if (out.length === 0) {
      const prefix = `${at}\t`;
      const cut = (shown: number) =>
        ` ... [line ${at} cut for display: characters ${column}-${column + shown - 1} of ${whole.length}]`;
      // Two takes, because the cut marker is part of the line and its length depends on
      // the numbers in it: the second is the one measured against the marker it prints.
      // Both are under `text.length`, since reaching this branch at all means the whole
      // line was wider than the budget.
      const room = Math.max(1, TOOL_OUTPUT_BUDGET - prefix.length - 1);
      const take = Math.max(1, TOOL_OUTPUT_BUDGET - prefix.length - cut(room).length - 1);      out.push(`${prefix}${text.slice(0, take)}${cut(take)}`);
      last = at;
      split = { line: at, next: column + take, of: whole.length };
    }
    break;
  }

  // A `path` rather than an added `offset`, because every recorded failure of this
  // marker -- #607, #627, #644, #658 -- is a call whose second argument never reached
  // the server: an instruction to add one is an instruction that caller cannot follow.
  // The offset form stays named for a caller that can add one, since it is shorter.
  const more = split
    ? `\n\n[line ${split.line} is longer than one result: characters ${column}-${split.next - 1} of ${split.of} are above${split.line < total ? `, with ${total - split.line} line(s) after it` : ""}. Continue with read(path: "${shown(full)}:${split.line}@${split.next}").]`
    : last < total
      ? `\n\n[${total - last} more lines. Continue with read(path: "${shown(full)}:${last + 1}"), or add offset: ${last + 1} to this call.]`
      : "";
  log(`read ${shown(full)} ${from}-${last}/${total}${split ? `, line ${split.line} split at character ${split.next}` : ""}`);
  return { text: `${shown(full)} lines ${from}-${last} of ${total}\n\n${out.join("\n")}${more}` };
}

/**
 * A `path` the caller sent as the JSON text of an array, turned back into an array.
 *
 * `path` takes one place or several, and the schema emits an `anyOf` — a string or an
 * array. Weaker models read that and, reaching for "several", send the array
 * *serialised*: `'["src/shared","src/adapters"]'`. The `string` arm accepts that, so
 * the whole text arrives at `grep` as one path and the failure it gets back names a
 * file that does not exist, which reads as a bad path rather than an unsupported
 * argument. The array form itself is fine — this repairs the one shape the `anyOf`
 * invites and a string arm then swallows. Same tolerance, and same reason, as
 * `stringArray`/`positiveInt` in `adapters/mcp/mcp-tool.ts`.
 *
 * Only a string that *is* a JSON array of strings is converted; every other string,
 * including one that merely looks like a path, is left alone.
 */
function serialisedPathList(value: unknown): unknown {
  if (typeof value !== "string") return value;
  const text = value.trim();
  if (!text.startsWith("[") || !text.endsWith("]")) return value;
  try {
    const parsed: unknown = JSON.parse(text);
    return Array.isArray(parsed) && parsed.every((one) => typeof one === "string") ? parsed : value;
  } catch {
    return value;
  }
}

const GREP_SCHEMA = z.object({
  pattern: z.string().describe("Extended regular expression, as `grep -E` reads it."),
  path: z
    .preprocess(serialisedPathList, z.union([z.string(), z.array(z.string()).min(1)]))
    .describe(
      "File or directory to search, or several of them. Required, with no default: `path: \".\"` is the whole working tree, which is the one spelling node_modules and .git are skipped under, and exclude: [] is how those two are searched too. A narrower path is searched exactly as named, with no default skip.",
    ),
  glob: z
    .string()
    .optional()
    .describe(
      "Only search files whose name matches this shell glob, such as `*.ts` -- matched against the file name. A glob with a `/` in it, e.g. `src/**/*.ts`, matches whole file paths below the search instead, like the `glob` tool: the files are resolved first, so an empty answer names the glob, never an untested pattern. Hidden directories participate the same way there, under the same skips.",
    ),
  exclude: z
    .array(z.string())
    .optional()
    .describe(
      "Skip files and directories whose name matches any of these globs, such as `node_modules` or `*.min.js`. A list passed here replaces the defaults, so `exclude: []` skips nothing: it is how a `path: \".\"` search reaches node_modules and .git.",
    ),
  context: z
    .number()
    .int()
    .min(0)
    .max(20)
    .optional()
    .describe("Lines of surrounding context to include with each match. Default 0."),
  max_matches: z
    .number()
    .int()
    .min(1)
    .optional()
    .describe(`How many lines to show. Default ${DEFAULT_MAX_MATCHES}. With context set, the surrounding lines count towards it. When the limit is not reached the count line reports how many lines matched in total; when it is, the count says "at least" and the result says the total is not known.`),
  case_sensitive: z.boolean().optional().default(true).describe("Match case. Default true."),
});

/**
 * What a whole-tree search -- `path: "."` -- skips before the caller's own exclusions apply.
 *
 * The whole tree is the spelling whose volume the caller did not choose, and its noise
 * is the server's to keep out: measured on #607 and #627, a pattern-only call answered
 * with `node_modules/` rows on the matches it did want, truncating the result before
 * them. The two directories here are machine-written on every tree an agent meets;
 * `node_modules` is third-party packages and `.git` is the repository's own history, and
 * neither is what a content search is looking for.
 *
 * The default does not reach a caller that named a narrower place: what it names is what
 * is searched, and `path: ["node_modules"]` still works exactly as asked. And an
 * explicit `exclude` replaces these entirely -- `exclude: []` is a named, tested opt-out,
 * the way back to searching both directories, not an error.
 */
const DEFAULT_SKIPS = ["node_modules", ".git"];

/**
 * Content search, with the file and line on every match.
 *
 * `grep -E` rather than ripgrep: ripgrep is not on the runner image, and installing it
 * on every run to gain speed on a repository this size would be paying for something
 * nobody has measured wanting.
 */
function grepFiles(a: z.infer<typeof GREP_SCHEMA>): McpToolResult {
  const asked = Array.isArray(a.path) ? a.path : [a.path];
  const limit = a.max_matches ?? DEFAULT_MAX_MATCHES;

  const fulls = asked.map((one) => within(one));
  // grep is given relative paths so that it prints relative paths, rather than being
  // given absolute ones and having the prefix cut off afterwards. Cutting at the first
  // colon is what a line like `C:\repo\file.ts:9:...` breaks, and the runner being
  // Linux is not a reason to write something that is wrong anywhere else.
  const places = fulls.map((full) => {
    const rel = relative(process.cwd(), full);
    return {
      full,
      spelled: rel === "" ? "." : rel.startsWith("..") ? full : rel.split(sep).join("/"),
    };
  });
  const targets = places.map((one) => one.spelled);

  // The skip set, decided before the flags are: a caller's own `exclude` replaces the
  // defaults rather than extending them, so `exclude: ["min.js"]` searches node_modules
  // -- a surprise is only ever a surprise once, and this way it is named in the result.
  // The defaults apply to the whole-tree search only, because that is the shape whose
  // volume a caller did not choose; everything else is bound by what it named. `path` is
  // required now, so the whole tree is a spelling rather than an absence: every place
  // named has to be the working directory itself, which is `"."` however it is written
  // and never `["node_modules"]`. (A call mixing `.` with a narrower place is not the
  // whole tree, since it named something the defaults would then be filtering.)
  const tree = within(".");
  const defaultsApply = a.exclude === undefined && fulls.every((full) => full === tree);
  const skips = a.exclude?.length ? a.exclude : defaultsApply ? DEFAULT_SKIPS : [];
  const skipNote = defaultsApply
    ? " (node_modules and .git skipped; pass exclude: [] to search everything)"
    : "";

  // A glob with a `/` in it is a path shape (`src/**/*.ts`), and grep cannot take one:
  // `--include` matches file names only, so a path-shaped glob read as "files named
  // like this", named none, and the search answered No match with the pattern never
  // tried (#723, twice in one run). This branch resolves the shape over the search's
  // own targets, matched as whole paths the way the `glob` tool matches, and hands
  // grep the files it named as operands. A name glob (`*.ts`) stays on --include, the
  // filter it has always been.
  const glob = a.glob;
  const pathGlob = glob !== undefined && glob.includes("/");
  let chunks: string[][] | undefined;
  if (pathGlob) {
    const globber = new Bun.Glob(glob);
    // The walk applies the skips itself, before any search runs, so an empty set is
    // attributable: the message can name the filter that emptied it, instead of a No
    // match that only looks like the pattern's verdict.
    const skipGlobs = skips.map((skip) => new Bun.Glob(skip));
    const isSkipped = (path: string) =>
      skipGlobs.some((skip) => path.split("/").some((part) => skip.match(part)));
    const named = new Set<string>();
    let skipped = 0;
    for (const target of targets) {
      const at = within(target);
      if (!existsSync(at)) {
        // The name branch lets grep say this, its exit 2 wrapping the miss; the walk
        // never reaches grep, so it says the same thing itself.
        throw new Error(`grep failed: '${target}' does not exist`);
      }
      if (!statSync(at).isDirectory()) {
        // A file named as a place is its own operand, matched as the path it is
        // spelled at -- `path: "src/one.ts"` with `glob: "**/*.ts"` keeps it.
        if (isSkipped(shown(at))) skipped++;
        else named.add(shown(at));
        continue;
      }
      // Candidates are spelled from the working directory, the way grep prints them,
      // which is the frame the pattern is matched against; a place spelled twice
      // searches its files once.
      // #728, the same hole glob had: hidden trees were not walked, and the failure
      // was quiet -- an empty answer read as the glob's verdict. The skips above are
      // what keeps .git out -- exactly the names the flags keep out of the name
      // branch -- and `exclude: []` reaches it here the same way the whole-tree
      // `path: "."` search always could.
      for (const hit of globber.scanSync({ cwd: at, onlyFiles: true, dot: true })) {
        const path = shown(resolve(at, hit));
        if (isSkipped(path)) {
          skipped++;
        } else named.add(path);
      }
    }
    if (named.size === 0) {
      // The one thing the name filter cannot say, and the reason the walk filtered
      // rather than grep: whether nothing was searched because the glob named no
      // file, or because every file it named was skipped.
      return skipped > 0
        ? {
            text: `No file matches ${glob} under ${targets.join(", ")}: all ${skipped} file(s) it named were skipped${defaultsApply ? skipNote : `, and the skip list was: ${skips.join(", ")}`}.`,
          }
        : {
            text: `No file under ${targets.join(", ")} matches the glob ${glob}, so the pattern was never tried -- the glob is the empty part, not the search. Drop it, or spell it to the files this pattern is in.`,
          };
    }
    // One argv each, every chunk well under ARG_MAX, so a tree of any size stays a
    // series of ordinary greps rather than one command line that cannot be taken.
    const CHUNK_BYTES = 120 * 1024;
    chunks = [];
    let bytes = 0;
    for (const path of named) {
      const current = chunks[chunks.length - 1];
      if (current && bytes + path.length + 1 <= CHUNK_BYTES) {
        current.push(path);
        bytes += path.length + 1;
      } else {
        chunks.push([path]);
        bytes = path.length;
      }
    }
  }

  // -H holds the file name on the answer no matter how the search resolved: GNU grep
  // omits the prefix when its operand list comes down to a single file -- `path: "one.ts"`,
  // and a path-glob whose walk named exactly one (#729) -- and the format promises file,
  // line and text on every match. A directory operand prefixed anyway, so no other shape
  // ever showed it.
  const args = ["-E", "-n", "-H", "-I", "-r"];
  if (!a.case_sensitive) args.push("-i");
  if (a.context) args.push(`-C${a.context}`);
  if (glob && !pathGlob) args.push(`--include=${glob}`);
  // Both forms per pattern, because a caller writing `node_modules` means the
  // directory and one writing `*.min.js` means the files, and asking which they meant
  // is a round trip to learn something neither of them cares about. The path-glob
  // branch skips these flags on purpose: it applies the same names during its walk,
  // and a filter that can empty the set has to be the one that says so.
  if (!pathGlob) {
    for (const skip of skips) {
      args.push(`--exclude=${skip}`, `--exclude-dir=${skip}`);
    }
  }
  // `-m` is per file, not per search, so it does not bound the answer -- a hundred
  // files each stopping at the limit still returns a hundred times it. The bound that
  // holds is the slice below; this only stops one pathological file filling the buffer.
  // It also decides what the count line can claim: a file that reached this many lines
  // was cut by the search itself, so from that point the count is a lower bound.
  args.push(`-m${limit + 1}`, "-e", a.pattern, "--");

  // grep searches each operand in turn and keeps no record of the places it has
  // already reached, so an operand sitting inside another operand's subtree was
  // searched twice over (#919): named as the file it is, and again when the
  // recursion of the one holding it reached it. The count said one more than the
  // tree agreed to, with no line in the answer to blame. An operand is dropped
  // only when the traversal of the operand holding it reaches it -- a hold alone
  // proves less, and two shapes that drop would have swallowed answers back:
  //   - a place that does not exist stays on the argv, because the miss is grep's
  //     to report (the path-glob branch says the same by throwing) and a silent
  //     whole-tree answer would have read as the tree agreeing to it;
  //   - a place the skip flags keep out of the traversal stays too: a name a skip
  //     glob matches is a descent --exclude-dir stops for directories and
  //     --exclude for the file's own, so what sits behind that name is reached
  //     only by the operand naming it, and the flags still apply to it.
  // Operands naming the identical place stay doubled, the way shell grep doubles
  // them, and that shape is this ticket's out. The walk above (a path-shaped glob)
  // needs none of this: it names files by whole path into a Set, which is already
  // the union, and a file named directly is searched even when the glob would keep
  // its siblings out.
  let batches: string[][];
  if (chunks) {
    batches = chunks;
  } else {
    // Tested the way the walk branch tests its own candidates: per path name,
    // the name the two flag forms match, not which spelling reached it.
    const skipGlobs = skips.map((skip) => new Bun.Glob(skip));
    const reached = (holder: string, one: string): boolean => {
      const rel = relative(holder, one);
      return rel !== "" && rel.split(sep).every((part) => !skipGlobs.some((skip) => skip.match(part)));
    };
    batches = [
      places
        .filter((one, i) => {
          // Not held: grep gets it, as the only place its answers can come from.
          const holder = places.find((other, j) => j !== i && contains(other.full, one.full));
          if (!holder) return true;
          // Held but missing: the miss is grep's to name, not ours to swallow.
          if (!existsSync(one.full)) return true;
          // Held and present: dropped only when the traversal reaches it.
          return !reached(holder.full, one.full);
        })
        .map((one) => one.spelled),
    ];
  }

  // grep exits 1 for "no matches", which is an answer rather than a failure. Anything
  // above that is the tool failing, and saying so matters: a broken search and a clean
  // repository return the same empty result otherwise.
  let found: string[] = [];
  for (const operands of batches) {
    const run = spawnSync("grep", [...args, ...operands], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    if (run.error) throw new Error(`grep could not be run: ${run.error.message}`);
    if (run.status !== null && run.status > 1) {
      throw new Error(`grep failed (exit ${run.status}): ${(run.stderr || "").trim() || "no output"}`);
    }
    found = found.concat((run.stdout || "").split("\n").filter((line) => line.length > 0));
  }

  // The case rule this search actually applied, in the answer rather than only in the
  // argument that set it. `case_sensitive` is optional and defaults to true, so a
  // caller who meant `case_sensitive: false` and a caller who never thought about it
  // get the same list of lines and no way to tell which happened -- and the wrong guess
  // is invisible in a result that reads like a complete answer: "no such line" rather
  // than "a line spelled with other capitals".
  const caseNote = a.case_sensitive ? "case-sensitive" : "case-insensitive";

  if (found.length === 0) {
    return {
      text: `No match for ${a.pattern}${a.glob ? ` in ${a.glob} files` : ""} under ${targets.join(", ")}${skipNote} (${caseNote}).`,
    };
  }

  const kept: string[] = [];
  let used = 0;
  const firstLineCut = 2000;
  for (const line of found.slice(0, limit)) {
    if (used + line.length + 1 > TOOL_OUTPUT_BUDGET) {
      // The first matching line alone is wider than the whole output budget, as a
      // minified bundle's line is. Showing nothing keeps the budget, but then the body
      // is empty while the search did match, and the count line and the truncation note
      // disagree about it: a caller reading "0" there takes it as no match and stops
      // searching. A cut of that one line is what the budget can afford, and the marker
      // says how much of it is missing. Only the first line: once a line has been shown,
      // the budget really is spent.
      if (kept.length === 0) {
        const head = `${line.slice(0, firstLineCut)} ... [line truncated for display: showing first ${firstLineCut} of ${line.length} chars]`;
        kept.push(head);
        used += head.length + 1;
        continue;
      }
      break;
    }
    kept.push(line);
    used += line.length + 1;
  }

  const dropped = found.length - kept.length;
  // Whether the search's own cap was reached. `-m limit+1` is per file, so one file with
  // more matches than that made grep stop emitting: from here on `found` is a lower
  // bound, and the number that follows is not a total anything here can know (#1060).
  // Below the cap nothing was cut short, so it is the total exactly.
  const capped = found.length > limit;
  const note = capped
    ? `\n\n[max_matches ${limit} reached, so the count above is a lower bound rather than the total. Narrow the pattern, set glob, or raise max_matches.]`
    : dropped > 0
      ? `\n\n[${dropped} or more further lines. Narrow the pattern, set glob, or raise max_matches.]`
      : "";
  // Lines, not matches: with context set, most of them are the lines around one.
  const what = a.context ? "line(s), match and context," : "matching line(s)";
  // The count is what the search found, not what the budget left: the note below counts
  // the same lines, so a count of shown lines made the two numbers disagree -- "0
  // matching line(s)" beside "4 or more further lines" -- and the smaller one reads as
  // no match. Shown + dropped is found, whichever of them is zero. A capped count says
  // "at least", because the cap is what stopped the search counting.
  log(`grep ${a.pattern} -> ${capped ? "at least " : ""}${found.length} matched, ${kept.length} shown${dropped > 0 ? `, ${dropped} dropped` : ""}`);
  return { text: `${capped ? "at least " : ""}${found.length} ${what} under ${targets.join(", ")}${skipNote} (${caseNote}):\n\n${kept.join("\n")}${note}` };
}

const GLOB_SCHEMA = z.object({
  pattern: z
    .string()
    .describe(
      "Glob over paths, such as `src/**/*.ts`. Matched against the path relative to `path`. Hidden directories are searched too, so `**` reaches `.github/`; the one place never searched is `.git`, whatever the pattern names.",
    ),
  path: z.string().optional().describe("Directory to search under. Default: the working directory."),
});

/** File names matching a glob, most recently changed first. */
function globFiles(a: z.infer<typeof GLOB_SCHEMA>): McpToolResult {
  const root = within(a.path ?? ".");
  const found: { path: string; at: number }[] = [];
  // dot: true is what made hidden trees reachable (#728 -- dot: false made every
  // wildcard stop at them, and a caller counting files of a kind read the short list
  // as the complete set). The walk is not filtered by the flag either way, so the one
  // entry a name answer never wants is dropped here: .git is machine-written history,
  // and a `**/*`-shaped answer would spend its output budget on it before anything
  // from the tree, on every call, in every repository.
  for (const hit of new Bun.Glob(a.pattern).scanSync({ cwd: root, onlyFiles: true, dot: true })) {
    // Filtered on the path the hit resolves to, because the scan spells hits relative
    // to the root: naming .git as `path` emits bare names that carry no segment to
    // skip (#730 review), and the skip holds unconditionally -- as the schema says,
    // "never searched, whatever the pattern names" -- so the call answers nothing
    // rather than walking history. shown() spells every segment with "/", the
    // spelling the answer itself uses, wherever the file sits; a name merely
    // containing ".git" -- `foo.git`, `some.gitignore` -- stays, because the test is
    // on whole segments.
    const full = resolve(root, hit);
    const spelled = shown(full);
    if (spelled.split("/").includes(".git")) continue;
    try {
      found.push({ path: spelled, at: statSync(full).mtimeMs });
    } catch {
      // Gone between the scan and the stat. Not an error: it is simply not there.
    }
  }
  if (found.length === 0) return { text: `No file matches ${a.pattern} under ${shown(root)}.` };

  // Most recently changed first: the file somebody is working on is the one being
  // looked for, and alphabetical order buries it among its neighbours.
  found.sort((x, y) => y.at - x.at);
  const kept: string[] = [];
  let used = 0;
  for (const { path } of found) {
    if (used + path.length + 1 > TOOL_OUTPUT_BUDGET) break;
    kept.push(path);
    used += path.length + 1;
  }
  const dropped = found.length - kept.length;
  const note = dropped > 0 ? `\n\n[${dropped} more. Narrow the pattern.]` : "";
  log(`glob ${a.pattern} -> ${kept.length}/${found.length}`);
  return { text: `${found.length} file(s), most recently changed first:\n\n${kept.join("\n")}${note}` };
}

const EDIT_SCHEMA = z.object({
  path: z.string().describe("File to change."),
  old_string: z
    .string()
    .describe("Exact text to replace, including its indentation. Must appear exactly once unless replace_all is set."),
  new_string: z.string().describe("Text to put in its place."),
  replace_all: z
    .boolean()
    .optional()
    .default(false)
    .describe("Replace every occurrence instead of requiring exactly one."),
});

/**
 * One exact replacement.
 *
 * Text that appears more than once is refused rather than taking the first: a caller
 * that meant the third has no way to say so, and a wrong edit made quietly is found
 * much later than a refusal.
 *
 * The replacement goes through a function, not a string, on purpose:
 * `String.prototype.replace` reads `$&`, `` $` ``, `$'` and `$$` in a string
 * replacement as patterns -- the whole match, the text before it, the text after it,
 * a literal dollar -- so a `new_string` that merely MENTIONED them injected the
 * file's own surroundings at the match and grew a 41-line file to 1436, silently. A
 * replacement is text, not a template, and a function's return value is taken
 * literally. `replace_all` never had the problem: `split` + `join` is already
 * literal.
 */
function editFile(a: z.infer<typeof EDIT_SCHEMA>): McpToolResult {
  if (MODE === "readonly") throw new Error(READONLY_REFUSAL);
  const full = within(a.path);
  if (!existsSync(full)) throw new Error(`'${a.path}' does not exist. Use write to create it.`);
  const before = readFileSync(full, "utf8");
  const count = before.split(a.old_string).length - 1;
  if (count === 0) {
    throw new Error(
      `That text is not in '${a.path}'. Read the file and copy the text exactly, including indentation.`,
    );
  }
  if (count > 1 && !a.replace_all) {
    throw new Error(
      `That text appears ${count} times in '${a.path}'. Include enough surrounding lines to make it unique, or set replace_all.`,
    );
  }
  const after = a.replace_all
    ? before.split(a.old_string).join(a.new_string)
    : before.replace(a.old_string, () => a.new_string);
  writeFileSync(full, after);
  const changed = a.replace_all ? count : 1;
  log(`edit ${shown(full)} x${changed}`);
  return { text: `Replaced ${changed} occurrence(s) in ${shown(full)}.` };
}

const WRITE_SCHEMA = z.object({
  path: z.string().describe("File to write. Parent directories are created."),
  content: z.string().describe("The whole contents of the file. This replaces what is there."),
});

/** Write a file whole, creating the directories above it. */
function writeWholeFile(a: z.infer<typeof WRITE_SCHEMA>): McpToolResult {
  if (MODE === "readonly") throw new Error(READONLY_REFUSAL);
  const full = within(a.path);
  mkdirSync(dirname(full), { recursive: true });
  const existed = existsSync(full);
  writeFileSync(full, a.content);
  log(`write ${shown(full)} ${a.content.length}B`);
  return { text: `${existed ? "Replaced" : "Wrote"} ${shown(full)} (${a.content.length} characters).` };
}

const LIST_SCHEMA = z.object({
  path: z.string().optional().describe("Directory to list. Default: the working directory."),
});

/** What is in a directory, one entry per line. */
function listDirectory(a: z.infer<typeof LIST_SCHEMA>): McpToolResult {
  const asked = a.path ?? ".";
  const full = within(asked);
  if (!existsSync(full)) throw new Error(`'${asked}' does not exist.`);
  if (!statSync(full).isDirectory()) throw new Error(`'${asked}' is a file. Use read.`);

  const rows: string[] = [];
  const entries = readdirSync(full, { withFileTypes: true }).sort((x, y) => x.name.localeCompare(y.name));
  for (const entry of entries) {
    if (entry.isDirectory()) {
      rows.push(`${entry.name}/`);
      continue;
    }
    let size = "";
    try {
      size = ` (${statSync(resolve(full, entry.name)).size}B)`;
    } catch {
      // Unreadable or gone; the name still answers what is here.
    }
    rows.push(`${entry.name}${size}`);
  }
  log(`list ${shown(full)} -> ${rows.length}`);
  return { text: `${shown(full)}:\n\n${rows.join("\n") || "(empty)"}` };
}

/** Every tool this program has, whether or not the mode it was started in offers it. */
const ALL_TOOLS = [
  defineMcpTool({
    name: "read",
    description:
      "Read a range of lines from a file, numbered. Write the range into path -- `src/x.ts:120-260`, both ends included, or `src/x.ts:120` to read on from there -- which is one argument; offset and limit say the same thing when you want to give them. A result that stopped early names the path to continue from, so a file of any size can be read in order without guessing. A file that holds an image comes back as an image, for an agent whose definition sets vision. Prefer this over cat, head, tail or sed through the shell, which return unnumbered text and cost a round trip.",
    schema: READ_SCHEMA,
    handler: readFile,
  }),
  defineMcpTool({
    name: "grep",
    description:
      "Search file contents for an extended regular expression, returning file, line number and the matching line. path is required and takes one place to look or several: `path: \".\"` searches the whole working tree, with node_modules and .git skipped -- say exclude: [] to search even those -- and a narrower path is searched exactly as named. Set glob to restrict which files are searched, and context to include surrounding lines. Prefer this over grep through the shell. A search says where something is, not what it means: when it finds the place, read the file around it rather than searching again with a different pattern.",
    schema: GREP_SCHEMA,
    handler: grepFiles,
    // `path` became required (#1029) because the model that was omitting it never said
    // so: an optional argument it did not emit turned every search into an unskipped
    // whole-tree one. The schema's own message for the missing key is "Invalid input",
    // which reads as a bad value rather than a missing one, so the refusal says what to
    // write instead.
    guidance: (args) =>
      args.path === undefined
        ? "grep needs `path`: name the file or directory to search, or several of them, and use " +
          '`path: "."` for the whole working tree -- the one spelling node_modules and .git are ' +
          "skipped under. There is no default path."
        : undefined,
  }),
  defineMcpTool({
    name: "glob",
    description:
      "Find files by a glob over their paths, such as src/**/*.ts, most recently changed first. Use this to find where something lives by name, and grep to find it by content. Hidden directories are searched; `.git` is never, whatever the pattern names.",
    schema: GLOB_SCHEMA,
    handler: globFiles,
  }),
  defineMcpTool({
    name: "edit",
    description:
      "Replace an exact piece of text in a file. The text must appear exactly once unless replace_all is set, so include enough surrounding lines to make it unique. Text that is absent, or found more than once, is an error rather than a guess at what was meant.",
    schema: EDIT_SCHEMA,
    handler: editFile,
  }),
  defineMcpTool({
    name: "write",
    description:
      "Write a whole file, creating parent directories. This replaces the file's contents; to change part of an existing file use edit, which cannot discard the rest by accident.",
    schema: WRITE_SCHEMA,
    handler: writeWholeFile,
  }),
  defineMcpTool({
    name: "list",
    description:
      "List a directory's entries, directories marked with a trailing slash and files with their size. Listing says where things are, which is what a search says; it is not a substitute for reading one.",
    schema: LIST_SCHEMA,
    handler: listDirectory,
  }),
];

/** The names `readonly` withholds — the pair that changes a file. */
const WRITING_TOOLS: ReadonlySet<string> = new Set(["edit", "write"]);

/**
 * Every handler, and the tools this mode advertises.
 *
 * The dispatch is built from all six even in `readonly`, where the list is four: a
 * call to a name that is not advertised then reaches the handler that answers for it,
 * and the answer says this server cannot write rather than that no such tool exists.
 * "Unknown tool: edit" is true of the advertised list and false about the program,
 * and it invites a caller to try `write` instead.
 */
const { tools: ADVERTISED, dispatch } = buildMcpTools(ALL_TOOLS);
const tools =
  MODE === "readonly" ? ADVERTISED.filter((tool) => !WRITING_TOOLS.has(tool.name)) : ADVERTISED;

async function main(): Promise<void> {
  log(`started --mode ${MODE}: offering ${tools.map((tool) => tool.name).join(", ")}`);
  await serveMcpServer({ name: "atomaton-files-mcp", version: "1.0.0", tools, dispatch, log });
}
if (import.meta.main) void main();
