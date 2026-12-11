import { describe, expect, test } from "bun:test";
import { AGGREGATED_TAG, AGENT_TAG, CHANGED_TAG, DISPATCH_TAG, ENDED_TAG, HANDOVER_TAG, HOLD_TAG, isResultComment, LLM_CONTEXT_TAG, NOTIFY_TAG, PARENT_ISSUE_TAG, proseOnly, QUOTES_TAG, REPORT_HEAD_TAG, SUPERSEDE_TAG, withLLMContext, withoutTags } from "./tags.ts";

/**
 * These markers carry state between workflow runs through GitHub, so they live in the
 * very text that becomes an agent's context — issue bodies, pull request bodies,
 * comments. Nothing removed them on the way in, and a real session carried
 * `agent=atomaton`, `changed=yes`, `notify=hws-yuma-seno`, `origin-agent=engineer`
 * and `parent-issue=766` into the prompt.
 */
describe("withoutTags", () => {
  test("a result comment arrives without its bookkeeping", () => {
    const body = [AGENT_TAG.write("engineer"), CHANGED_TAG.write("yes"), "Done. Opened PR #12."].join("\n");
    expect(withoutTags(body)).toBe("Done. Opened PR #12.");
  });

  test("a tag in the middle of a body goes too", () => {
    // One space, not two: removing a tag reads as removing a word, not as leaving
    // the gap where one used to be.
    expect(withoutTags(`before ${PARENT_ISSUE_TAG.write(4)} after`)).toBe("before after");
  });

  /**
   * The machinery writes its comments through `gh --body` and gets \n, but a body a
   * person edited in the browser comes back with \r\n -- and those are the bodies
   * `parent`, `notify` and `origin-agent` live in. Matching only \n left a stray
   * carriage return and a blank line at the top of exactly the text a person had
   * touched.
   */
  test("a body a person edited in the browser is left as clean as one we wrote", () => {
    const crlf = [PARENT_ISSUE_TAG.write(4), "Body text."].join("\r\n");
    expect(withoutTags(crlf)).toBe("Body text.");
  });

  /**
   * Run to run, the same body has to strip to the same bytes: a prompt cache is a
   * prefix match, so a single character that moves costs everything after it.
   */
  test("stripping twice is stripping once", () => {
    const body = [AGENT_TAG.write("engineer"), CHANGED_TAG.write("yes"), "Done."].join("\r\n");
    const once = withoutTags(body);
    expect(withoutTags(once)).toBe(once);
  });

  /**
   * The one that gives the shape away: a marker saying "do not show this to the model"
   * was being shown to the model.
   */
  test("the marker for what must not reach the model does not reach the model", () => {
    const body = `${LLM_CONTEXT_TAG.write("exclude")}\nAtomaton: PR #12 created.`;
    expect(withoutTags(body)).not.toContain("llm-context");
  });

  test("who to mention is machinery, not conversation", () => {
    expect(withoutTags(NOTIFY_TAG.write("hws-yuma-seno"))).toBe("");
  });

  /**
   * Prose about the tags survives. An issue explaining the wire format writes a
   * placeholder, not a value, so it does not match — which is what keeps this from
   * quietly editing a conversation about itself.
   */
  test("an issue explaining the format keeps its explanation", () => {
    const body = "A sub-issue carries `<!-- atomaton:parent=N -->` in its body.";
    expect(withoutTags(body)).toBe(body);
  });

  /**
   * The other way the same text reaches an agent: a tool server hands a pull request
   * body back inside a JSON document, where the newline after a tag is the two
   * characters \ and n rather than a real line ending. Matching only a real one left
   * those behind as escapes, so the body read as starting with blank lines.
   */
  test("a body handed back inside JSON is stripped as cleanly as a raw one", () => {
    const body = [PARENT_ISSUE_TAG.write(788), "Closes #788."].join("\n");
    const payload = JSON.stringify({ number: 802, state: "OPEN", body });
    expect(withoutTags(payload)).toBe(JSON.stringify({ number: 802, state: "OPEN", body: "Closes #788." }));
  });

  test("text with no tag in it is returned as it was", () => {
    expect(withoutTags("Just a comment.")).toBe("Just a comment.");
  });

  /**
   * Every tag, from the list the tags themselves register. A tag added later is
   * stripped from the moment it exists; a hand-written list would be the same fact in
   * two places, and the half that falls behind is the half that leaks.
   */
  test("a tag defined after this test was written is stripped too", () => {
    const everyTag = [
      AGENT_TAG.write("reviewer"),
      CHANGED_TAG.write("no"),
      PARENT_ISSUE_TAG.write(9),
      NOTIFY_TAG.write("someone"),
      LLM_CONTEXT_TAG.write("include"),
    ].join("\n");
    expect(withoutTags(everyTag)).toBe("");
  });
});

/**
 * Code is the text being discussed, not this machinery speaking.
 *
 * #293 was the same loss in the diff path: `fetch-events` ran every event through
 * `withoutTags`, so a test line asserting `commandsIn("<!-- atomaton:dispatch=reviewer -->")`
 * reached a reviewer as `commandsIn("")`, and it reviewed a change that did not
 * exist. The diff is fixed by event type; a fence is how the same thing is known
 * inside a body or a comment.
 */
describe("withoutTags on a fenced sample", () => {
  test("a tag inside a fence is part of the sample", () => {
    const body = [
      "The rule the test pins:",
      "",
      "```ts",
      `expect(commandsIn(${JSON.stringify(DISPATCH_TAG.write("reviewer"))})).toEqual(["reviewer"]);`,
      "```",
      "",
      "That line is the point of the change.",
    ].join("\n");
    expect(withoutTags(body)).toBe(body);
  });

  test("the bookkeeping around the sample still goes", () => {
    const body = [
      AGENT_TAG.write("engineer"),
      "Changed nothing; the sample is the change:",
      "```html",
      LLM_CONTEXT_TAG.write("exclude"),
      "```",
      NOTIFY_TAG.write("someone"),
    ].join("\n");
    expect(withoutTags(body)).toBe("Changed nothing; the sample is the change:\n```html\n<!-- atomaton:llm-context=exclude -->\n```\n");
  });

  test("a fence never closed protects the rest", () => {
    const body = ["```", DISPATCH_TAG.write("reviewer"), "and the line after it"].join("\n");
    expect(withoutTags(body)).toBe(body);
  });

  test("tilde fences count too", () => {
    const body = ["~~~", DISPATCH_TAG.write("reviewer"), "~~~"].join("\n");
    expect(withoutTags(body)).toBe(body);
  });

  test("a reader sees no tag from inside a fence", () => {
    const body = [
      LLM_CONTEXT_TAG.write("exclude"),
      "A person explaining the format:",
      "```",
      AGENT_TAG.write("engineer"),
      "```",
      NOTIFY_TAG.write("bob"),
    ].join("\n");
    expect(LLM_CONTEXT_TAG.read(proseOnly(body))).toBe("exclude");
    expect(AGENT_TAG.read(proseOnly(body))).toBeUndefined();
    expect(NOTIFY_TAG.read(proseOnly(body))).toBe("bob");
  });

  /**
   * A fence inside a blockquote is still a fence, and the machinery writes its tags
   * in prose only -- so nothing it wrote is lost by stepping over a quoted sample,
   * and a tag quoted one level down is no longer read as the run speaking.
   */
  test("a quoted fence is a sample too", () => {
    const body = ["Someone quoting a result:", "", "> ```", `> ${AGENT_TAG.write("engineer")}`, "> ```", "", NOTIFY_TAG.write("bob")].join("\n");
    expect(AGENT_TAG.read(proseOnly(body))).toBeUndefined();
    expect(withoutTags(body)).toContain(`> ${AGENT_TAG.write("engineer")}`);
    expect(NOTIFY_TAG.readProse(body)).toBe("bob");
  });

  /**
   * The same failure one indent along: a fence indented four spaces at a block
   * start is an indented code block on GitHub, so a tag quoted inside it is a
   * sample and not the machinery speaking.
   */
  test("a fence indented four spaces is a sample too", () => {
    const body = [
      "A person explaining the format:",
      "",
      "    ```html",
      `    ${AGENT_TAG.write("engineer")}`,
      "    ```",
      "",
      NOTIFY_TAG.write("bob"),
    ].join("\n");
    expect(AGENT_TAG.read(proseOnly(body))).toBeUndefined();
    expect(withoutTags(body)).toContain(`    ${AGENT_TAG.write("engineer")}`);
    expect(NOTIFY_TAG.readProse(body)).toBe("bob");
  });
});

/**
 * How every reader of a GitHub-written body or comment reads: through `proseOnly`.
 *
 * #293 fixed the agent-context half (`withoutTags`) and `fetch-events`' own reads;
 * #304 is the rest of the machinery, which still read the raw bodies — so the same
 * body had two answers. A person quoting the tag format in a fenced block (this issue
 * tracker does it constantly) must not be taken for the machinery speaking: the tag
 * decides a parent, a notify target, an ending, who wrote a comment. The machinery
 * writes every tag in prose, so nothing it wrote is lost.
 */
describe("readProse and hasProse", () => {
  test("a tag the machinery wrote — in prose, where it always writes — still reads", () => {
    const body = [PARENT_ISSUE_TAG.write(5), "The pull request for this work."].join("\n");
    expect(PARENT_ISSUE_TAG.readProse(body)).toBe(5);
    expect(PARENT_ISSUE_TAG.hasProse(body)).toBe(true);
  });

  test("a tag quoted in a fenced sample is not the machinery speaking", () => {
    const body = [
      "この PR のリンクは外しました:",
      "",
      "```html",
      PARENT_ISSUE_TAG.write(5),
      "```",
      "",
      NOTIFY_TAG.write("someone-else"),
    ].join("\n");
    expect(PARENT_ISSUE_TAG.readProse(body)).toBeUndefined();
    expect(PARENT_ISSUE_TAG.hasProse(body)).toBe(false);
    // The prose around the fence still reads.
    expect(NOTIFY_TAG.readProse(body)).toBe("someone-else");
  });

  test("a compound tag inside a fence does not end a run", () => {
    const body = ["Someone documenting the format:", "```", ENDED_TAG.write({ verb: "stopped", answers: 3, run: 12 }), "```"].join("\n");
    expect(ENDED_TAG.readProse(body)).toBeUndefined();
  });

  test("a fence never closed protects the rest, and a tilde fence counts", () => {
    const unclosed = ["```", AGENT_TAG.write("engineer"), "and the line after it"].join("\n");
    expect(AGENT_TAG.readProse(unclosed)).toBeUndefined();
    expect(AGENT_TAG.hasProse(unclosed)).toBe(false);

    const tilde = ["~~~", AGENT_TAG.write("engineer"), "~~~"].join("\n");
    expect(AGENT_TAG.readProse(tilde)).toBeUndefined();
  });

  test("prose between two fences still reads", () => {
    const body = ["```ts", "const x = 1;", "```", "", DISPATCH_TAG.write("engineer"), "", "```", "more sample", "```"].join("\n");
    expect(DISPATCH_TAG.hasProse(body)).toBe(true);
  });

  test("the refused ending round-trips with its identity (#194)", () => {
    const body = ENDED_TAG.write({ verb: "refused", answers: 900, run: 42 });
    expect(body).toBe("<!-- atomaton:ended=refused answers=900 run=42 -->");
    expect(ENDED_TAG.read(body)).toEqual({ verb: "refused", answers: 900, run: 42 });
    expect(ENDED_TAG.readProse(body)).toEqual({ verb: "refused", answers: 900, run: 42 });
  });

  /**
   * The record a take-down writes to close an ask a newer claim replaced (#827).
   *
   * It rides on the notice that quotes the removed command, so it is the one compound
   * tag that has to be read off a QUOTATION body — before the thread's readers skip
   * quotations. The preserved text is fenced, which is what keeps a tag quoted there
   * from being read as the machinery's own record.
   */
  test("the supersede record round-trips, and a copy in the preserved text is not read", () => {
    const body = SUPERSEDE_TAG.write({ supersede: 40, by: 55, run: 7 });
    expect(body).toBe("<!-- atomaton:supersede=40 by=55 run=7 -->");
    expect(SUPERSEDE_TAG.read(body)).toEqual({ supersede: 40, by: 55, run: 7 });

    const notice = [
      QUOTES_TAG.write(40),
      SUPERSEDE_TAG.write({ supersede: 40, by: 55, run: 7 }),
      "Your `/reviewer` command will never be run.",
      "",
      "<details><summary>Your comment, as you wrote it</summary>",
      "",
      "```",
      "/reviewer",
      SUPERSEDE_TAG.write({ supersede: 41, by: 55, run: 7 }),
      "```",
      "",
      "</details>",
    ].join("\n");
    expect(SUPERSEDE_TAG.readProse(notice)).toEqual({ supersede: 40, by: 55, run: 7 });
    expect(SUPERSEDE_TAG.readProse(["```", SUPERSEDE_TAG.write({ supersede: 41, by: 55, run: 7 }), "```"].join("\n"))).toBeUndefined();
  });
});

/**
 * The record of a handover that never completed (#847).
 *
 * It exists so that the fact "no run claimed this ask, and the ball is a person's" has
 * a wire form that is NOT the turn's ending. The two fields it carries are compared,
 * never read: the run id is what keeps a re-run of the failed job from posting twice,
 * and the ask id is what keeps two writers from settling one handover.
 */
describe("HANDOVER_TAG", () => {
  test("it round-trips with the ask and the run together", () => {
    const body = HANDOVER_TAG.write({ state: "wrapped-up", ask: 7, run: 42 });
    expect(body).toBe("<!-- atomaton:handover=wrapped-up ask=7 run=42 -->");
    expect(HANDOVER_TAG.read(body)).toEqual({ state: "wrapped-up", ask: 7, run: 42 });
    expect(HANDOVER_TAG.readProse(body)).toEqual({ state: "wrapped-up", ask: 7, run: 42 });
  });

  /**
   * `ask=0` is a run started by a node's body: it mints an ask only at claim (#636),
   * which is the step that never ran. Zero matches no real comment id, which is the
   * honest encoding of "no ask it could name" — the same reading `answers=0` has.
   */
  test("a record with no identifiable ask is still a record", () => {
    expect(HANDOVER_TAG.readProse(HANDOVER_TAG.write({ state: "wrapped-up", ask: 0, run: 42 }))).toEqual({
      state: "wrapped-up",
      ask: 0,
      run: 42,
    });
  });

  test("a partial record does not parse, and no settlement is read out of silence", () => {
    expect(HANDOVER_TAG.read("<!-- atomaton:handover=wrapped-up ask=7 -->")).toBeUndefined();
    expect(HANDOVER_TAG.read("<!-- atomaton:handover=wrapped-up run=42 -->")).toBeUndefined();
    expect(HANDOVER_TAG.read("<!-- atomaton:handover=claimed ask=7 run=42 -->")).toBeUndefined();
  });

  test("a fenced sample is documentation, not the machinery speaking", () => {
    const body = ["```html", HANDOVER_TAG.write({ state: "wrapped-up", ask: 7, run: 42 }), "```"].join("\n");
    expect(HANDOVER_TAG.readProse(body)).toBeUndefined();
    expect(HANDOVER_TAG.hasProse(body)).toBe(false);
  });

  test("it strips out of the text an agent reads, like every other tag", () => {
    const body = [HANDOVER_TAG.write({ state: "wrapped-up", ask: 7, run: 42 }), "Nothing was decided."].join("\n");
    expect(withoutTags(body)).toBe("Nothing was decided.");
  });

  /** It is not a turn ending, so the tallies must not count it as a run's result. */
  test("it is not a result comment", () => {
    expect(isResultComment(HANDOVER_TAG.write({ state: "wrapped-up", ask: 7, run: 42 }))).toBe(false);
  });
});

/**
 * The machinery's own hold on a node's turn (#965).
 *
 * The tag is read for one question — is a run of the machinery's outstanding here — and
 * written as one word, so there is nothing to round-trip. What matters is where it stops:
 * it is not a dispatch marker, it names no agent, and it is prose-only, so a body that
 * merely SHOWS it says nothing.
 */
describe("HOLD_TAG", () => {
  test("it is written as one word, and read off prose", () => {
    const body = HOLD_TAG.write("validation");
    expect(body).toBe("<!-- atomaton:hold=validation -->");
    expect(HOLD_TAG.readProse(body)).toBe("validation");
    expect(HOLD_TAG.hasProse(body)).toBe(true);
  });

  test("a fenced sample is documentation, not the machinery holding the turn", () => {
    const body = ["```html", HOLD_TAG.write("validation"), "```"].join("\n");
    expect(HOLD_TAG.readProse(body)).toBeUndefined();
    expect(HOLD_TAG.hasProse(body)).toBe(false);
  });

  test("it strips out of the text an agent reads, like every other tag", () => {
    const body = [HOLD_TAG.write("validation"), "CI is running."].join("\n");
    expect(withoutTags(body)).toBe("CI is running.");
  });

  /**
   * The two readers the hold must NOT answer, because they are the questions a dispatch
   * asks and the push ask's identity depends on their answers not changing (#965): a
   * hold is not a dispatch marker, so `askSuperseded`'s run-coming branch stays shut for
   * it, and it names no agent, so nothing is dispatched for it.
   */
  test("it is neither a dispatch marker nor a request for an agent", () => {
    const body = HOLD_TAG.write("validation");
    expect(DISPATCH_TAG.readProse(body)).toBeUndefined();
    expect(AGENT_TAG.readProse(body)).toBeUndefined();
    expect(isResultComment(body)).toBe(false);
  });
});

/**
 * The question the tallies ask of a body, which the agent tag alone no longer answers.
 */
describe("isResultComment", () => {
  /**
   * `atomaton:agent` says which agent wrote a body, and since #354 every turn-ending
   * comment a run writes carries it — so the tag alone no longer answers "is this a
   * result comment", which is what the no-progress count reads.
   *
   * A parked turn is the case that matters: the run ended inside a child-starting tool,
   * so its work is UNDER the node rather than reported on it. A long orchestration parks
   * once per batch, so counting those would reach any ceiling with an agent loop that is
   * not happening.
   */
  test("a result comment is not a parked turn, a quotation, or a fenced sample", () => {
    const result = [AGENT_TAG.write("engineer"), CHANGED_TAG.write("yes"), "Done."].join("\n");
    expect(isResultComment(result)).toBe(true);

    const parked = [AGENT_TAG.write("atomaton"), ENDED_TAG.write({ verb: "waiting", answers: 7, run: 9 })].join("\n");
    expect(isResultComment(parked)).toBe(false);

    // ...but `waiting` is not the whole answer (#937): a turn that ended holding the
    // node for the checks its merge needed says `waiting` too, and `post-result-comment`
    // is the writer that puts `changed` beside it. Counted, so a wait that keeps
    // re-arming reaches the chain's ceilings; the park above stays out, because the
    // tool that parks writes no `changed` tag.
    const awaitingChecks = [
      AGENT_TAG.write("reviewer"),
      CHANGED_TAG.write("no"),
      ENDED_TAG.write({ verb: "waiting", answers: 7, run: 9 }),
      "The required check has not finished.",
    ].join("\n");
    expect(isResultComment(awaitingChecks)).toBe(true);

    const quoted = [QUOTES_TAG.write(12), result].join("\n");
    expect(isResultComment(quoted)).toBe(false);

    const documented = ["```", result, "```"].join("\n");
    expect(isResultComment(documented)).toBe(false);

    expect(isResultComment("just a remark")).toBe(false);
  });
});


/**
 * The write side of the llm-context tag, which every notice addressed to a person used to
 * spell out by hand.
 */
describe("withLLMContext", () => {
  test("the tag is the body's first line, and the body is under it untouched", () => {
    const body = "Atomaton: this is a notice for the person reading it.";
    for (const value of ["exclude", "include"] as const) {
      const written = withLLMContext(value, body);
      expect(written.split("\n")[0]).toBe(LLM_CONTEXT_TAG.write(value));
      expect(written.split("\n").slice(1).join("\n")).toBe(body);
      // Read back off a body GitHub handed over, not off the string `write` returned.
      expect(LLM_CONTEXT_TAG.readProse(written)).toBe(value);
    }
  });

  test("a multi-line body keeps every line it had", () => {
    const written = withLLMContext("exclude", ["one", "", "- two", ""].join("\n"));
    expect(written).toBe(`${LLM_CONTEXT_TAG.write("exclude")}\none\n\n- two\n`);
  });
});

/**
 * The head a validation's report comment is for (#995).
 *
 * Validation reports are one comment per head: a re-validation of the same commit edits
 * the report that is already there, and a new head posts its own. The tag is how the
 * second run finds the first one's comment, so it has to read back off the body GitHub
 * hands over — not off the string `write` returned.
 */
describe("REPORT_HEAD_TAG", () => {
  const HEAD = "abc123def4567890abcdef1234567890abcdef12";

  test("the head round-trips through a body GitHub hands back", () => {
    const body = withLLMContext("include", [REPORT_HEAD_TAG.write(HEAD), "Atomaton: CI concluded failure."].join("\n"));
    expect(body.split("\n")[1]).toBe(`<!-- atomaton:report-head=${HEAD} -->`);
    expect(REPORT_HEAD_TAG.readProse(body)).toBe(HEAD);
  });

  test("two heads do not read as one another", () => {
    const other = REPORT_HEAD_TAG.write("def456abc1237890abcdef1234567890abcdef12");
    expect(REPORT_HEAD_TAG.readProse(other)).toBe("def456abc1237890abcdef1234567890abcdef12");
    expect(REPORT_HEAD_TAG.readProse(other)).not.toBe(HEAD);
  });

  // Every marker is stripped from the text an agent is given, and a new one joins that
  // list by existing — nothing has to remember to add it.
  test("it does not reach the model as part of the conversation", () => {
    const body = [REPORT_HEAD_TAG.write(HEAD), "Atomaton: CI concluded failure."].join("\n");
    expect(withoutTags(body)).toBe("Atomaton: CI concluded failure.");
  });

  // The same reason every reader goes through `proseOnly`: a person explaining the format
  // writes the tag in a fence, and their sample is not this machinery's record.
  test("a sample in a fence is not a report's head", () => {
    const body = ["A person quoting the format:", "```html", REPORT_HEAD_TAG.write(HEAD), "```"].join("\n");
    expect(REPORT_HEAD_TAG.readProse(body)).toBeUndefined();
  });

  test("it is not the search form, which GitHub would not match", () => {
    expect(REPORT_HEAD_TAG.search(HEAD)).toBe(`atomaton:report-head=${HEAD}`);
    expect(REPORT_HEAD_TAG.search(HEAD)).not.toContain("<!--");
  });
});

/**
 * The form GitHub search can actually match.
 *
 * Measured the hard way: a work-tree walk searched for `write()`'s output and found
 * none of its children, on a repository where every one of them carried the tag.
 * GitHub does not match `<!-- ... -->`, so the search form is the tag text alone —
 * and it lives here rather than being typed out at each call site, which is the
 * duplication the literal `atomaton:parent=` had reached across the callers.
 */
describe("search", () => {
  test("is the tag text without the comment wrapper", () => {
    expect(PARENT_ISSUE_TAG.search(803)).toBe("atomaton:parent-issue=803");
  });

  test("and is therefore not what write produces", () => {
    expect(PARENT_ISSUE_TAG.search(803)).not.toBe(PARENT_ISSUE_TAG.write(803));
    expect(PARENT_ISSUE_TAG.search(803)).not.toContain("<!--");
  });

  /**
   * Two tags must not search as one another: a query for one that is a prefix of
   * another's returns both, and the caller cannot tell. This pair used to be
   * `atomaton:parent` and `atomaton:parent-issue`, where the first IS a prefix of the
   * second up to the `=` — the reason `search` puts the value straight after the name.
   */
  test("two tags do not search as one another", () => {
    expect(AGGREGATED_TAG.search(803)).not.toBe(PARENT_ISSUE_TAG.search(803));
    expect(PARENT_ISSUE_TAG.search(803)).not.toContain(AGGREGATED_TAG.search(803));
  });
});
