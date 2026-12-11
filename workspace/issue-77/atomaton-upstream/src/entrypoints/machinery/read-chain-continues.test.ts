/**
 * read-chain-continues.test.ts — the thread read that replaced the ops-log grep.
 *
 * What the ending asks is "is a run this turn started still on its way", and the
 * thread answers it: an ask stands that no run has claimed (`stale-lock.ts`'s
 * `StandingAsk`, the read the guard and the dispatch hold already make). Two threads
 * can carry that ask — the node's own, and the issue a merged pull request delivers to
 * — and both cases are here, because they are the two shapes the log used to stand in
 * for (#1105, #449).
 *
 * The three answers matter as much as the two: `coming`, `none`, and `unknown`, which
 * the ending holds rather than reading as `none`.
 */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseGithubOutput, runWithFakeGh, scriptPath, type FakeGhRule } from "./testing/harness.ts";

/**
 * An instant `minutes` before the run that reads it.
 *
 * Relative to the clock the script itself reads, because the age is what the grace is
 * compared against: a fixture pinned to a date would say "three minutes old" in the
 * month it was written and "eleven months old" afterwards.
 */
function ago(minutes: number): string {
  return new Date(Date.now() - minutes * 60_000).toISOString();
}

/** A machinery dispatch marker: the ask `dispatchPostMergeAgent` and a hand-off write. */
const marker = (id: number, minutes: number, agent = "reviewer") => ({
  id,
  body: `\`${agent}\` is asked to take up this issue.\n\n<!-- atomaton:dispatch=${agent} -->`,
  user: { type: "Bot" },
  created_at: ago(minutes),
});

/** The claim a run writes when it takes an ask up. */
const claim = (id: number, minutes: number, ask: number, run: number) => ({
  id,
  body: `<!-- atomaton:took=${ask} run=${run} -->`,
  user: { type: "Bot" },
  created_at: ago(minutes),
});

/** A person's command — the other thing a thread leaves standing. */
const command = (id: number, minutes: number) => ({
  id,
  body: "/reviewer",
  user: { type: "User" },
  created_at: ago(minutes),
});

const comments = (number: number | string, entries: unknown[]): FakeGhRule => ({
  match: ["api", `repos/o/r/issues/${number}/comments`],
  stdout: JSON.stringify(entries),
});

/** No run is queued or live for any node, in every case that is not about a live one. */
const noRuns = (): FakeGhRule[] =>
  ["atomaton-runner.yml", "atomaton-entry.yml", "atomaton-manual-comment.yml"].map((workflow) => ({
    match: ["run", "list", workflow],
    stdout: "[]",
  }));

const prBody = (number: number, body: string): FakeGhRule => ({
  match: ["pr", "view", String(number), "--json", "body"],
  stdout: JSON.stringify({ body }),
});

function run(args: string[], rules: FakeGhRule[]) {
  const dir = mkdtempSync(join(tmpdir(), "atomaton-chain-"));
  try {
    const outputFile = join(dir, "out");
    writeFileSync(outputFile, "");
    const result = runWithFakeGh(scriptPath("read-chain-continues.ts"), args, {
      env: { GITHUB_OUTPUT: outputFile },
      rules,
    });
    expect(result.status, result.stderr).toBe(0);
    return { ...result, out: parseGithubOutput(readFileSync(outputFile, "utf8")) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const node = (number = "42") => ["--repo", "o/r", "--number", number];

describe("read-chain-continues.ts, on this node's own thread", () => {
  /**
   * The shape the ops log could not tell from work started under the node: a dispatch
   * marker written by a tool call and not yet taken up. It is a run on its way.
   */
  test("an ask nobody has claimed is a run on its way", () => {
    const { out } = run(node(), [comments(42, [marker(60, 3)]), ...noRuns()]);
    expect(out.chain_continues).toBe("true");
    expect(out.chain_continues_unread).toBe("false");
  });

  test("a person's command that no run has taken up is one too", () => {
    const { out } = run(node(), [comments(42, [command(61, 2)]), ...noRuns()]);
    expect(out.chain_continues).toBe("true");
  });

  /**
   * A claimed ask is a run that ARRIVED. The ending asks whether one is still to come,
   * and the claim is the thread's record that it no longer is.
   */
  test("an ask a run has claimed is not one still on its way", () => {
    const { out } = run(node(), [comments(42, [marker(60, 3), claim(62, 2, 60, 900)]), ...noRuns()]);
    expect(out.chain_continues).toBe("false");
    expect(out.chain_continues_unread).toBe("false");
  });

  test("an answered ask is not one still on its way", () => {
    const { out } = run(node(), [
      comments(42, [
        marker(60, 4),
        { id: 63, body: "Done.\n\n<!-- atomaton:ended=done answers=60 run=900 -->", user: { type: "Bot" }, created_at: ago(3) },
      ]),
      ...noRuns(),
    ]);
    expect(out.chain_continues).toBe("false");
  });

  /**
   * The other half of "still coming": a dispatch nobody ever took up stops being one.
   * Otherwise a marker from a failed dispatch held the node for good — which is the
   * state `stale-lock.ts` already gives a stranded ask a grace for.
   */
  test("an ask older than the grace, with no live run, is a dispatch that never fired", () => {
    const { out } = run(node(), [comments(42, [marker(60, 600)]), ...noRuns()]);
    expect(out.chain_continues).toBe("false");
  });

  test("nothing on the thread is nothing on the way", () => {
    const { out } = run(node(), [comments(42, []), ...noRuns()]);
    expect(out.chain_continues).toBe("false");
  });

  /**
   * A thread nobody could read is not a thread with no ask on it. The ending holds on
   * `chain_continues_unread`, which is what keeps a node whose dispatch is in flight
   * from being handed back to a person.
   */
  test("a thread that could not be read holds instead of answering", () => {
    const { out, stderr } = run(node(), [{ match: ["api", "repos/o/r/issues/42/comments"], code: 1 }]);
    expect(out.chain_continues).toBe("false");
    expect(out.chain_continues_unread).toBe("true");
    expect(stderr).toContain("could not be read");
  });

  test("a run listing that could not be read is not 'no run' either", () => {
    const { out } = run(node(), [
      comments(42, [marker(60, 3)]),
      { match: ["run", "list", "atomaton-runner.yml"], code: 1 },
    ]);
    expect(out.chain_continues).toBe("false");
    expect(out.chain_continues_unread).toBe("true");
  });
});

/**
 * The merge restart (#449): the run sits on the pull request and the run it wakes sits
 * on the issue the pull request delivers to, so the ask that says "a run is coming" is
 * on THAT thread. The issue comes from the `atomaton:parent-issue` tag in the pull
 * request's body — the same tag `merge_pr` reads to decide where the post-merge run
 * goes — because a stacked pull request has no native closing link.
 */
describe("read-chain-continues.ts, after a merge", () => {
  const merged = [...node("1130"), "--type", "pr", "--merged", "true"];

  test("an unclaimed marker on the issue it delivers to is a run on its way", () => {
    const { out } = run(merged, [
      comments(1130, []),
      prBody(1130, "Part of #1105\n\n<!-- atomaton:parent-issue=1105 -->"),
      comments(1105, [marker(70, 1)]),
      ...noRuns(),
    ]);
    expect(out.chain_continues).toBe("true");
  });

  test("a marker there that a run has claimed is not still on its way", () => {
    const { out } = run(merged, [
      comments(1130, []),
      prBody(1130, "<!-- atomaton:parent-issue=1105 -->"),
      comments(1105, [marker(70, 1), claim(71, 0, 70, 901)]),
      ...noRuns(),
    ]);
    expect(out.chain_continues).toBe("false");
  });

  test("a pull request that has not merged reads its own thread and no other", () => {
    const { out, ghCalls } = run([...node("1130"), "--type", "pr", "--merged", "false"], [
      comments(1130, [marker(60, 2)]),
      ...noRuns(),
    ]);
    expect(out.chain_continues).toBe("true");
    expect(ghCalls.some((call) => call.join(" ").includes("issues/1105/comments"))).toBe(false);
  });

  test("a pull request with no parent tag was nobody's delivery, so nothing was woken", () => {
    const { out } = run(merged, [comments(1130, []), prBody(1130, "no tag here"), ...noRuns()]);
    expect(out.chain_continues).toBe("false");
    expect(out.chain_continues_unread).toBe("false");
  });

  test("a pull request whose body could not be read holds", () => {
    const { out } = run(merged, [
      comments(1130, []),
      { match: ["pr", "view", "1130"], code: 1 },
    ]);
    expect(out.chain_continues).toBe("false");
    expect(out.chain_continues_unread).toBe("true");
  });
});
