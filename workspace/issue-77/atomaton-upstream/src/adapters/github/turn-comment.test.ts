import { describe, expect, test } from "bun:test";
import { turnCommentBody, turnHeader } from "./turn-comment.ts";
import { AGENT_TAG, ENDED_TAG, LLM_CONTEXT_TAG, TOOK_TAG } from "./tags.ts";
import { mostRecentAgent } from "./agent-on-issue.ts";
import { readers } from "./thread.ts";
import { whoseTurn, turnEvents } from "../../domain/work/thread.ts";

/**
 * The rule, and the bug it comes from.
 *
 * A comment that ends a turn has to carry the ending, because the only thing that
 * answers "is a comment arriving mid-turn?" is the thread's last turn event. #90 was a
 * failure notice with no ending (the guard then deleted the person's `/agent` comment);
 * the close-request path had the same hole, in code written to fix #90, and its comment
 * is the one that ASKS A PERSON TO CLOSE the issue — so a person who agreed and
 * commented had their comment removed and the issue stayed open.
 *
 * The tests below hold both halves of the fix: the tags are written, and the tags READ
 * as a turn ending through the same reader the guard uses. The second is the one that
 * mattered — a comment could carry a tag nobody read, and the first test would pass.
 */
describe("turnCommentBody", () => {
  test("writes the audience as llm-context and the ending as atomaton:ended", () => {
    const forPerson = turnCommentBody({ ended: "done", audience: "person", body: "Ask them to close it." });
    expect(forPerson).toContain(LLM_CONTEXT_TAG.write("exclude"));
    expect(forPerson).toContain(ENDED_TAG.write({ verb: "done", answers: 0, run: 0 }));
    expect(forPerson.endsWith("Ask them to close it.")).toBe(true);

    const forModel = turnCommentBody({ ended: "waiting", audience: "model", body: "Report." });
    expect(forModel).toContain(LLM_CONTEXT_TAG.write("include"));
    expect(forModel).toContain(ENDED_TAG.write({ verb: "waiting", answers: 0, run: 0 }));
  });

  test("the two tags lead, in the one order every comment here uses", () => {
    const body = turnCommentBody({ ended: "handoff", audience: "person", body: "line one\nline two" });
    const lines = body.split("\n");
    expect(lines[0]).toBe(LLM_CONTEXT_TAG.write("exclude"));
    expect(lines[1]).toBe(ENDED_TAG.write({ verb: "handoff", answers: 0, run: 0 }));
    expect(lines[2]).toBe("line one");
  });

  /** The bug, stated as the guard would see it. */
  test("a comment that ends a turn hands the node back to a person, as the guard reads it", () => {
    const askToClose = turnCommentBody({
      ended: "done",
      audience: "person",
      body: "**This issue was opened by a person, so please close it yourself.**",
    });
    // The thread is: a person asked for an agent, then the agent's turn ended here.
    const events = turnEvents(["/engineer", askToClose], readers);
    expect(whoseTurn(events)).toBe("person");
    // Without the ending, the same thread reads as the agent's — which is exactly what
    // deleted the person's agreement to close the issue.
    const withoutEnding = [LLM_CONTEXT_TAG.write("exclude"), "**...please close it yourself.**"].join("\n");
    expect(whoseTurn(turnEvents(["/engineer", withoutEnding], readers))).toBe("agent");
  });

  // #208, 案1: a `waiting` comment PARKS the turn with the machinery, so a person's
  // comment made during the wait is an interruption the guard removes — with a
  // notice naming the resume moment — rather than a turn the person holds.
  test("waiting parks the turn with the machinery, so a comment on it does not survive", () => {
    const awaitingChildren = turnCommentBody({ ended: "waiting", audience: "person", body: "Launched: #7, #8" });
    expect(whoseTurn(turnEvents(["/atomaton", awaitingChildren], readers))).toBe("agent");
  });

  test("handoff keeps the node with the agent, because the next one is on this node", () => {
    const restartedHere = turnCommentBody({ ended: "handoff", audience: "person", body: "Restarting." });
    expect(whoseTurn(turnEvents(["/engineer", restartedHere], readers))).toBe("agent");
  });

  test("turnHeader is the same two lines, for a caller building a body itself", () => {
    const header = turnHeader({ ended: "limit", audience: "person" });
    expect(header).toEqual([LLM_CONTEXT_TAG.write("exclude"), ENDED_TAG.write({ verb: "limit", answers: 0, run: 0 })]);
  });

  /**
   * #354, stated as the reader that failed. A run that parks on a child posts no result
   * comment, so this ending is the only footprint it leaves — and the aggregation that
   * collects the park names the parent's agent by asking the thread. A node whose run
   * was started without a dispatch marker (a manual `workflow_dispatch`, a new issue's
   * body) therefore had nobody to re-invoke, and the dispatch went out as "(no agent)".
   */
  test("names the agent that ended the turn, where the aggregation reads it", () => {
    const body = turnCommentBody({
      ended: "waiting",
      audience: "person",
      agent: "atomaton",
      body: "Atomaton: Launched sub-agent(s):\n- #7→engineer",
    });
    const lines = body.split("\n");
    // The two tags every turn comment carries keep their places; the agent goes between.
    expect(lines[0]).toBe(LLM_CONTEXT_TAG.write("exclude"));
    expect(lines[1]).toBe(AGENT_TAG.write("atomaton"));
    expect(lines[2]).toBe(ENDED_TAG.write({ verb: "waiting", answers: 0, run: 0 }));
    // The whole point: the same reader the aggregation gate and `/resume` use answers.
    expect(mostRecentAgent(["/atomaton", body])).toBe("atomaton");
  });

  test("writes no agent tag at all when the caller has no name to give", () => {
    // A tool called outside a run knows no agent. An empty tag would be a name a later
    // reader treats as a real one, so the tag is absent rather than empty.
    for (const agent of [undefined, "", "   "]) {
      const header = turnHeader({ ended: "done", audience: "person", agent });
      expect(header).toEqual([
        LLM_CONTEXT_TAG.write("exclude"),
        ENDED_TAG.write({ verb: "done", answers: 0, run: 0 }),
      ]);
    }
  });
});

/**
 * The caller's text is the one part of a turn comment the machinery did not write
 * (#972).
 *
 * A comment that ends a turn is composed here, and every tag on it is composed here
 * too — except for the caller's own `body`. When that text quotes the wire form to
 * explain it — PR #969's ending quoted the `took` marker while describing a test
 * fixture — the marker used to reach the thread in prose, where the guard read it as a
 * claim and the node read as an agent's for as long as the thread lasts.
 */
describe("turnCommentBody strips the tags in the caller's own text (#972)", () => {
  const marker = TOOK_TAG.write({ ask: 999, run: 3 });

  test("a marker the report quotes does not reach the thread", () => {
    const body = turnCommentBody({
      ended: "done",
      audience: "person",
      body: `The fixture used the wire form \`${marker}\` and read it back.`,
    });

    expect(body).not.toContain("atomaton:took");
    // The sentence around it survives: this removes the marker, not the report.
    expect(body).toContain("The fixture used the wire form");
    // And the ending is still the ending, which is what the comment is for.
    expect(readers.ending(body)).toBe("returned");
  });

  test("a sample inside a fence stays, because a fence is somebody explaining the format", () => {
    const body = turnCommentBody({
      ended: "done",
      audience: "person",
      body: ["The claim marker, for the record:", "```html", marker, "```"].join("\n"),
    });

    expect(body).toContain(marker);
  });
});
