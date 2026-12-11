/**
 * config-parse-sites.test.ts — one place in `src/` turns a config.yaml into values.
 *
 * ## The failure
 *
 * Five scripts parsed a config.yaml of their own, and each had invented its own answer
 * for a file that is not there and one that is there and broken — one continued as if
 * nothing were declared, one threw, one warned and continued, one said "could not
 * check". Two of those answers were wrong in the direction that matters: a config that
 * would not parse was treated as an absent one, so the credentials and the packages a
 * project declared were silently not the ones that ran.
 *
 * The repair was one reader — `readConfigFile` in `adapters/runner/config.ts`, which
 * tells `missing` from `broken` — and this is its ratchet. A sixth script that parses
 * config.yaml by hand would work, and would be a sixth answer.
 *
 * ## What this can see, and what it cannot
 *
 * It sees `Bun.YAML.parse` in the tree. It cannot see a config read some other way —
 * `JSON.parse` of a file that is not YAML, a regex, a `.get()`. Nothing here does any
 * of that, and the point is that nothing new starts to: the list below is the whole
 * set of files allowed to parse YAML at all, so the next one has to come here and say
 * why it is not the boundary.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";

const SRC = join(process.cwd(), "src");

/**
 * Every file in `src/` that parses YAML, and what it parses.
 *
 * Only the first is a config.yaml. The rest are the files that were never in scope:
 * the shipped server defaults, the delegates roster, and the generated tools files —
 * formats the core owns, each read by the module that owns it.
 */
const PARSES_YAML: Readonly<Record<string, string>> = {
  "adapters/runner/config.ts": "config.yaml, through the boundary every other reader goes through",
  "domain/machinery/shipped-servers.ts": "the shipped tools/defaults.yaml",
  "domain/machinery/delegates.ts": "the delegates roster, and the tools file it resolves against",
  "entrypoints/machinery/check-live-tools.ts": "the generated tools file",
  "entrypoints/tools/mcp/delegate.ts": "the generated tools file",
};

function sources(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) sources(path, out);
    else if (entry.name.endsWith(".ts") && !entry.name.endsWith(".test.ts")) out.push(path);
  }
  return out;
}

const FILES = sources(SRC).map((file) => relative(SRC, file).split(sep).join("/"));

describe("parsing a config.yaml", () => {
  test("there are sources to walk, so an empty tree cannot pass as a clean one", () => {
    expect(FILES.length).toBeGreaterThan(100);
  });

  test("no file outside the list parses YAML at all", () => {
    const parses = FILES.filter((file) => readFileSync(join(SRC, file), "utf8").includes("Bun.YAML.parse"));
    expect(parses.sort(), `a new YAML parse is a new answer to "what does this file mean". If it reads config.yaml, ` +
      `it belongs at the boundary in adapters/runner/config.ts; if it reads something else, say so here.`).toEqual(
      Object.keys(PARSES_YAML).sort(),
    );
  });

  // The list going stale in this direction is the one that would let the boundary grow
  // a second parse of its own: the file set above would not change.
  test("the boundary parses config.yaml in exactly one place", () => {
    const text = readFileSync(join(SRC, "adapters/runner/config.ts"), "utf8");
    expect(text.match(/Bun\.YAML\.parse/g) ?? []).toHaveLength(1);
  });

  // The five scripts that used to parse it themselves -- the pull-request checker among
  // them, which parsed the tree under `--root`. Named rather than discovered, because
  // the point is that these five go through the boundary and a sixth has to be added here.
  const BOUNDARY_CALLERS = [
    "entrypoints/machinery/merge-tool-packages.ts",
    "entrypoints/machinery/read-secret-names.ts",
    "entrypoints/machinery/validate-deliverable.ts",
    "entrypoints/machinery/write-metrics-report.ts",
    "entrypoints/machinery/write-tools-file.ts",
  ];

  test("every script that reads a config.yaml reads it through the boundary", () => {
    for (const file of BOUNDARY_CALLERS) {
      expect(FILES, `${file} moved or was renamed`).toContain(file);
      expect(readFileSync(join(SRC, file), "utf8"), `${file} does not go through readConfigFile`).toContain(
        "readConfigFile",
      );
    }
  });
});
