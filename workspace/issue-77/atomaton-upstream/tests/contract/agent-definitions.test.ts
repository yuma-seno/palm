/**
 * agent-definitions.test.ts — consistency between the agent definitions and
 * the tool servers they declare.
 *
 * Atoma resolves every name in an agent's `mcp_servers` against `tools.yaml`
 * and aborts the whole run if one is missing, before a single MCP server
 * starts. That failure is invisible to typecheck, to `synth`, and to any test
 * that exercises one agent at a time.
 *
 * It has already happened once: an agent inspected only its own tool surface,
 * concluded the non-readonly `filesystem` server was unused, and removed it —
 * while `engineer.md` still depended on it for every write operation. Nothing
 * in the pipeline objected, so it merged and broke the engineer.
 *
 * ## This is the dev-time half of a pair
 *
 * The authoritative check is `atoma validate --agent-def X.md --tools-file`, which
 * `atomaton-validate-pr.yml` now runs against every agent definition a pull request
 * would merge — the core's own code, applying the same resolution a run applies.
 *
 * This test stays because it runs where that binary is not: `bun test` on a laptop
 * and in this repository's CI, against `src/` rather than the deployed tree, before
 * anything is generated. It is an approximation of the real rule — a top-level YAML
 * key scan, not a parse — and if the two ever disagree, the core is right.
 */
import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { toolDefaults } from "../../src/domain/machinery/shipped-servers.ts";
import { serversOutsideCaller } from "../../src/domain/machinery/delegates.ts";

const AGENT_DIR = join(process.cwd(), "src/content/agent-definitions");
const CONFIG = join(process.cwd(), "src/content/config.yaml");

/**
 * Every server name a run would resolve: the ones Atomaton ships, plus whatever this
 * project added.
 *
 * Both halves, because both halves are real. It read only `tools.servers` while the
 * eight shipped servers lived there; they are in `domain/machinery/shipped-servers.ts` now, and
 * a config's `servers` holds additions and overrides. Reading either alone would let
 * an agent name something that does not resolve -- which is the whole failure this
 * file exists to catch, and the one the core reports by aborting the run before a
 * single tool starts.
 *
 * Not read from a generated tools file: there is none to read. It is written per run
 * into the runner's temp directory, and checking the generator's output against a
 * definition the generator also produced would be checking it against itself.
 *
 * `hooks` needs no filtering here the way it did when this read a tools file. In the
 * config the servers are inside `tools.servers` and the file-wide declaration is
 * `tools.watch` beside them; a server called `hooks` is caught by
 * `reservedServerNames` when the file is written, which fails loudly.
 */
function declaredServers(): Set<string> {
  const config = Bun.YAML.parse(readFileSync(CONFIG, "utf8")) as {
    tools?: { servers?: Record<string, unknown> };
  };
  return new Set([...Object.keys(toolDefaults().servers), ...Object.keys(config.tools?.servers ?? {})]);
}

/** `mcp_servers` entries from one agent definition's YAML frontmatter. */
function requestedServers(agentFile: string): string[] {
  return requestedServersIn(join(AGENT_DIR, agentFile));
}

/** The same, for a definition at an arbitrary path — the delegate's live elsewhere. */
function requestedServersIn(path: string): string[] {
  const lines = readFileSync(path, "utf8").split(/\r?\n/);
  const start = lines.indexOf("mcp_servers:");
  if (start === -1) return [];

  const servers: string[] = [];
  for (const line of lines.slice(start + 1)) {
    // A comment or a blank line is not the end of the block. It used to be: the
    // loop broke on the first line that was not a list item, so a comment between
    // two entries silently truncated the list — `engineer.md`'s `atomaton_env` and
    // `delegate` were never checked, and a definition whose list began with a
    // comment checked nothing at all. The core parses this as YAML and skips both,
    // so the approximation has to as well.
    if (/^\s*#/.test(line) || line.trim() === "") continue;
    const match = /^\s+-\s+(\S+)\s*$/.exec(line);
    if (!match?.[1]) break; // first non-list, non-comment line ends the block
    servers.push(match[1]);
  }
  return servers;
}

const agentFiles = readdirSync(AGENT_DIR).filter((f) => f.endsWith(".md"));

describe("agent definitions", () => {
  test("the fixture set is non-empty", () => {
    expect(agentFiles.length).toBeGreaterThan(0);
    expect(declaredServers().size).toBeGreaterThan(0);
  });

  test.each(agentFiles)("%s declares only servers that tools.yaml defines", (agentFile) => {
    const available = declaredServers();
    const requested = requestedServers(agentFile);

    expect(requested.length).toBeGreaterThan(0);
    for (const server of requested) {
      expect(
        available.has(server),
        `${agentFile} lists mcp_servers "${server}", which tools.servers does not define. ` +
          `Atoma aborts the run on this. Available: ${[...available].sort().join(", ")}`,
      ).toBe(true);
    }
  });
});

/**
 * A shipped server nobody names is a capability the release carries and no run ever
 * starts.
 *
 * `attachments` was added to `tools/defaults.yaml` with a test file of its own and
 * named by no definition, so its tools were uncallable and the work the server
 * exists for could not be done at all. Nothing reported it, and that is the shape:
 * `atoma` starts only the servers a definition's `mcp_servers` names, so an
 * unreferenced server is not an error anywhere — it is a tool that answers
 * "Unknown tool" the first time an agent reaches for it.
 *
 * Named for the server rather than written as "every shipped server must be named by
 * somebody", because that is not the rule: `README.md` says a server nobody names
 * costs nothing, and a narrowed variant kept for one agent (`atomaton_env`) is
 * exactly that by design. What is not allowed is a server whose whole reason to
 * exist is a call some agent is meant to make.
 */
describe("a server that exists for a call an agent must make", () => {
  test("`attachments` is named by a definition, or its tools are uncallable", () => {
    const namers = agentFiles.filter((file) => requestedServers(file).includes("attachments"));
    expect(
      namers,
      "no agent definition lists `attachments` in mcp_servers, so the server never starts and " +
        "`fetch_attachment` and `publish_draft` cannot be called by any run. Name it in the definition(s) that need it.",
    ).not.toEqual([]);
    // And in the one a document is delivered from: the attachment a person posts is on
    // an issue, and `atomaton` is the agent a `/atomaton` on that issue starts.
    expect(
      namers,
      "`atomaton` does not list `attachments`, so a run started by a person on an issue cannot fetch the " +
        "document that person attached.",
    ).toContain("atomaton.md");
  });
});

/**
 * The delegate's definitions are NOT agent definitions, and this is the file that
 * says so.
 *
 * `agent-definitions/` is the namespace a PERSON dispatches from. A `.md` file
 * there is four things at once: a `/<name>` a person can type on an issue, an entry
 * in every agent's `{{COLLEAGUES_LIST}}`, a name `extract-directive.ts` accepts as a
 * handoff, and a valid value for `agents.on_config_finding`. A delegate is none of
 * them — it is started by `mcp/delegate.ts` and by nothing else, and it has no
 * `task` argument a person could supply.
 *
 * So they live under `.github/atomaton/delegates/`, with the roster that names
 * them, and this test is what keeps them there. It is a test rather than a comment
 * because the failure is silent in both directions: a definition moved back would
 * start appearing in colleague lists and as a dispatchable name, and nothing else in
 * the repository would report it.
 *
 * They moved there from `.github/atomaton-runtime/tools/delegates/`, which is a
 * build output an upgrade replaces wholesale — and `model:` is the field a project
 * most wants to change about a delegate. The second half of each message below is
 * what makes the next move fail loudly.
 */
describe("the delegate's definitions are not in the agent namespace", () => {
  const DELEGATES_DIR = join(process.cwd(), "src/content/delegates");
  const ROSTER = join(DELEGATES_DIR, "delegates.yaml");

  /**
   * Every folder the roster names, resolved — so a folder that exists and is not
   * listed is not checked, which is the same rule `resolveRoster` applies.
   */
  const listed = (): { server: string; name: string }[] => {
    const parsed = Bun.YAML.parse(readFileSync(ROSTER, "utf8")) as Record<string, string[]>;
    return Object.entries(parsed).flatMap(([server, names]) => names.map((name) => ({ server, name })));
  };

  test("no delegate folder is under agent-definitions/", () => {
    const strays = agentFiles.filter((f) => f.startsWith("delegate"));
    expect(
      strays,
      "a delegate definition under agent-definitions/ becomes a /<name> a person can dispatch, " +
        "an entry in every colleague list, and a valid agents.on_config_finding value. " +
        "Move it to src/content/delegates/.",
    ).toEqual([]);
  });

  test("the roster names folders that exist, each holding agent.md and tools.yaml", () => {
    expect(existsSync(ROSTER), "the roster must exist, or nothing starts a delegate").toBe(true);
    const entries = listed();
    expect(entries.length, "the roster must name at least one folder").toBeGreaterThan(0);
    for (const { server, name } of entries) {
      for (const file of ["agent.md", "tools.yaml"]) {
        expect(
          existsSync(join(DELEGATES_DIR, name, file)),
          `the roster lists \`${server}: ${name}\`, but ${name}/${file} does not exist. ` +
            "mcp/delegate.ts refuses to start on this, after the run has begun.",
        ).toBe(true);
      }
    }
  });

  test("each delegate's mcp_servers are the servers its tools file declares", () => {
    for (const { name } of listed()) {
      const requested = requestedServersIn(join(DELEGATES_DIR, name, "agent.md"));
      const tools = Bun.YAML.parse(
        readFileSync(join(DELEGATES_DIR, name, "tools.yaml"), "utf8"),
      ) as { servers?: Record<string, unknown> };
      const declared = Object.keys(tools.servers ?? {});
      expect(
        [...requested].sort(),
        `${name}/agent.md and ${name}/tools.yaml disagree. Atoma resolves the definition's ` +
          "mcp_servers against the tools file the sub-run is handed, and a name in one that is " +
          "not in the other is a server that does not start.",
      ).toEqual([...declared].sort());
    }
  });

  /**
   * The free tier is a property of the model a folder names, and the description a
   * caller reads is built from that field — not from the folder name. A pair whose
   * two folders name the same model would offer one tool at two prices and describe
   * both as free, which is the drift this checks for.
   */
  test("a writing folder and its read-only sibling declare the same servers", () => {
    const byName = new Map(listed().map((entry) => [entry.name, entry]));
    for (const [plain, large] of [
      ["delegate", "delegate_large"],
      ["delegate_readonly", "delegate_readonly_large"],
    ] as const) {
      expect(byName.has(plain), `${plain} must be in the roster`).toBe(true);
      expect(byName.has(large), `${large} must be in the roster`).toBe(true);
      const servers = (name: string): string[] =>
        Object.keys(
          (Bun.YAML.parse(readFileSync(join(DELEGATES_DIR, name, "tools.yaml"), "utf8")) as {
            servers?: Record<string, unknown>;
          }).servers ?? {},
        ).sort();
      expect(
        servers(large),
        `${plain} and ${large} are one role at two tiers, so they must reach the same servers. ` +
          "A caller told to try one and fall back to the other would get a different reach by " +
          "falling back, which is not the choice it was offered.",
      ).toEqual(servers(plain));
    }
  });
});

/**
 * Every agent's delegate stays inside what the agent itself holds.
 *
 * `mcp/delegate.ts` refuses a delegate whose sub-run would be handed a server the
 * calling agent does not have — at CALL time, in a run nobody is watching, as a tool
 * result the caller has to read. That refusal is right and it is late: what breaks it
 * is a line in `delegates.yaml` or in a folder's `tools.yaml`, made in a pull request
 * where a test can see it. So the same question is asked of the tree here, and the
 * pull request that would make every delegate call of an agent fail is red before it
 * merges.
 *
 * The two readers are the server's own: a definition's `mcp_servers` and a folder's
 * `tools.yaml`, compared by `serversOutsideCaller`. Introducing a second reading of
 * either here would be a second statement of the rule, and the one that drifts.
 */
describe("every agent's delegate stays inside what the agent itself holds", () => {
  const DELEGATES_DIR = join(process.cwd(), "src/content/delegates");
  const ROSTER = join(DELEGATES_DIR, "delegates.yaml");

  test("each delegate server an agent names offers only servers that agent holds", () => {
    const roster = Bun.YAML.parse(readFileSync(ROSTER, "utf8")) as Record<string, string[]>;
    let delegating = 0;

    for (const agentFile of agentFiles) {
      const holds = requestedServers(agentFile);
      for (const named of holds) {
        const folders = roster[named];
        // Not a delegate server: the roster is what says which names are, so an agent
        // naming `files` and `shell` is not a case of this test.
        if (!Array.isArray(folders)) continue;
        delegating += 1;
        for (const folder of folders) {
          const tools = Bun.YAML.parse(
            readFileSync(join(DELEGATES_DIR, folder, "tools.yaml"), "utf8"),
          ) as { servers?: Record<string, unknown> };
          const offered = Object.keys(tools.servers ?? {});
          const outside = serversOutsideCaller(holds, offered);
          expect(
            outside,
            `${agentFile} names \`${named}\`, and its folder \`${folder}\` hands the sub-run ` +
              `[${outside.join(", ")}], which ${agentFile} itself does not hold. A sub-run's servers ` +
              "must be a subset of its caller's: mcp/delegate.ts refuses that call at run time, and " +
              "the caller is told the delegate could not start.",
          ).toEqual([]);
        }
      }
    }

    // A walk that found no delegating agent would pass everything above.
    expect(
      delegating,
      "no agent definition names a roster server; check the roster's path or the walk",
    ).toBeGreaterThan(0);
  });
});

/**
 * The reviewer's handoff rule, fixed in the definition that executes it.
 *
 * The findings a review produces used to go back to one hard-coded agent — a
 * return that dispatched the engineer even when the pull request was opened by
 * another agent, and dispatched one at all when a person opened it. `create_pr`
 * now names who opened the pull request in the body's `Opened by` line, and the
 * definition routes on it. This holds the two together: a definition that drifts
 * back to naming an agent it was not given, or loses the line it routes from,
 * sends work to a place the thread never asked for.
 */
describe("the reviewer's handoff rule", () => {
  const reviewer = readFileSync(join(AGENT_DIR, "reviewer.md"), "utf8");

  test("names no fixed agent in its routing instructions", () => {
    expect(reviewer, "who a review returns to is whoever `Opened by` names, not a constant").not.toContain("`/engineer`");
  });

  test("routes on the `Opened by` line the pull request body carries", () => {
    expect(reviewer).toContain("Opened by");
    expect(reviewer).toContain("no directive line");
  });
});
