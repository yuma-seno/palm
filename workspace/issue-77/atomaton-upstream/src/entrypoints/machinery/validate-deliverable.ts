#!/usr/bin/env bun
/**
 * validate-deliverable.ts — checks that a tree's `.github/atomaton/` is internally
 * consistent, before a pull request that changes it can merge.
 *
 * ## The gap this closes
 *
 * Nothing checked the deliverable's own consistency at pull-request time. Atomaton
 * resolves every name in an agent's `mcp_servers` against tools.yaml and aborts
 * the whole run before a single MCP server starts if one is missing — so that
 * failure surfaced AFTER the merge, on whoever triggered the next run, rather
 * than as a red check on the pull request that introduced it.
 *
 * `tests/contract/agent-definitions.test.ts` does check that one rule, but
 * adopters never receive it: `build-dist.ts` excludes `*.test.ts` by design. And
 * `checks.jobs` in a project's `config.yaml` is exactly that — the project's own —
 * so whatever runs there is the project's pipeline, not a place to hide a rule every
 * adopter needs.
 *
 * ## Two owners, no reimplementation
 *
 * Agent definitions and tools.yaml are the core's formats, and the core already
 * validates them: `atoma validate --agent-def X.md --tools-file tools.yaml` checks
 * the parse, `mcp_servers` against the tools file, `knows_about` targets and their
 * `extra_body` reserved keys, and the hook paths the tools file
 * names — with the same code a run uses. This calls it once per agent definition
 * instead of parsing YAML again in TypeScript.
 *
 * config.yaml is delivery's own format and the core has never heard of it. That
 * half is `domain/delivery/deliverable-integrity.ts`, which likewise writes no new
 * validator: it runs the four resolvers that already exist, at pull-request time
 * instead of at merge, deploy or credential-handout time.
 *
 * ## Which tree
 *
 * `--root` is the tree to validate, and on a pull request it is a checkout of the
 * pull request's HEAD — the content that would merge. This script itself comes
 * from the default branch. The pull request's `.github/atomaton/` is data here and
 * never code: nothing under `--root` is executed, and the atoma binary is
 * downloaded by the workflow rather than taken from the tree being checked.
 *
 * ## Whose rules judge it
 *
 * The rules that can differ between releases — which keys exist, which values each
 * closed set accepts, which keys are required, which keys an entry may carry — are
 * version data, not code: they are `ConfigDeclaration` in
 * `domain/delivery/declared-config.ts`, and each release publishes its own.
 *
 * A tree of the SAME release as this script — every ordinary pull request, which
 * changes nothing about the release it is against — is judged by the rules compiled
 * into this script. Both versions are read from a release manifest: the tree's from
 * `--root`, and this script's from the tree it is running in, which is the default
 * branch checkout the workflow ran it from.
 *
 * A tree of another release — an update pull request, whose tree is newer than the
 * default branch — is judged by THAT release's declaration, fetched from the asset of
 * the tag the tree claims. The tree's claim is only which version it is: the rules come
 * from a release this repository published, bound to the tag it was downloaded by, and
 * the tree's own `config.yaml` is never consulted for them.
 *
 * Where that cannot be established — no manifest, no such release, no declaration in
 * its asset, a declaration whose version is not the tag's — the answer is exit 2. Not
 * knowing which rules apply is not the same as the tree being consistent, and a tree
 * that says nothing is never judged by this script's own rules on the grounds that
 * nothing said otherwise.
 *
 * ## Usage
 *
 *   validate-deliverable.ts [--root .] [--atoma atoma] [--report FILE] [--cannot-check FILE]
 *
 * Exit codes are three-valued because the caller has to tell two failures apart:
 *
 *   0  the deliverable is consistent
 *   1  problems found — they are printed, and written to `--report` if given
 *   2  the check could not be performed (no such root, atoma would not run)
 *
 * Both files are written on every path, exit 2 included: `--report` empty means "no problem
 * list was produced" and `--cannot-check` empty means "the check ran" (#1185). Only an ABSENT
 * file means the step never ran at all.
 *
 * `atomaton-validate-pr.yml` treats 1 as a red check handed back to the engineer. Exit 2
 * — the check did not happen — is not a broken job any more: `--cannot-check` carries the
 * sentence the check could not answer with, and `validate-pull-request.ts` turns it into a
 * failing check and a comment on the thread (#1185). A job that died here instead left the
 * person's `/<agent>` command with nothing behind it and nothing said about it, which is
 * the one state the machinery is built to avoid. Run by hand — `bun run
 * .github/scripts/validate-deliverable.ts` — it is the same check the pull request is
 * judged by.
 */
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { readConfigFile } from "../../adapters/runner/config.ts";
import { agentNamesIn, workflowFilesIn } from "../../adapters/runner/deliverable-facts.ts";
import { DEPLOYED_CONFIG_DECLARATION, configProblems } from "../../domain/delivery/deliverable-integrity.ts";
import { readConfigDeclaration, type ConfigDeclaration } from "../../domain/delivery/declared-config.ts";
import { releaseFiles } from "./lib/release-files.ts";
import { withEditableSource } from "../../domain/machinery/generated-file-hint.ts";
import { reservedServerNames, toolsFileFrom, type ToolsSection } from "../../domain/machinery/tools-file.ts";
import { defineScript } from "./lib/script-ref.ts";

export interface ValidateDeliverableArgs {
  /** Tree whose `.github/` is validated. Defaults to the working directory. */
  root?: string;
  /** The atoma binary. Defaults to `atoma` on PATH. */
  atoma?: string;
  /** File to write the problems into, one per line. Written empty when there are none. */
  report?: string;
  /**
   * File to write the reason the check could not be performed into. Written empty whenever
   * it was performed, whatever the answer — so "empty" and "absent" mean what they mean for
   * `report`: this check ran and found nothing to say, versus this check never ran.
   */
  "cannot-check"?: string;
}

export const ref = defineScript<ValidateDeliverableArgs>(import.meta.url);

/** Raised for the conditions that mean "not checked" rather than "not consistent". */
class CannotCheck extends Error {}

/**
 * The `✗ ...` lines `atoma validate` writes when it fails.
 *
 * Parsed rather than passed through whole because the rest of that output is a
 * ✓ line per thing that was fine, and this text ends up in a pull request comment
 * the engineer reads.
 *
 * A failure with no `✗` line is not silently dropped: the caller falls back to the
 * raw output, since that means the binary failed in some way `validate` does not
 * describe.
 */
export function validatorProblems(output: string): string[] {
  return output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith("✗"))
    .map((line) => line.replace(/^✗\s*/, ""));
}

/** Run `atoma validate` against one agent definition and report what it found. */
function validateAgentDefinition(atoma: string, agentDef: string, toolsFile: string, label: string): string[] {
  const proc = Bun.spawnSync({
    cmd: [atoma, "validate", "--agent-def", agentDef, "--tools-file", toolsFile],
    stdout: "pipe",
    stderr: "pipe",
  });
  const stdout = proc.stdout ? proc.stdout.toString("utf8") : "";
  const stderr = proc.stderr ? proc.stderr.toString("utf8") : "";

  // A binary that could not be started at all is not a verdict about the
  // deliverable, and must not be reported as one.
  if (proc.exitCode === null) {
    throw new CannotCheck(`could not run \`${atoma} validate\`: ${stderr.trim() || "no output"}`);
  }
  if (proc.exitCode === 0) return [];

  // Relayed with the editable source named. `atoma validate` reports on the tools file
  // it was handed, which is generated from `tools.servers` -- so an adopter who opens
  // the file the message names and fixes it there loses the fix on the next build.
  // See `domain/machinery/generated-file-hint.ts`; most messages pass through untouched.
  const found = validatorProblems(`${stdout}\n${stderr}`);
  if (found.length > 0) return found.map((problem) => `${label}: ${withEditableSource(problem)}`);
  return [`${label}: \`atoma validate\` failed without saying why: ${stderr.trim() || stdout.trim() || "no output"}`];
}

/**
 * Write the tools file this tree's config describes, and return its path.
 *
 * Both halves come from the tree under review: the project's own `tools.servers`
 * from `.github/atomaton/config.yaml`, and the shipped servers from
 * `.github/atomaton-runtime/tools/defaults.yaml`. The hook base is that same runtime
 * directory, so the paths the core then checks for existence point at the scripts
 * this pull request would deploy — which is the thing being validated.
 *
 * Spelled out rather than taken from `domain/machinery/machinery-layout.ts`, like every other
 * path in this file and for the reason its header gives: these describe the tree
 * being judged, and a pull request must not be able to redirect the judging.
 */
function writeToolsFileFor(root: string): string {
  const atomaDir = join(root, ".github", "atomaton");
  const runtimeTools = join(root, ".github", "atomaton-runtime", "tools");

  const config = readConfigFile(join(atomaDir, "config.yaml"));
  if (config.status !== "read") {
    throw new Error(
      config.status === "missing" ? `${config.path} is missing` : `${config.path} is not valid YAML: ${config.reason}`,
    );
  }
  const tools = (config.config as { tools?: ToolsSection }).tools;
  const collisions = reservedServerNames(tools);
  if (collisions.length > 0) {
    throw new Error(`\`tools.servers\` may not be named ${collisions.join(", ")} — reserved by the core`);
  }
  const out = join(mkdtempSync(join(tmpdir(), "atomaton-validate-")), "tools.yaml");
  writeFileSync(
    out,
    Bun.YAML.stringify(
      toolsFileFrom(tools, runtimeTools, join(runtimeTools, "defaults.yaml")),
      null,
      2,
    ),
  );
  return out;
}

/** The release manifest a tree keeps, repository-relative. */
const MANIFEST = [".github", "atomaton-release.json"] as const;

/**
 * The same manifest in the tree this script is running from.
 *
 * Relative, and deliberately not under `--root`: this is the release the RULES come
 * from — the default branch's, whose `.github/atomaton-runtime/scripts/` this file is
 * part of — while `--root` is the tree being judged. The workflow runs this step in
 * that checkout, and an adoption runs it from the tree it is adopting into. A process
 * started somewhere without one gets "cannot check" naming this path, rather than a
 * verdict from whatever release it happened to find.
 *
 * Spelled here rather than taken from `domain/machinery/machinery-layout.ts` for the
 * reason every path in this file is: these describe a tree, and a helper that resolves
 * against whichever tree the process was pointed at is a tree a pull request might have
 * chosen.
 */
const DEPLOYED_MANIFEST = MANIFEST.join("/");

/** Where a release carries its config declaration, repository-relative inside the asset. */
export const DECLARATION_IN_RELEASE = ".github/atomaton-runtime/config-declaration.json";

/** The release a tree says it is, or why that cannot be read. */
function versionOf(path: string, what: string): { version: string } | { why: string } {
  if (!existsSync(path)) return { why: `${path} is missing, so ${what} which release it is` };
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    return { why: `${path} could not be parsed: ${(error as Error).message}` };
  }
  const version = typeof parsed === "object" && parsed !== null ? (parsed as { version?: unknown }).version : undefined;
  if (typeof version !== "string" || version.trim() === "") return { why: `${path} carries no release version` };
  return { version: version.trim() };
}

/** The release the tree under review says it is. */
export function treeVersion(root: string): { version: string } | { why: string } {
  return versionOf(join(root, ...MANIFEST), "the tree cannot say");
}

/** The release whose rules this script is running. */
export function deployedVersion(): { version: string } | { why: string } {
  return versionOf(DEPLOYED_MANIFEST, "this script cannot say");
}

/**
 * The declaration a release asset carries, or why it cannot be trusted.
 *
 * Three things are checked before the rules are used, and each is a way for this to read
 * something other than "the declaration of the release this tree claims to be": the
 * asset's manifest must name the tag it was downloaded by, the declaration must be in
 * the asset at all, and the declaration must name that same tag. An asset that fails any
 * of them is not a weaker answer — it is no answer, and the caller stops.
 *
 * The asset comes through `lib/release-files.ts`, which is the one reader of a release
 * zip: it downloads from `UPSTREAM_REPOSITORY` by tag, and never from the tree being
 * judged.
 */
export function declarationFromRelease(
  tag: string,
  release:
    | { readonly manifest: { readonly version: string }; readonly files: ReadonlyMap<string, string> }
    | { readonly why: string },
): { declaration: ConfigDeclaration } | { why: string } {
  if ("why" in release) return { why: release.why };
  if (release.manifest.version !== tag) {
    return { why: `${tag}'s release asset says it is ${release.manifest.version}, so its rules are not ${tag}'s` };
  }
  const text = release.files.get(DECLARATION_IN_RELEASE);
  if (text === undefined) {
    return { why: `${tag}'s release asset carries no ${DECLARATION_IN_RELEASE}, so its config rules are unknown` };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    return { why: `${DECLARATION_IN_RELEASE} in ${tag}'s release asset could not be parsed: ${(error as Error).message}` };
  }
  const declaration = readConfigDeclaration(parsed);
  if (declaration === null) {
    return { why: `${DECLARATION_IN_RELEASE} in ${tag}'s release asset is not a config declaration` };
  }
  if (declaration.version !== tag) {
    return { why: `${DECLARATION_IN_RELEASE} in ${tag}'s release asset declares ${String(declaration.version)}, not ${tag}` };
  }
  return { declaration };
}

/** `declarationFromRelease` for a tag whose asset has to be downloaded first. */
function releaseDeclaration(tag: string): { declaration: ConfigDeclaration } | { why: string } {
  const release = releaseFiles(tag);
  if ("why" in release) return { why: release.why };
  return declarationFromRelease(tag, release.files);
}

/**
 * The rules this tree is judged by, or why no rules can be chosen.
 *
 * A tree of the same release as this script — every ordinary pull request, which changes
 * nothing about the release — is judged by the rules compiled into this script, which
 * costs no network call and is exactly what it was judged by before any of this existed.
 * A tree of another release is judged by that release's own declaration, downloaded from
 * the asset of the tag the tree claims.
 *
 * The tag is the tree's only say in it, and it can only send the check to a release this
 * repository published: the asset is bound to its tag by the manifest inside it and by
 * the declaration's own version. A tree claiming a release that does not exist, or one
 * that carries no declaration, is "cannot check" — never "consistent by default".
 *
 * `fetch` is a parameter so the choice is testable without a network, and so that
 * nothing outside this file decides where the rules come from.
 */
export function declarationFor(
  root: string,
  deployed: string,
  fetch: (tag: string) => { declaration: ConfigDeclaration } | { why: string } = releaseDeclaration,
): { declaration: ConfigDeclaration } | { why: string } {
  const claimed = treeVersion(root);
  if ("why" in claimed) return claimed;
  if (claimed.version === deployed) return { declaration: DEPLOYED_CONFIG_DECLARATION };
  return fetch(claimed.version);
}

function collect(root: string, atoma: string): string[] {
  if (!existsSync(root)) throw new CannotCheck(`--root ${root} does not exist`);

  // Which release the tree is, and therefore whose rules judge it — first, because
  // every problem below is an answer those rules give, and rules that cannot be
  // established are the "could not check" exit rather than a verdict.
  const deployed = deployedVersion();
  if ("why" in deployed) throw new CannotCheck(deployed.why);
  const judged = declarationFor(root, deployed.version);
  if ("why" in judged) throw new CannotCheck(judged.why);

  const atomaDir = join(root, ".github", "atomaton");
  const agentDir = join(atomaDir, "agent-definitions");
  const configFile = join(atomaDir, "config.yaml");

  // The two listings `configProblems` judges the config against, read first: a path that
  // is there and is not a directory cannot be listed, and a config judged against a
  // listing that does not exist is a verdict this script has no business giving. That is
  // the "could not check" exit, naming the helper's sentence -- not a problem line,
  // which would read as something wrong with the tree rather than with the check.
  let names: string[];
  let workflowFiles: string[];
  try {
    names = agentNamesIn(agentDir);
    workflowFiles = workflowFilesIn(join(root, ".github", "workflows"));
  } catch (error) {
    throw new CannotCheck((error as Error).message);
  }

  const problems: string[] = [];

  // The config first: it is the file every workflow reads, and a tree without one
  // is a tree where nothing else is worth reporting in detail.
  //
  // Parsed through the same reader a run uses, so "not there" and "will not parse"
  // mean here exactly what they mean everywhere else. What this reports about either
  // is unchanged: one line, in the pull request's own problem list.
  if (!existsSync(configFile)) {
    problems.push(`${configFile} is missing. Every workflow reads it.`);
  } else {
    const config = readConfigFile(configFile);
    if (config.status === "broken") {
      problems.push(`${configFile} is not valid YAML: ${config.reason}`);
    }
    if (config.status === "read" && config.config !== undefined) {
      problems.push(
        ...configProblems({
          config: config.config,
          agentNames: names,
          workflowFiles,
          declaration: judged.declaration,
        }),
      );
    }
  }

  // The core's half. Skipped only when there is nothing to hand it — which
  // `configProblems` has already reported as a problem of its own.
  //
  // The tools file is written here, from the config of the tree being validated, for
  // the same reason a run writes its own: it is not a file that exists. Validating a
  // shipped one would be validating what the template built months ago rather than
  // what this pull request's `tools.servers` says — which is how adding a server came
  // to pass validation here and then block every run.
  //
  // Into a temp directory, because `--root` on a pull request is the content under
  // review and nothing here may write to it.
  if (names.length > 0) {
    let toolsFile: string;
    try {
      toolsFile = writeToolsFileFor(root);
    } catch (error) {
      problems.push(`could not write the tools file from config.yaml: ${(error as Error).message}`);
      return problems;
    }
    for (const name of names) {
      problems.push(...validateAgentDefinition(atoma, join(agentDir, `${name}.md`), toolsFile, `${name}.md`));
    }
  }

  return problems;
}

/**
 * Write the two files the caller reads, in one place.
 *
 * Both are written on every path that reaches this function, INCLUDING the one where the
 * check could not be performed (#1185). The two are different answers carried by two files:
 * `--report` is the problem list and `--cannot-check` is the reason there is no list. An
 * absent file still means "this step did not run" for both, which is why the cannot-check
 * path writes an empty report rather than skipping it.
 */
function writeReports(opts: {
  report: string | undefined;
  cannotCheck: string | undefined;
  problems: readonly string[];
  /** Why the check could not be performed. Absent means it was, and found `problems`. */
  reason?: string;
}): void {
  if (opts.report) writeFileSync(opts.report, opts.problems.map((problem) => `${problem}\n`).join(""));
  if (opts.cannotCheck) writeFileSync(opts.cannotCheck, opts.reason === undefined ? "" : `${opts.reason}\n`);
}

function main(): void {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: {
      root: { type: "string" },
      atoma: { type: "string" },
      report: { type: "string" },
      "cannot-check": { type: "string" },
    },
  });

  const root = values.root?.trim() || ".";
  const atoma = values.atoma?.trim() || "atoma";

  let problems: string[];
  try {
    problems = collect(root, atoma);
  } catch (error) {
    if (!(error instanceof CannotCheck)) throw error;
    // BOTH files before the exit, and the report empty. The caller refuses to run without the
    // report — an absent file there means the step never ran — so writing only the reason
    // would move this failure one step later instead of ending it: the job would die at "no
    // deliverable report", with nothing on the thread, which is exactly what #1185 is about.
    // Empty is the true problem list (the check produced none), and the reason is the file
    // that says why there is no list.
    writeReports({ report: values.report, cannotCheck: values["cannot-check"], problems: [], reason: error.message });
    console.error(`[atomaton-validate-deliverable] cannot check: ${error.message}`);
    process.exit(2);
  }

  writeReports({ report: values.report, cannotCheck: values["cannot-check"], problems });

  if (problems.length === 0) {
    console.log(`The deliverable in ${root} is internally consistent.`);
    return;
  }

  console.error(`${problems.length} problem(s) in ${root}:`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

if (import.meta.main) main();
