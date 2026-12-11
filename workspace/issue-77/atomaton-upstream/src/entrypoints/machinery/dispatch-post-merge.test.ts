import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { makeConfigDir, runWithFakeGh, scriptPath } from "./testing/harness.ts";
import { LLM_CONTEXT_TAG } from "../../adapters/github/tags.ts";
import { readers } from "../../adapters/github/thread.ts";
import { wasLaunched } from "../../domain/work/thread.ts";

/**
 * `dispatch-post-merge.ts` is the workflow half of the post-merge judgement: it reads
 * the same two body tags `merge_pr` reads, applies the same
 * `decidePostMergeHandoff`, and dispatches the same `dispatchPostMergeAgent`. The
 * tests here pin that it decides the same way the tool does — a person's merge used to
 * skip the judgement entirely, aggregating the parent with the sub-issue still open.
 *
 * Its answer is written to `$GITHUB_OUTPUT` as `reinvoked=`, which is what the
 * aggregate job's `if:` reads, so that is what these assert.
 */
function run(body: string, rules: { match: string[]; stdout?: string; code?: number }[]) {
  const configDir = makeConfigDir({});
  const outDir = mkdtempSync(join(tmpdir(), "atomaton-post-merge-"));
  const outputFile = join(outDir, "github_output");
  try {
    const result = runWithFakeGh(scriptPath("dispatch-post-merge.ts"), [], {
      cwd: configDir,
      rules,
      env: {
        PR_BODY: body,
        PR_NUMBER: "20",
        OWNER: "owner",
        REPO: "repo",
        GITHUB_OUTPUT: outputFile,
      },
    });
    const output = readFileSync(outputFile, "utf8");
    return { ...result, output };
  } finally {
    rmSync(configDir, { recursive: true, force: true });
    rmSync(outDir, { recursive: true, force: true });
  }
}

const open = { match: ["api", "issues/"], stdout: JSON.stringify({ state: "open" }) };
const closed = { match: ["api", "issues/"], stdout: JSON.stringify({ state: "closed", state_reason: "completed" }) };

/** A PR body from an issue run: the two tags `create_pr` injects. */
const BODY = [
  "<!-- atomaton:parent-issue=17 -->",
  "<!-- atomaton:origin-agent=engineer -->",
  "Closes #17",
].join("\n");

describe("dispatch-post-merge.ts", () => {
  test("re-invokes the origin agent when the parent is open", () => {
    const r = run(BODY, [
      // The trigger comment, then the dispatch. `dispatchRunner` posts its marker
      // (`--jq .id`), reads the thread to confirm it (`--paginate`), then dispatches.
      // The thread read must SHOW the marker id 555: that is the freshness probe, and
      // a read that omits it is refused as `unconfirmed`.
      //
      // The specific comment rules come BEFORE the state rule: the fake takes the
      // first match, and the state rule's `["api", "issues/"]` is a substring of every
      // comment path here.
      { match: ["api", "issues/17/comments", "POST"], stdout: "555" },
      { match: ["api", "issues/17/comments", "--paginate"], stdout: JSON.stringify([{ id: 555, body: "<!-- atomaton:dispatch=engineer -->", user: { type: "Bot" } }]) },
      { match: ["issue", "comment"] },
      { match: ["workflow", "run"] },
      open,
    ]);
    expect(r.status).toBe(0);
    expect(r.output).toContain("reinvoked=true");
    const dispatch = r.ghCalls.find((c) => c[0] === "workflow" && c[1] === "run") ?? [];
    expect(dispatch.join(" ")).toContain("agent=engineer");
    expect(dispatch.join(" ")).toContain("number=17");
    // One comment, two roles: the directive the re-invoked run reads is also the
    // dispatch marker, and its id is the ask the run claims. No second marker was
    // posted beside it, and the directive stays `include`.
    const comments = r.ghCalls.filter((c) => c.some((a) => a.includes("issues/17/comments")) && c.includes("POST"));
    expect(comments).toHaveLength(1);
    const body = comments[0]?.[comments[0].indexOf("-f") + 1] ?? "";
    expect(body).toContain("atomaton:llm-context=include");
    expect(body).toContain("atomaton:dispatch=engineer");
    expect(body).toContain("merged");
    expect(dispatch.join(" ")).toContain("ask=555");

    // The same body through the readers a restarting run meets it with, rather than
    // through the assertion above alone. Both halves of the one comment have to hold
    // at once: the machinery has to see a dispatch marker (that is what makes the
    // restart recorded -- `wasLaunched`, the fact `/resume` and the aggregation gate
    // read), and the context reader has to see `include` (that is what makes it the
    // run's first user message).
    const entry = [{ body, isHuman: false }];
    expect(readers.isDispatchMarker(body)).toBe(true);
    expect(wasLaunched(entry, readers)).toBe(true);
    expect(LLM_CONTEXT_TAG.readProse(body)).toBe("include");
    // The marker names the agent, so `requestedAgent` answers "engineer" for this
    // body -- the standing request the restart took up, one comment carrying ask,
    // marker, and directive at once.
    expect(readers.requestedAgent(body)).toBe("engineer");
  });

  test("does not re-invoke anyone when the pull request has no parent", () => {
    const r = run("just a body with no tags", [{ match: ["api", "issues/"] }]);
    expect(r.status).toBe(0);
    expect(r.output).toContain("reinvoked=false");
    expect(r.ghCalls.some((c) => c[0] === "workflow")).toBe(false);
  });

  // The parent already closed (native "Closes #N" beat us to it). Re-invoking an agent
  // to close an already-closed issue is a pointless extra call.
  test("does not re-invoke anyone when the parent is already closed", () => {
    const r = run(BODY, [closed]);
    expect(r.status).toBe(0);
    expect(r.output).toContain("reinvoked=false");
    expect(r.ghCalls.some((c) => c[0] === "workflow")).toBe(false);
  });

  // No origin agent tagged: the aggregate job is the fallback, so this stands down and
  // lets it run -- the same fallback `mergePr`'s `close-directly` case is.
  test("stands down so the aggregate job runs when no origin agent is tagged", () => {
    const r = run("<!-- atomaton:parent-issue=17 -->\nCloses #17", [open]);
    expect(r.status).toBe(0);
    expect(r.output).toContain("reinvoked=false");
    expect(r.ghCalls.some((c) => c[0] === "workflow")).toBe(false);
  });
});
