/**
 * run-agent.e2e.test.ts — real end-to-end test: the actual `atoma` binary,
 * running its real inference loop and real MCP client, driven against:
 *   - a local mock OpenAI-compatible HTTP server (mock-llm-server.ts) that
 *     returns scripted responses, so no real LLM API call is made;
 *   - the REAL, compiled `dist/.github/atomaton-runtime/tools/mcp/github.ts`
 *     MCP server, spawned exactly like production does (via `bun run`),
 *     communicating over real stdio JSON-RPC;
 *   - a fake `gh` CLI stub (fake-gh.ts, reusing src/entrypoints/machinery/testing/bin/gh)
 *     so mcp/github.ts's real business logic runs without hitting the real
 *     GitHub API.
 *
 * This is one of the only places in the test suite that exercises the real
 * agent-loop <-> MCP-protocol <-> script boundary end-to-end (see also
 * launch-sub-agent.e2e.test.ts); everything else (the per-script tests beside
 * src/entrypoints/machinery/*.ts, mcp.test.ts, shell-guard.test.ts) tests one layer at a
 * time. It
 * intentionally lives outside `bun run test`'s default paths (see
 * package.json's "test" vs "test:e2e" scripts) since it requires a
 * pre-built `atoma` binary and is slower -- run manually with
 * `bun run test:e2e` after `cargo build` in the sibling `atoma` repo. The
 * whole suite is skipped (not failed) when the binary can't be found.
 */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setupFakeGh } from "./fake-gh.ts";
import { startMockLlmServer } from "./mock-llm-server.ts";
import { atomaAvailable, posixPath, REPO_ROOT, runAtoma } from "./run-atoma.ts";

const GITHUB_MCP_SCRIPT = join(REPO_ROOT, "dist/.github/atomaton-runtime/tools/mcp/github.ts");
const SHELL_MCP_SCRIPT = join(REPO_ROOT, "dist/.github/atomaton-runtime/tools/mcp/shell.ts");
const PROMPT_TEMPLATE = join(REPO_ROOT, "dist/.github/atomaton/prompt-template.md");
const SKILLS_DIR = join(REPO_ROOT, "dist/.github/atomaton/skills");

describe.skipIf(!atomaAvailable)("E2E: real atoma binary + real mcp/github.ts", () => {
  test("agent executes a command through the real shell MCP server", async () => {
    const mock = startMockLlmServer([
      {
        toolCalls: [{
          id: "shell_1",
          name: "bash",
          // 30, not the 5 this was: that budget covers the server's own cold start
          // (`bun run` of the built shell.ts), which on a loaded `ubuntu-latest` took
          // 5.14 s and returned exit 143 with empty stdout -- the server's own SIGTERM,
          // for a `printf` that did nothing slow. The assertion below is about the
          // command's result, not how long it took, and 30 is this test's own outer
          // limit.
          arguments: { command: "printf shell-ok", execution_mode: "foreground", timeout_seconds: 30 },
        }],
      },
      { content: "Done: shell command completed." },
    ]);
    const dir = mkdtempSync(join(tmpdir(), "atomaton-shell-e2e-"));
    try {
      writeFileSync(
        join(dir, "agent.md"),
        `---
name: e2e-shell-agent
description: Minimal shell agent for E2E testing.
model: test-model
provider: openai
mcp_servers: ["shell"]
---
You are a test agent.
`,
      );
      writeFileSync(
        join(dir, "tools.yaml"),
        `shell:
  # Every shipped server sets this, so the tool is called bash rather than
  # shell__bash. A tools file written here by hand does not inherit it from
  # tools/defaults.yaml -- the tests name the servers themselves.
  unprefixed: true
  command: bun
  args: ["run", "${posixPath(SHELL_MCP_SCRIPT)}"]
`,
      );
      writeFileSync(join(dir, "prompt.txt"), "Run the test command.");

      const { exitCode, stderr } = await runAtoma({
        agentDefPath: join(dir, "agent.md"),
        toolsFilePath: join(dir, "tools.yaml"),
        promptFilePath: join(dir, "prompt.txt"),
        outSessionPath: join(dir, "session.json"),
        env: {
          OPENAI_BASE_URL: mock.url,
          OPENAI_API_KEY: "dummy-test-key",
          ATOMA_PROVIDER: "openai",
        },
      });

      if (exitCode !== 0) console.error("atoma stderr:", stderr);
      expect(exitCode).toBe(0);
      const toolMessage = mock.requests[1]!.messages.find((message) => message.role === "tool");
      const result = JSON.parse(String(toolMessage?.content));
      expect(result).toMatchObject({ status: "completed", exit_code: 0, stdout: "shell-ok" });
    } finally {
      mock.stop();
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30_000);

  test("agent calls get_issue through the real MCP server", async () => {
    const mock = startMockLlmServer([
      { toolCalls: [{ id: "call_1", name: "get_issue", arguments: { issue_number: 42 } }] },
      { content: "Done: fetched issue #42." },
    ]);
    const fakeGh = setupFakeGh([
      {
        match: ["issue", "view"],
        stdout: JSON.stringify({
          number: 42,
          title: "Fake issue #42",
          body: "This is a fake issue body for E2E testing.",
          state: "OPEN",
          labels: [],
          createdAt: "2026-01-01T00:00:00Z",
          closedAt: null,
          comments: [],
        }),
      },
    ]);

    const dir = mkdtempSync(join(tmpdir(), "atomaton-e2e-"));
    try {
      writeFileSync(
        join(dir, "agent.md"),
        `---
name: e2e-test-agent
description: Minimal agent for E2E testing.
model: test-model
provider: openai
mcp_servers: ["github"]
---
You are a test agent.
`,
      );

      writeFileSync(
        join(dir, "tools.yaml"),
        `github:
  # See the note on the shell fixture: the bare names below are called as-is.
  unprefixed: true
  command: bun
  args: ["run", "${posixPath(GITHUB_MCP_SCRIPT)}"]
`,
      );

      writeFileSync(join(dir, "prompt.txt"), "Please fetch issue #42.");

      const { exitCode, stderr } = await runAtoma({
        agentDefPath: join(dir, "agent.md"),
        toolsFilePath: join(dir, "tools.yaml"),
        promptFilePath: join(dir, "prompt.txt"),
        outSessionPath: join(dir, "session.json"),
        env: {
          ...fakeGh.env,
          GITHUB_REPOSITORY: "owner/repo",
          ATOMATON_OPS_LOG: join(dir, "ops.log"),
          OPENAI_BASE_URL: mock.url,
          OPENAI_API_KEY: "dummy-test-key",
          ATOMA_PROVIDER: "openai",
        },
      });

      if (exitCode !== 0) {
        console.error("atoma stderr:", stderr);
      }
      expect(exitCode).toBe(0);

      // Prove the REAL MCP server actually ran: the second LLM request must
      // carry a "tool" role message whose content is the real getIssue()
      // response text (built from mcp/github.ts + adapters/github/gh.ts + fake gh),
      // not anything this test hardcoded.
      expect(mock.requests.length).toBeGreaterThanOrEqual(2);
      const secondRequestMessages = mock.requests[1]!.messages;
      const toolMessage = secondRequestMessages.find((m) => m.role === "tool");
      expect(String(toolMessage?.content)).toContain("Fake issue #42");
      expect(fakeGh.calls().some((c) => c.includes("view"))).toBe(true);
    } finally {
      mock.stop();
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30_000);

  test("agent dynamically loads a built-in skill into ordinary tool history", async () => {
    const mock = startMockLlmServer([
      {
        toolCalls: [
          {
            id: "skill_1",
            // The model in the middle calls the loader under whatever name the binary
            // advertises, so the call is scripted against the list instead of spelled
            // out: this test has run against both the pre-rename prefixed spelling
            // and the bare one.
            name: "advertised:load_skill",
            // `skill_name`, which is the only spelling the pinned binary takes:
            // v0.1.45 names the argument and drops the four aliases, so `name` is
            // refused before the skill is loaded (see `atoma-cli.ts`'s pin comment).
            arguments: { skill_name: "environment" },
          },
        ],
      },
      { content: "Done: applied the environment skill." },
    ]);

    const dir = mkdtempSync(join(tmpdir(), "atomaton-skill-e2e-"));
    try {
      writeFileSync(
        join(dir, "agent.md"),
        `---
name: e2e-skill-agent
description: Minimal skill-loading agent for E2E testing.
model: test-model
provider: openai
---
You are a test agent.
`,
      );
      writeFileSync(join(dir, "tools.yaml"), "{}\n");
      writeFileSync(join(dir, "prompt.txt"), "Use the environment skill.");

      const { exitCode, stderr } = await runAtoma({
        agentDefPath: join(dir, "agent.md"),
        toolsFilePath: join(dir, "tools.yaml"),
        templatePath: PROMPT_TEMPLATE,
        skillsDir: SKILLS_DIR,
        promptFilePath: join(dir, "prompt.txt"),
        outSessionPath: join(dir, "session.json"),
        env: {
          OPENAI_BASE_URL: mock.url,
          OPENAI_API_KEY: "dummy-test-key",
          ATOMA_PROVIDER: "openai",
        },
      });

      if (exitCode !== 0) console.error("atoma stderr:", stderr);
      expect(exitCode).toBe(0);
      // Mechanics, not the pairing: exactly one loader exists in the list, under
      // whichever spelling the binary announces, and a call by that name loads a
      // skill. Whether the prompt TEACHES the name the binary advertises is the
      // template's side of the pairing and is pinned by the contract tests, which
      // read the checkout the template ships from -- this test runs against a
      // binary whose version and the checkout's template can deliberately drift
      // inside one release cycle.
      const loaderNames: string[] = [];
      for (const tool of mock.requests[0]!.tools ?? []) {
        const name = tool.function?.name ?? "";
        if (name.endsWith("load_skill")) loaderNames.push(name);
      }
      expect(loaderNames).toHaveLength(1);
      // Whitespace collapsed before asserting, because these files are wrapped prose:
      // the sentence is broken across lines at a column, so an assertion written
      // against the sentence only holds until the paragraph around it is re-flowed --
      // which one edit here did, and this test then failed over where a line ended
      // rather than over anything it is about.
      const initialPrompt = String(mock.requests[0]!.messages[0]?.content).replace(/\s+/g, " ");
      expect(initialPrompt).toContain("`environment`");

      const toolMessage = mock.requests[1]!.messages.find((message) => message.role === "tool");
      expect(String(toolMessage?.content)).toContain("# Skill: environment");
      expect(String(toolMessage?.content)).toContain("Is it a library your project declares?");
    } finally {
      mock.stop();
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30_000);
});

