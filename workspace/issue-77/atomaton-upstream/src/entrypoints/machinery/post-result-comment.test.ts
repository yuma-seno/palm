import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addressed } from "../../domain/work/testing/addressee.ts";
import { buildCommentBody, makesCompletionMention } from "./lib/post-result/comment-body.ts";
import { buildFooter } from "./lib/post-result/footer.ts";
import { lastAgentText } from "./lib/post-result/run-facts.ts";
import type { Session } from "../../domain/work/session.ts";
import { logExcerpt } from "./lib/failure-notice.ts";
import { parseGithubOutput, postedBody, runWithFakeGh, scriptPath, type FakeGhRule, threadReadPrecedes } from "./testing/harness.ts";

describe("post-result-comment.ts buildCommentBody", () => {
  test("mentions notify when there is no directive and the chain does not continue", () => {
    const body = buildCommentBody({
      agent: "atomaton",
      notify: "octocat",
      runUrl: "http://example.com/run/1",
      output: "All done.",
    });
    expect(body).toContain("<!-- atomaton:agent=atomaton -->");
    expect(body).toContain("All done.");
    expect(body).toContain("@octocat");
    expect(body).toContain("_run by [atomaton](http://example.com/run/1)_");
  });

  /**
   * #937: the comment a turn waiting for checks leaves says `waiting`, and mentions
   * nobody.
   *
   * Both halves are the thread's next reader's input. `waiting` is what makes
   * `threadHold` read the node as parked — a person is not holding it, so a green
   * verdict may dispatch the agent this pull request names. And the mention is the
   * notification budget: "no agent will be automatically executed next" is false
   * while the machinery holds the node for the checks it armed.
   */
  test("a turn waiting for checks writes `waiting`, and mentions nobody", () => {
    const args = {
      agent: "reviewer",
      notify: "octocat",
      readinessBlockers: ["checks-pending"],
      runUrl: "http://example.com/run/1",
      output: "The required check `test` has not finished, so this merge cannot be decided.",
    };
    const body = buildCommentBody(args);
    expect(body).toContain("<!-- atomaton:ended=waiting answers=0 run=0 -->");
    expect(body).not.toContain("handoff");
    expect(body).not.toContain("@octocat");
    expect(makesCompletionMention(args)).toBe(false);
    // The report itself still reaches the thread: this is a comment with content, not
    // a silence.
    expect(body).toContain("has not finished");
  });

  /**
   * The other side of both conditions: a reviewer that delivered a judgement — a
   * merge, or a directive naming who runs next — keeps the ending and the mention a
   * finished run has.
   */
  test("a reviewer that merged, or handed off, is not waiting for checks", () => {
    const merged = buildCommentBody({
      agent: "reviewer",
      notify: "octocat",
      readinessBlockers: ["checks-pending"],
      merged: true,
      runUrl: "http://example.com/run/1",
      output: "Merged.",
    });
    expect(merged).toContain("<!-- atomaton:ended=done");
    expect(merged).toContain("@octocat");

    const handedOff = buildCommentBody({
      agent: "reviewer",
      notify: "octocat",
      readinessBlockers: ["checks-pending"],
      directive: addressed("engineer"),
      runUrl: "http://example.com/run/1",
      output: "Three defects.\n\n/engineer",
    });
    expect(handedOff).toContain("<!-- atomaton:ended=handoff");
    expect(handedOff).not.toContain("@octocat");
  });

  /**
   * #1118: the tag this comment writes and the label the runner decides are one
   * ending, because both were handed the same read of the thread.
   *
   * The run behind #1105 dispatched another node mid-work and then handed off: the
   * runner's own ops-log read called that a park while this tag said `handoff`, so the
   * thread promised a dispatch that had been dropped. Work open under the node is the
   * park now, and a hand-off written over it wins. A park is not a finish (#208): a
   * turn whose work is running UNDER the node has not handed back to a person, and
   * `waiting` is the word `endedTag` has for it — the ending is what every later reader
   * asks, so a park that wrote `done` said "nothing is happening here" about a subtree
   * that was already working.
   */
  test("work open under the node writes `waiting`, and a hand-off over it writes `handoff`", () => {
    const parked = buildCommentBody({
      agent: "engineer",
      notify: "octocat",
      openUnder: 1,
      runUrl: "http://example.com/run/1",
      output: "Opened PR #9. Running CI.",
    });
    expect(parked).toContain("<!-- atomaton:ended=waiting");
    expect(parked).not.toContain("handoff");
    // A park beats the directive beside it (`endingOf`): the child is already running,
    // so the thread's ball is the machinery's and not a successor agent's.
    expect(parked).not.toContain("No agent runs next");
    expect(parked).not.toContain("@octocat");

    const handedOff = buildCommentBody({
      agent: "engineer",
      notify: "octocat",
      openUnder: 1,
      directive: addressed("reviewer"),
      runUrl: "http://example.com/run/1",
      output: "Opened PR #9 and handed the review over.\n\n/reviewer",
    });
    expect(handedOff).toContain("<!-- atomaton:ended=handoff");
    // A hand-off silences the machinery's own sentence: somebody is already coming.
    expect(handedOff).not.toContain("@octocat");
  });

  /**
   * The escaped-mention notice belongs with what the agent wrote, and above the
   * run footer -- somebody scanning the comment for what happened reads the top,
   * and reads the footer only when they want the run.
   */
  test("says so when a mention was defused, between the report and the footer", () => {
    const body = buildCommentBody({
      agent: "engineer",
      runUrl: "http://example.com/run/1",
      output: "Following `@torvalds`' approach.",
      escapedMentions: ["torvalds"],
    });
    expect(body).toContain("Nobody was notified");
    expect(body.indexOf("Nobody was notified")).toBeGreaterThan(body.indexOf("Following"));
    expect(body.indexOf("Nobody was notified")).toBeLessThan(body.indexOf("_run by"));
  });

  /**
   * A run the loop guard stopped names the call that repeated. The verdict is
   * structured in the session, so the comment can say what happened without sending
   * the person to the workflow log.
   *
   * `failed` rather than `loop`, because that is the word atoma records a tool-loop
   * abort under (#610): a section keyed on the ending word would be hidden on every
   * run it is for, which is the gap this pins shut.
   */
  test("names the call the loop guard stopped, without the log", () => {
    const body = buildCommentBody({
      agent: "engineer",
      endedBecause: "failed",
      runUrl: "http://example.com/run/1",
      output: "Halfway through the file.",
      loopAbort: { rule: "identical_answers", tool: "read", arguments: '{"path":"a.rs"}', count: 4, capped: false },
    });
    expect(body).toContain("loop guard stopped this run");
    expect(body).toContain("`read`");
    expect(body).toContain('{"path":"a.rs"}');
    expect(body).toContain("4 times in a row");
    expect(body, "and the failure notice it belongs to is still there").toContain("did not finish");
  });

  test("and says nothing about a loop when the run did not loop", () => {
    const body = buildCommentBody({
      agent: "engineer",
      endedBecause: "completed",
      runUrl: "http://example.com/run/1",
      output: "All done.",
    });
    expect(body).not.toContain("loop guard");
  });

  /** The word alone carries no verdict, so it renders no section either. */
  test("a loop ending with no verdict says nothing about the loop guard", () => {
    const body = buildCommentBody({
      agent: "engineer",
      endedBecause: "loop",
      runUrl: "http://example.com/run/1",
      output: "Halfway through the file.",
    });
    expect(body).not.toContain("loop guard stopped this run");
  });

  test("and says nothing when nothing was defused", () => {
    const body = buildCommentBody({
      agent: "engineer",
      runUrl: "http://example.com/run/1",
      output: "All done.",
    });
    expect(body).not.toContain("Nobody was notified");
  });

  /**
   * The directive names a run that a stop cancelled, so it is a plan rather than a
   * fact and silences nothing. Without this the comment believed the handoff it
   * could see over the stop it could not: nothing ran next, and nobody was told.
   */
  test("keeps the mention when a stop cancelled the directive's handoff", () => {
    const body = buildCommentBody({
      agent: "atomaton",
      notify: "octocat",
      directive: addressed("engineer"),
      endedBecause: "stopped",
      runUrl: "http://example.com/run/1",
      output: "Handing off.",
    });
    expect(body).toContain("@octocat");
    expect(body).toContain("Stopped on request");
  });

  test("and when a spent time budget cancelled it", () => {
    const body = buildCommentBody({
      agent: "atomaton",
      notify: "octocat",
      directive: addressed("engineer"),
      endedBecause: "runtime",
      runUrl: "http://example.com/run/1",
      output: "Handing off.",
    });
    expect(body).toContain("@octocat");
  });

  /**
   * A stop lands at a turn boundary, so a run reading files when it arrives has said
   * nothing and there is nothing to salvage either. The comment is then entirely the
   * machinery's: that it stopped, that the session survived, and how to resume.
   * Saying so outright matters, because a report-shaped comment with no report in it
   * otherwise reads as a run that finished with nothing to say.
   */
  test("says outright when the run was cut short having said nothing", () => {
    const body = buildCommentBody({
      agent: "engineer",
      notify: "octocat",
      wroteNothing: true,
      endedBecause: "stopped",
      runUrl: "http://example.com/run/1",
      output: "_This run was stopped before it said anything._",
    });
    expect(body).toContain("ended before it said anything at all");
    expect(body).toContain("saved session");
    expect(body).toContain("!resume");
    expect(body).toContain("@octocat");
    // Not the salvage warning: that one promises a sentence from the middle of the
    // work, and there is none.
    expect(body).not.toContain("Below is the last thing it said");
  });

  /**
   * Observed in production on #839, on the first run that reached this line after a
   * stop: the comment told the person who had just stopped the run that it had
   * completed. It had said nothing at all.
   */
  test("does not tell someone who stopped a run that it completed", () => {
    const body = buildCommentBody({
      agent: "engineer",
      notify: "octocat",
      wroteNothing: true,
      endedBecause: "stopped",
      runUrl: "http://example.com/run/1",
      output: "_This run was stopped before it said anything._",
    });
    expect(body).toContain("@octocat");
    expect(body).toContain("was stopped before it finished");
    expect(body).not.toContain("task completed");
  });

  test("nor that one which ran out of time completed", () => {
    const body = buildCommentBody({
      agent: "engineer",
      notify: "octocat",
      endedBecause: "runtime",
      runUrl: "http://example.com/run/1",
      output: "Got partway.",
    });
    expect(body).toContain("ran out of time before it finished");
    expect(body).not.toContain("task completed");
  });

  /**
   * The advice has to be followable, and on a merged pull request it is not: the work
   * is on the default branch, GitHub cannot reopen the pull request, and no run can be
   * started there. The sentence a person needs is the thread the follow-up belongs on
   * (#455). Observed on a stopped reviewer's report over a merged pull request.
   */
  test("stops advising a resume when the pull request merged", () => {
    const body = buildCommentBody({
      agent: "reviewer",
      notify: "octocat",
      endedBecause: "stopped",
      runUrl: "http://example.com/run/1",
      output: "Stopping here.",
      target: { known: true, kind: "pr", state: "done" },
      parentIssue: 441,
    });
    expect(body).toContain("merged already");
    expect(body).toContain("Continue on #441");
    expect(body).not.toContain("!resume");
  });

  test("points at the thread even when it has no number", () => {
    const body = buildCommentBody({
      agent: "reviewer",
      notify: "octocat",
      endedBecause: "stopped",
      runUrl: "http://example.com/run/1",
      output: "Stopping here.",
      target: { known: true, kind: "pr", state: "done" },
    });
    expect(body).toContain("Continue on the issue this pull request delivered");
    expect(body).not.toContain("!resume");
  });

  /** A close that merged nothing can be undone, so the advice names the undo. */
  test("names the reopen when the thread was closed without merging", () => {
    const body = buildCommentBody({
      agent: "engineer",
      notify: "octocat",
      endedBecause: "stopped",
      runUrl: "http://example.com/run/1",
      output: "Stopping here.",
      target: { known: true, kind: "pr", state: "abandoned" },
    });
    expect(body).toContain("reopen it");
    expect(body).not.toContain("!resume");
  });

  /**
   * An unread state is not evidence that the thread is closed. Keeping the resume
   * sentence is safe in the one direction: a person can act on it once the state is read.
   */
  test("keeps the resume when the state could not be read", () => {
    const body = buildCommentBody({
      agent: "engineer",
      notify: "octocat",
      endedBecause: "stopped",
      runUrl: "http://example.com/run/1",
      output: "Stopping here.",
      target: { known: false, why: "gh failed" },
    });
    expect(body).toContain("!resume");
  });

  /** The ordinary ending keeps the sentence it always had. */
  test("a run that finished still says so", () => {
    const body = buildCommentBody({
      agent: "engineer",
      notify: "octocat",
      reported: true,
      runUrl: "http://example.com/run/1",
      output: "All done.",
    });
    expect(body).toContain("task completed");
  });

  /**
   * And a run that ended of its own accord without writing one does not get it. Three
   * of 396 sessions ended this way with the core recording `completed`, after 313, 173
   * and 110 tool calls -- and each was told "task completed. Please review the
   * results", over a comment holding no results to review.
   */
  test("a run that ended without writing a report is not told it completed", () => {
    const body = buildCommentBody({
      agent: "engineer",
      notify: "octocat",
      reported: false,
      runUrl: "http://example.com/run/1",
      output: "",
    });
    expect(body).toContain("@octocat");
    expect(body).toContain("ended without writing a report");
    expect(body).not.toContain("task completed");
  });

  /**
   * `atomaton:ended` answers one question -- was this node INTERRUPTED -- because
   * `!resume` is its only reader and that is what it picks nodes by. A run that
   * reported nothing was not interrupted: it ended believing itself done, so resuming
   * it would restart an agent with nothing left to do. The person the mention fetches
   * is what it needs instead.
   */
  test("a run that said nothing is not tagged as one to resume", () => {
    const body = buildCommentBody({
      agent: "engineer",
      reported: false,
      runUrl: "http://example.com/run/1",
      output: "",
    });
    expect(body).toContain("<!-- atomaton:ended=done answers=0 run=0 -->");
  });

  test("omits the mention when a directive is present", () => {
    const body = buildCommentBody({
      agent: "atomaton",
      notify: "octocat",
      directive: addressed("engineer"),
      runUrl: "http://example.com/run/1",
      output: "Handing off.",
    });
    expect(body).not.toContain("@octocat");
  });

  /**
   * A run that dispatched somewhere else did not hand THIS node to anyone (#449). The
   * old tag said `handoff` for any chain that continued, which is how merged pull
   * requests came to read as "an agent is working here" forever: their post-merge
   * dispatch of the issue they delivered was written onto the pull request. The tag
   * describes the node it is written on, so it is `done` — `handoff` is for a
   * directive that names the next agent HERE.
   */
  test("omits the mention when the chain already continues", () => {
    const body = buildCommentBody({
      agent: "atomaton",
      notify: "octocat",
      chainContinues: "true",
      runUrl: "http://example.com/run/1",
      output: "Dispatched.",
    });
    expect(body).not.toContain("@octocat");
    expect(body).toContain("ended=done");
    expect(body).not.toContain("ended=handoff");
  });

  /** The contrast: a directive naming the next agent on this node still holds it. */
  test("tags a directive handoff as one, on the node it hands over", () => {
    const body = buildCommentBody({
      agent: "atomaton",
      directive: addressed("engineer"),
      chainContinues: "true",
      runUrl: "http://example.com/run/1",
      output: "Handing off.",
    });
    expect(body).toContain("ended=handoff");
  });

  // Closing a sub-issue is what wakes its parent, in a later workflow run that
  // this one cannot see -- so `chainContinues` is false here and the mention
  // would otherwise ask a person to act on work that is still moving.
  test("omits the mention when a closed sub-issue hands back to its parent", () => {
    const body = buildCommentBody({
      agent: "engineer",
      notify: "octocat",
      reported: true,
      isSubIssue: true,
      issueClosed: true,
      runUrl: "http://example.com/run/1",
      output: "Merged in PR #173. Closing this sub-task.",
    });
    expect(body).not.toContain("@octocat");
  });

  /**
   * The same hand-back, by a child that wrote nothing. The parent is woken to
   * aggregate what its children found and this one left it nothing to find, so the
   * silence has nobody left to hand to.
   */
  test("keeps it when the closed sub-issue's run left nothing to hand back", () => {
    const body = buildCommentBody({
      agent: "engineer",
      notify: "octocat",
      reported: false,
      isSubIssue: true,
      issueClosed: true,
      runUrl: "http://example.com/run/1",
      output: "",
    });
    expect(body).toContain("@octocat");
  });

  test("keeps the mention when a sub-issue run ends with the sub-issue open", () => {
    const body = buildCommentBody({
      agent: "engineer",
      notify: "octocat",
      reported: true,
      isSubIssue: true,
      issueClosed: false,
      runUrl: "http://example.com/run/1",
      output: "I could not finish this.",
    });
    expect(body).toContain("@octocat");
  });

  test("appends the ran-out warning", () => {
    const body = buildCommentBody({
      agent: "engineer",
      endedBecause: "runtime",
      runUrl: "http://example.com/run/1",
      output: "Still working.",
    });
    expect(body).toContain("The run ran out of time");
    expect(body).toContain("`/engineer`");
  });
  // The line has to say the session survived: that is the entire difference between
  // a stop and cancelling the workflow run, and the person who asked cannot tell
  // which one they got from anywhere else.
  test("a stop says the session is saved and how to continue", () => {
    const body = buildCommentBody({
      agent: "engineer",
      endedBecause: "stopped",
      runUrl: "http://example.com/run/1",
      output: "Halfway through.",
    });
    expect(body).toContain("Stopped on request");
    expect(body).toContain("session is saved");
    expect(body).toContain("`!resume`");
  });

  /**
   * There used to be a test here for a stop and a limit arriving together, with a
   * rule about which won. Both were booleans the runner set by guessing, and it
   * could set both.
   *
   * It cannot now: the core records ONE word for how the run ended, and this reads
   * it. The case the test covered is gone rather than handled, which is the better
   * outcome and worth saying rather than leaving as a test that vanished.
   */
  test("the ceiling a run hit is named, and this runner only ever hits the clock", () => {
    const outOfTime = buildCommentBody({
      agent: "engineer",
      endedBecause: "runtime",
      notify: "alice",
      runUrl: "http://example.com/run/1",
      output: "Halfway through.",
    });
    expect(outOfTime).toContain("ran out of time");
    // The sentence this replaces. `--max-iterations` is never passed, so a run that
    // hit a ceiling always hit the clock — and it was told it had run out of
    // iterations every time.
    expect(outOfTime).not.toContain("ran out of iterations");
  });

  test("an iteration ceiling, which a project can still set, is named as one", () => {
    const body = buildCommentBody({
      agent: "engineer",
      endedBecause: "iterations",
      notify: "alice",
      runUrl: "http://example.com/run/1",
      output: "Halfway through.",
    });
    expect(body).toContain("ran out of iterations");
  });

  /**
   * The repetition circuit breaker is a third way a run stops itself, and it gets its
   * own sentence: "ran out of time" would send a person to re-scope a task that was
   * never too big, when the thing to do is simply ask the same turn again.
   */
  test("a run cut off for repeating itself says so, not that it ran out of time", () => {
    const body = buildCommentBody({
      agent: "engineer",
      endedBecause: "loop",
      notify: "alice",
      runUrl: "http://example.com/run/1",
      output: "Halfway through.",
    });
    expect(body).toContain("got stuck repeating itself");
    expect(body).not.toContain("ran out of time");
  });

  /**
   * The model's context window is a fourth ceiling, and it gets its own sentence for
   * the same reason the other two did: "ran out of time" would send a person to wait
   * or retry, when the way out is a larger `context_limit` or a smaller task.
   */
  test("a run cut off by its context window says so, not that it ran out of time", () => {
    const body = buildCommentBody({
      agent: "engineer",
      endedBecause: "context_limit",
      notify: "alice",
      runUrl: "http://example.com/run/1",
      output: "Halfway through.",
    });
    expect(body).toContain("ran out of context");
    expect(body).toContain("The run ran out of context");
    expect(body).not.toContain("ran out of time");
  });

  /**
   * In the footer, where the machine's own facts about the run already are. Said
   * there rather than left to the agent because asking did not work: over 396
   * sessions, 30 runs carried a problem a server reported about itself and 3
   * mentioned it (#940). A reader has to be able to see that this sentence is the
   * machinery's -- an agent's own report of a broken tool is worth more, and the two
   * must not be mistaken for each other.
   *
   * Plain italic, in the voice of the token line and the run link, and deliberately
   * not a `⚠️`. That marker means one thing in this footer -- the run was cut off and
   * a person has to continue it -- and that notice is the one line here anybody has
   * to act on. This one is a count, and most of what it counts is a guard doing its
   * job: 107 of 396 runs carried a refused or errored call, so marking it would put a
   * warning sign on a quarter of all comments and the meaningful one would stop being
   * read.
   */
  test("what the tools did to the run reads as the machine's, under the run link", () => {
    const body = buildCommentBody({
      agent: "engineer",
      endedBecause: "runtime",
      runUrl: "http://example.com/run/1",
      output: "LGTM.",
      toolTrouble: "Counted from the session: 1 problem a server reported about itself (`search`).",
    });
    expect(body).toContain("\n_Counted from the session: 1 problem a server reported about itself (`search`)._");
    expect(body.indexOf("Counted from the session")).toBeGreaterThan(body.indexOf("_run by"));
    expect(body.indexOf("Counted from the session")).toBeGreaterThan(body.indexOf("LGTM."));
    // Above the continuation notice: the count is a fact, the notice is the action,
    // and the action reads last.
    expect(body.indexOf("Counted from the session")).toBeLessThan(body.indexOf("The run ran out of time"));
    // And the notice keeps the only warning sign in the footer, which is what makes
    // it findable at a glance.
    expect(body.split("⚠️").length - 1, "one ⚠️ in the footer, on the line that needs a person").toBe(1);
  });

  /** The ordinary run. Nothing to count is nothing to say. */
  test("and is absent when the tools gave the run no trouble", () => {
    const body = buildCommentBody({
      agent: "engineer",
      runUrl: "http://example.com/run/1",
      output: "LGTM.",
    });
    expect(body).not.toContain("Counted from the session");
  });

  /**
   * #972: the report is the one text in this comment the machinery did not write.
   *
   * The tags this file writes are its own, in their own places, and one of them is the
   * ending. The agent's text is beside them, and when it quotes the wire form to
   * explain it — PR #969's ending quoted the `took` marker while describing a test
   * fixture — the marker reached the thread in prose and the guard read it as a claim:
   * the node then read as an agent's for as long as the thread lasts, and two of a
   * person's commands were taken down. A fence is somebody explaining the format, so
   * that sample stays.
   */
  test("strips a marker the run's report quotes, and leaves a fenced sample", () => {
    const marker = "<!-- atomaton:took=999 run=3 -->";
    const body = buildCommentBody({
      agent: "atomaton",
      runUrl: "http://example.com/run/1",
      output: [
        `I used the wire form \`${marker}\` as a fixture.`,
        "",
        "```html",
        marker,
        "```",
      ].join("\n"),
    });

    // Exactly the one in the fence: the quoted one is gone.
    expect(body.match(/atomaton:took/g)).toHaveLength(1);
    expect(body).toContain("I used the wire form");
  });

  /**
   * The parent of a child that stopped is named, because its own thread still says an
   * agent holds the turn and this comment is the only place the death is reported
   * (`domain/work/parked-parent.ts`).
   */
  test("a stopped run on a node whose parent is parked says so", () => {
    const parked = { parent: 42, open: true, parked: true };
    for (const endedBecause of ["failed", "stopped"]) {
      const body = buildCommentBody({
        agent: "engineer",
        notify: "octocat",
        endedBecause,
        isSubIssue: true,
        parentWait: parked,
        runUrl: "http://example.com/run/1",
        output: "Work in progress.",
      });
      expect(body, endedBecause).toContain("Parent #42");
      expect(body, endedBecause).toContain("parked on the work under it");
    }
  });

  /** A parent that is not parked is nobody's business in this comment. */
  test("an ordinary ending, or a parent that is not waiting, keeps the sentence out", () => {
    const parked = { parent: 42, open: true, parked: true };
    const finished = buildCommentBody({
      agent: "engineer",
      notify: "octocat",
      endedBecause: "completed",
      isSubIssue: true,
      parentWait: parked,
      runUrl: "http://example.com/run/1",
      output: "All done.",
    });
    expect(finished).not.toContain("Parent #42");
    const elsewhere = buildCommentBody({
      agent: "engineer",
      notify: "octocat",
      endedBecause: "failed",
      isSubIssue: true,
      parentWait: { parent: 42, open: true, parked: false },
      runUrl: "http://example.com/run/1",
      output: "Work in progress.",
    });
    expect(elsewhere).not.toContain("Parent #42");
  });
});

describe("post-result-comment.ts main", () => {
  /**
   * The path is required, and this is why.
   *
   * It used to open `atomaton_output.txt` relative to the working directory. A change
   * moved the run's files out of the work tree and the read went to a path that no
   * longer existed -- landing in the "empty output" branch, whose message reads
   * like a session that ended via a tool call. Two releases shipped where no
   * agent's report reached anyone, with every step reporting success.
   *
   * A default would put that back for any caller that forgot the argument. Exiting
   * non-zero instead makes a missing argument a failed step, which is the one thing
   * the original could not be.
   */
  test("refuses to run without --output rather than guessing a path", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-post-result-"));
    try {
      // A file the old relative read would have found and posted from.
      writeFileSync(join(dir, "atomaton_output.txt"), "All done.");
      const r = runWithFakeGh(
        scriptPath("post-result-comment.ts"),
        ["--number", "5", "--agent", "engineer", "--run-url", "http://example.com/run/1"],
        { cwd: dir, rules: [{ match: ["comments", "POST"] }] },
      );
      expect(r.status, "a missing --output is a failed step, not a silent skip").not.toBe(0);
      expect(r.ghCalls.length).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  /**
   * The same empty output, and the opposite answer, because the two empties mean
   * opposite things.
   *
   * A session-ending tool call chose to end and posted its own comment. A stop did
   * not choose anything: it arrives at a turn boundary, so a run reading files when
   * it lands has said nothing and has nothing to salvage. Measured on #831 -- nine
   * iterations, every one a tool call, no assistant text at all. Skipping there
   * drops the machinery's own sentence along with the agent's silence.
   */
  /**
   * The verdict reaches the comment through `main`, not only through
   * `buildCommentBody`, because the gate that decides it lives in `main` and that is
   * where it went wrong (#610): it read `endedBecause === "loop"`, and atoma records
   * this abort as `failed`, so the section was hidden on every run it is for while
   * every `buildCommentBody` test passed.
   *
   * Held here on a session, so the assertion is about the whole path: the entry's
   * verdict in, the warning block out.
   */
  test("names the repeated call from the session's verdict on a failed run", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-post-result-"));
    try {
      writeFileSync(join(dir, "atomaton_output.txt"), "Halfway through the file.");
      writeFileSync(
        join(dir, "session.json"),
        JSON.stringify({
          messages: [{ role: "assistant", content: "Halfway through the file." }],
          atoma_runs: [
            {
              ended_because: "failed",
              loop_abort: {
                rule: "identical_answers",
                tool: "read",
                arguments: '{"path":"src/domain/tool_loop.rs"}',
                count: 4,
                call: 5,
                capped: false,
                last_error: null,
              },
            },
          ],
        }),
      );
      const r = runWithFakeGh(
        scriptPath("post-result-comment.ts"),
        [
          "--number", "610", "--type", "issue", "--agent", "engineer", "--notify", "octocat",
          "--ended-because", "failed", "--run-url", "http://example.com/run/1",
          "--session", join(dir, "session.json"), "--output", join(dir, "atomaton_output.txt"),
        ],
        { cwd: dir, env: { GITHUB_REPOSITORY: "owner/repo" }, rules: [{ match: ["comments", "POST"], stdout: "42" }] },
      );
      expect(r.status).toBe(0);
      const body = r.ghCalls.find((c) => c.join(" ").includes("_run by"))?.join(" ") ?? "";
      expect(body, "the section the gate used to hide").toContain("loop guard stopped this run");
      expect(body).toContain("`read`");
      expect(body).toContain('{"path":"src/domain/tool_loop.rs"}');
      expect(body).toContain("4 times in a row");
      expect(body, "and the failure notice it belongs to is still there").toContain("did not finish");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  /** And an ordinary failure carries none of it, which is the same path one field apart. */
  test("says nothing about the loop guard when the session carries no verdict", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-post-result-"));
    try {
      writeFileSync(join(dir, "atomaton_output.txt"), "Halfway through the file.");
      writeFileSync(
        join(dir, "session.json"),
        JSON.stringify({
          messages: [{ role: "assistant", content: "Halfway through the file." }],
          atoma_runs: [{ ended_because: "failed" }],
        }),
      );
      const r = runWithFakeGh(
        scriptPath("post-result-comment.ts"),
        [
          "--number", "610", "--type", "issue", "--agent", "engineer", "--notify", "octocat",
          "--ended-because", "failed", "--run-url", "http://example.com/run/1",
          "--session", join(dir, "session.json"), "--output", join(dir, "atomaton_output.txt"),
        ],
        { cwd: dir, env: { GITHUB_REPOSITORY: "owner/repo" }, rules: [{ match: ["comments", "POST"], stdout: "42" }] },
      );
      expect(r.status).toBe(0);
      const body = r.ghCalls.find((c) => c.join(" ").includes("_run by"))?.join(" ") ?? "";
      expect(body).not.toContain("loop guard");
      expect(body, "the notice every failed run gets still goes out").toContain("did not finish");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("posts for a stopped run that said nothing, rather than skipping with it", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-post-result-"));
    try {
      writeFileSync(join(dir, "atomaton_output.txt"), "");
      const r = runWithFakeGh(
        scriptPath("post-result-comment.ts"),
        [
          "--number", "831", "--type", "issue", "--agent", "engineer", "--notify", "octocat",
          "--ended-because", "stopped", "--run-url", "http://example.com/run/1",
          "--output", join(dir, "atomaton_output.txt"),
        ],
        { cwd: dir, env: { GITHUB_REPOSITORY: "owner/repo" }, rules: [{ match: ["comments", "POST"], stdout: "{}" }] },
      );
      expect(r.status).toBe(0);
      const posted = r.ghCalls.find((c) => c.some((a) => a.includes("Stopped on request")));
      expect(posted, "a stopped run has to say that it stopped").toBeDefined();
      const body = posted?.join(" ") ?? "";
      expect(body).toContain("ended before it said anything at all");
      expect(body).toContain("!resume");
      expect(body).toContain("@octocat");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  /**
   * An empty output file with no session to read proves nothing about how the
   * run ended, so the run posts the no-report notice instead of skipping. These
   * two are #186's shape exactly -- an empty file and no session anywhere --
   * where the old skip fired on the file's emptiness alone. The proven
   * session-ending tool call, the only shape that still skips, is the pair
   * further down.
   */
  test("posts a no-report notice when the output file is missing", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-post-result-"));
    try {
      const r = runWithFakeGh(
        scriptPath("post-result-comment.ts"),
        ["--number", "5", "--type", "issue", "--agent", "atomaton", "--notify", "octocat", "--run-url", "http://example.com/run/1", "--output", join(dir, "atomaton_output.txt")],
        { cwd: dir, env: { GITHUB_REPOSITORY: "owner/repo" }, rules: [{ match: ["comments", "POST"], stdout: "42" }] },
      );
      expect(r.status).toBe(0);
      const posted = r.ghCalls.find((c) => c.join(" ").includes("_run by"))?.join(" ") ?? "";
      expect(posted, "a missing output file proves nothing about a tool call").toContain("This run ended without saying anything.");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("posts a no-report notice when atomaton_output.txt is blank", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-post-result-"));
    writeFileSync(join(dir, "atomaton_output.txt"), "   \n");
    try {
      const r = runWithFakeGh(
        scriptPath("post-result-comment.ts"),
        ["--number", "5", "--type", "issue", "--agent", "atomaton", "--run-url", "http://example.com/run/1", "--output", join(dir, "atomaton_output.txt")],
        { cwd: dir, env: { GITHUB_REPOSITORY: "owner/repo" }, rules: [{ match: ["comments", "POST"], stdout: "42" }] },
      );
      expect(r.status).toBe(0);
      const posted = r.ghCalls.find((c) => c.join(" ").includes("_run by"))?.join(" ") ?? "";
      expect(posted).toContain("This run ended without saying anything.");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  /**
   * The skip needs the session's own proof, not just an empty file.
   *
   * #194 was this shape: the core recorded `completed`, the last assistant message
   * was an empty string with no tool calls, and the skip fired -- deleting the
   * result comment, the `atomaton:ended` tag under it, and with them the guard
   * release, so the thread's `atomaton/in-progress` label deleted every person's
   * later comment. The file being empty proves nothing on its own.
   *
   * (Two older tests asserted a skip for "output file missing" and "output file
   * blank" with no session handed in. Both were this shape -- an empty file and
   * nothing to prove a tool call with -- and both now post; the tests below
   * carry their names.)
   */
  test("posts a no-report notice for a completed run whose last turn made no tool calls", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-post-result-"));
    writeFileSync(join(dir, "atomaton_output.txt"), "");
    writeFileSync(
      join(dir, "session.json"),
      JSON.stringify({
        messages: [
          { role: "user", content: "finish the work" },
          // The measured shape of #194: the model answered silence.
          { role: "assistant", content: "" },
        ],
      }),
    );
    try {
      const r = runWithFakeGh(
        scriptPath("post-result-comment.ts"),
        // prettier-ignore
        ["--number", "194", "--type", "issue", "--agent", "engineer", "--notify", "octocat", "--run-url", "http://example.com/run/1",
         "--session", join(dir, "session.json"), "--output", join(dir, "atomaton_output.txt")],
        { cwd: dir, env: { GITHUB_REPOSITORY: "owner/repo" }, rules: [{ match: ["comments", "POST"], stdout: "42" }] },
      );
      expect(r.status).toBe(0);
      const posted = r.ghCalls.find((c) => c.join(" ").includes("_run by"))?.join(" ") ?? "";
      expect(posted, "an empty completed run still leaves its ending comment").toContain("_run by");
      expect(posted).toContain("This run ended without saying anything.");
      expect(posted).toContain("<!-- atomaton:ended=done answers=0 run=0 -->");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  /**
   * #186's shape: no session file anywhere. Nothing can prove a session-ending
   * tool call spoke instead, so the run speaks -- the no-report notice.
   */
  test("posts a no-report notice when the session is missing", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-post-result-"));
    writeFileSync(join(dir, "atomaton_output.txt"), "");
    try {
      const r = runWithFakeGh(
        scriptPath("post-result-comment.ts"),
        // prettier-ignore
        ["--number", "186", "--type", "issue", "--agent", "engineer", "--notify", "octocat", "--run-url", "http://example.com/run/1",
         "--session", join(dir, "not-there.json"), "--output", join(dir, "atomaton_output.txt")],
        { cwd: dir, env: { GITHUB_REPOSITORY: "owner/repo" }, rules: [{ match: ["comments", "POST"], stdout: "42" }] },
      );
      expect(r.status).toBe(0);
      const posted = r.ghCalls.find((c) => c.join(" ").includes("_run by"))?.join(" ") ?? "";
      expect(posted, "no session to prove the skip still posts").toContain("This run ended without saying anything.");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  /** Unreadable JSON is as good as no session: nothing is proven either way. */
  test("posts a no-report notice when the session is not readable JSON", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-post-result-"));
    writeFileSync(join(dir, "atomaton_output.txt"), "");
    writeFileSync(join(dir, "session.json"), "not a session at all");
    try {
      const r = runWithFakeGh(
        scriptPath("post-result-comment.ts"),
        // prettier-ignore
        ["--number", "5", "--type", "issue", "--agent", "engineer", "--run-url", "http://example.com/run/1",
         "--session", join(dir, "session.json"), "--output", join(dir, "atomaton_output.txt")],
        { cwd: dir, env: { GITHUB_REPOSITORY: "owner/repo" }, rules: [{ match: ["comments", "POST"], stdout: "42" }] },
      );
      expect(r.status).toBe(0);
      const posted = r.ghCalls.find((c) => c.join(" ").includes("_run by"))?.join(" ") ?? "";
      expect(posted).toContain("This run ended without saying anything.");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  /**
   * What the session's last turn looks like decides nothing. Only a record does.
   *
   * This used to be the skip: a last assistant turn carrying `tool_calls` was read as
   * proof that a session-ending tool had posted its own comment. It was a guess about
   * another component's behaviour, and #441 is what the guess cost -- a run with the
   * same shape (`fetch, fetch`, then the context budget killed it) whose tool had
   * posted nothing, ending the turn with no comment and no `atomaton:ended` tag.
   *
   * Both real end-of-session shapes are here: calls with nothing after them, and calls
   * followed by the call's own result. Neither carries an ending-comment record, so
   * both post.
   */
  test("posts for a session whose last turn made tool calls, when no tool recorded an ending", () => {
    const shapes = [
      [{ role: "user", content: "hand this off" }, { role: "assistant", content: "", tool_calls: [{ id: "c1", type: "function", function: { name: "request_close_issue", arguments: "{}" } }] }],
      [
        { role: "user", content: "hand this off" },
        { role: "assistant", content: "", tool_calls: [{ id: "c1", type: "function", function: { name: "request_close_issue", arguments: "{}" } }] },
        { role: "tool", tool_call_id: "c1", content: "issue closed" },
      ],
    ];
    for (const messages of shapes) {
      const dir = mkdtempSync(join(tmpdir(), "atomaton-post-result-"));
      writeFileSync(join(dir, "atomaton_output.txt"), "");
      writeFileSync(join(dir, "session.json"), JSON.stringify({ messages }));
      try {
        const r = runWithFakeGh(
          scriptPath("post-result-comment.ts"),
          // prettier-ignore
          ["--number", "5", "--type", "issue", "--agent", "atomaton", "--notify", "octocat", "--run-url", "http://example.com/run/1",
           "--session", join(dir, "session.json"), "--output", join(dir, "atomaton_output.txt")],
          { cwd: dir, env: { GITHUB_REPOSITORY: "owner/repo" }, rules: [{ match: ["comments", "POST"], stdout: "42" }] },
        );
        expect(r.status).toBe(0);
        const posted = r.ghCalls.find((c) => c.join(" ").includes("_run by"))?.join(" ") ?? "";
        expect(posted, "the session's last turn is not evidence that something spoke for the run").toContain(
          "This run ended without saying anything.",
        );
        expect(posted).toContain("<!-- atomaton:ended=done answers=0 run=0 -->");
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  /**
   * The skip, where the tool that did the talking recorded its comment: the
   * footer is appended onto THAT comment -- the one that ended the run's turn --
   * instead of a second, content-free one posted beside it. No second POST, and
   * the tokens reach the metrics report, which counts token lines off comment
   * bodies and never saw them from these runs before.
   */
  test("appends the footer onto the tool's recorded ending comment", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-post-result-"));
    try {
      writeFileSync(join(dir, "atomaton_output.txt"), "");
      writeFileSync(join(dir, "session.json"), JSON.stringify({
        messages: [
          { role: "user", content: "open the pr" },
          { role: "assistant", content: "", tool_calls: [{ id: "c1", type: "function", function: { name: "create_pr", arguments: "{}" } }] },
          { role: "tool", tool_call_id: "c1", content: "created" },
        ],
      }));
      writeFileSync(join(dir, "ending-comment.json"), JSON.stringify({ commentId: "42", node: "5" }));
      const r = runWithFakeGh(
        scriptPath("post-result-comment.ts"),
        [
          "--number", "5", "--type", "issue", "--agent", "atomaton", "--run-url", "http://example.com/run/1",
          "--session", join(dir, "session.json"),
          "--output", join(dir, "atomaton_output.txt"),
          "--ending-comment", join(dir, "ending-comment.json"),
        ],
        {
          cwd: dir,
          env: { GITHUB_REPOSITORY: "owner/repo" },
          rules: [{ match: ["issues/comments/42"], stdout: "<!-- atomaton:ended=waiting -->\nAtomaton: PR #123 created. Running CI." }],
        },
      );
      expect(r.status).toBe(0);
      // The PATCH happened, and no second comment was posted beside it.
      expect(r.ghCalls.some((c) => c.includes("PATCH"))).toBe(true);
      expect(r.ghCalls.some((c) => c.includes("POST"))).toBe(false);
      const patched = (r.ghCalls.find((c) => c.includes("PATCH")) ?? []).join(" ");
      // The appended footer is the same one any result comment carries.
      expect(patched).toContain(
        "_run by [atomaton](http://example.com/run/1) · [metrics](https://github.com/owner/repo/blob/atomaton-data/metrics/report.md)_",
      );
      expect(patched).toContain("Atomaton: PR #123 created");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  /**
   * The appended comment is the run's ending, so it is what `comment_id` names.
   * #1242: with the output left empty, the label release anchored on the ask while
   * the thread's newest turn event was the tool's `ended=done` ending itself -- the
   * handback judgment read that as the thread having moved and stood the move down,
   * and a run that asked a person to close it kept `atomaton/in-progress`.
   */
  test("publishes the recorded ending comment as comment_id", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-post-result-"));
    const output = join(dir, "step-output");
    writeFileSync(output, "");
    try {
      writeFileSync(join(dir, "atomaton_output.txt"), "");
      writeFileSync(join(dir, "session.json"), JSON.stringify({ messages: [] }));
      writeFileSync(join(dir, "ending-comment.json"), JSON.stringify({ commentId: "42", node: "5" }));
      const r = runWithFakeGh(
        scriptPath("post-result-comment.ts"),
        [
          "--number", "5", "--type", "issue", "--agent", "atomaton", "--run-url", "http://example.com/run/1",
          "--session", join(dir, "session.json"),
          "--output", join(dir, "atomaton_output.txt"),
          "--ending-comment", join(dir, "ending-comment.json"),
        ],
        {
          cwd: dir,
          env: { GITHUB_REPOSITORY: "owner/repo", GITHUB_OUTPUT: output },
          rules: [{ match: ["issues/comments/42"], stdout: "<!-- atomaton:ended=done answers=7 run=9 -->\nDone. Please close this issue." }],
        },
      );
      expect(r.status, r.stderr).toBe(0);
      // No second comment was posted beside the ending; the anchor is the ending.
      expect(r.ghCalls.some((c) => c.includes("PATCH"))).toBe(true);
      expect(r.ghCalls.some((c) => c.includes("POST"))).toBe(false);
      expect(parseGithubOutput(readFileSync(output, "utf8")).comment_id).toBe("42");
      // `notified` is deliberately absent here: the machinery adds no mention on
      // this path, and the limit notice's fallback reads its absence as such.
      expect(parseGithubOutput(readFileSync(output, "utf8")).notified).toBeUndefined();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  /**
   * An assistant turn whose `tool_calls` is an empty array proves nothing: a
   * call that is not a call is not a session-ending tool call, and the empty
   * output is then the run's own silence.
   */
  test("posts when the last turn's tool_calls is an empty array", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-post-result-"));
    writeFileSync(join(dir, "atomaton_output.txt"), "");
    writeFileSync(
      join(dir, "session.json"),
      JSON.stringify({
        messages: [
          { role: "assistant", content: "", tool_calls: [] },
        ],
      }),
    );
    try {
      const r = runWithFakeGh(
        scriptPath("post-result-comment.ts"),
        // prettier-ignore
        ["--number", "5", "--type", "issue", "--agent", "engineer", "--run-url", "http://example.com/run/1",
         "--session", join(dir, "session.json"), "--output", join(dir, "atomaton_output.txt")],
        { cwd: dir, env: { GITHUB_REPOSITORY: "owner/repo" }, rules: [{ match: ["comments", "POST"], stdout: "42" }] },
      );
      expect(r.status).toBe(0);
      const posted = r.ghCalls.find((c) => c.join(" ").includes("_run by"))?.join(" ") ?? "";
      expect(posted).toContain("This run ended without saying anything.");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  /**
   * A session whose messages hold no assistant message at all -- a run cut
   * before its first turn, or a session written by something else entirely --
   * cannot prove the skip either. The run's own notice is what posts.
   */
  test("posts when the session holds no assistant message", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-post-result-"));
    writeFileSync(join(dir, "atomaton_output.txt"), "");
    writeFileSync(
      join(dir, "session.json"),
      JSON.stringify({ messages: [{ role: "user", content: "begin" }] }),
    );
    try {
      const r = runWithFakeGh(
        scriptPath("post-result-comment.ts"),
        // prettier-ignore
        ["--number", "5", "--type", "issue", "--agent", "engineer", "--run-url", "http://example.com/run/1",
         "--session", join(dir, "session.json"), "--output", join(dir, "atomaton_output.txt")],
        { cwd: dir, env: { GITHUB_REPOSITORY: "owner/repo" }, rules: [{ match: ["comments", "POST"], stdout: "42" }] },
      );
      expect(r.status).toBe(0);
      const posted = r.ghCalls.find((c) => c.join(" ").includes("_run by"))?.join(" ") ?? "";
      expect(posted).toContain("This run ended without saying anything.");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("posts normally when atomaton_output.txt has real content", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-post-result-"));
    writeFileSync(join(dir, "atomaton_output.txt"), "All done.");
    try {
      const r = runWithFakeGh(
        scriptPath("post-result-comment.ts"),
        ["--number", "5", "--agent", "atomaton", "--run-url", "http://example.com/run/1", "--output", join(dir, "atomaton_output.txt")],
        { cwd: dir, env: { GITHUB_REPOSITORY: "owner/repo" }, rules: [{ match: ["comments", "POST"], stdout: "42" }] },
      );
      expect(r.status).toBe(0);
      expect(r.ghCalls.some((c) => c.join(" ").includes("comments"))).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  /**
   * The wiring, which is where this can fail invisibly: the session and the boundary
   * are already passed for the salvage, and a count taken without the boundary would
   * report the previous run's trouble under this run's comment and still look right.
   *
   * The report here says nothing about either, which is the measured normal case --
   * 30 runs carried a self-reported problem and 3 mentioned it (#940).
   */
  test("counts what the tools did to this run, out of the session it was handed", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-post-result-"));
    writeFileSync(join(dir, "atomaton_output.txt"), "Reviewed and merged PR #240.");
    writeFileSync(
      join(dir, "session.json"),
      JSON.stringify({
        messages: [
          // An earlier run's trouble, below the boundary.
          { role: "tool", tool_call_id: "old", content: "Error: ENOENT" },
          { role: "user", content: "/reviewer" },
          {
            role: "tool",
            tool_call_id: "c1",
            content: [
              "3 results",
              "--- 1 problem reported by the 'search' server, not part of the answer above ---",
              "warning: could not preload the reranker (EACCES)",
            ].join("\n"),
          },
          { role: "tool", tool_call_id: "c2", content: "Error: `curl` is blocked by denylist pattern" },
        ],
      }),
    );
    try {
      const r = runWithFakeGh(
        scriptPath("post-result-comment.ts"),
        // prettier-ignore
        ["--number", "240", "--agent", "reviewer", "--run-url", "http://example.com/run/1",
         "--session", join(dir, "session.json"), "--messages-before", "1",
         "--output", join(dir, "atomaton_output.txt")],
        { cwd: dir, env: { GITHUB_REPOSITORY: "owner/repo" }, rules: [{ match: ["comments", "POST"], stdout: "42" }] },
      );
      expect(r.status).toBe(0);
      // The POST, marked by the footer line the test looks for.
      const posted = r.ghCalls.find((c) => c.join(" ").includes("_run by"))?.join(" ") ?? "";
      expect(posted).toContain("1 problem a server reported about itself (`search`)");
      expect(posted).toContain("1 refused or errored tool call");
      // Not 2: the `ENOENT` belongs to the run before this one.
      expect(posted).not.toContain("2 refused or errored tool calls");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("reads the issue's own state to decide the mention, and only for an issue run", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-post-result-"));
    writeFileSync(join(dir, "atomaton_output.txt"), "Merged and closed.");
    try {
      const r = runWithFakeGh(
        scriptPath("post-result-comment.ts"),
        // prettier-ignore
        ["--number", "5", "--type", "issue", "--agent", "engineer", "--notify", "octocat", "--reported", "true", "--run-url", "http://example.com/run/1", "--output", join(dir, "atomaton_output.txt")],
        {
          cwd: dir,
          env: { GITHUB_REPOSITORY: "owner/repo" },
          rules: [
            // The POST first: its body is prose, and a shorter pattern would match it
            // too -- this assertion is about what the script decided, so it has to be
            // the POST that is captured, not whichever call happened to include the
            // word.
            { match: ["comments", "POST"], stdout: "42" },
            { match: ["api", "repos/owner/repo/issues/5"], stdout: JSON.stringify({ state: "closed" }) },
            // Whether it is a sub-issue comes from GitHub's own link now, not from a
            // marker in the body. See `adapters/github/parent-issue.ts`.
            {
              match: ["graphql", "parent{number}"],
              stdout: JSON.stringify({ data: { repository: { issue: { parent: { number: 4 } } } } }),
            },
          ],
        },
      );
      expect(r.status).toBe(0);
      const posted = r.ghCalls.find((c) => c.join(" ").includes("POST"))?.join(" ") ?? "";
      expect(posted).not.toContain("@octocat");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  /**
   * The parent context is read where the parent is known: an issue's native parent,
   * and only when this comment is one that says the run stopped.
   */
  test("a failed run on a parked parent's child names the parent", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-post-result-"));
    writeFileSync(join(dir, "atomaton_output.txt"), "Work in progress.");
    try {
      const r = runWithFakeGh(
        scriptPath("post-result-comment.ts"),
        // prettier-ignore
        ["--number", "5", "--type", "issue", "--agent", "engineer", "--notify", "octocat", "--ended-because", "failed", "--run-url", "http://example.com/run/1", "--output", join(dir, "atomaton_output.txt")],
        {
          cwd: dir,
          env: { GITHUB_REPOSITORY: "owner/repo" },
          rules: [
            { match: ["comments", "POST"], stdout: "42" },
            // The parent's own thread first: its path contains the state read's path.
            {
              match: ["api", "repos/owner/repo/issues/4/comments"],
              stdout: JSON.stringify([
                { id: 900, body: "<!-- atomaton:ended=waiting answers=55 run=99 -->", user: { type: "Bot" } },
              ]),
            },
            { match: ["api", "repos/owner/repo/issues/4"], stdout: JSON.stringify({ state: "open", labels: [] }) },
            { match: ["api", "repos/owner/repo/issues/5"], stdout: JSON.stringify({ state: "open", labels: [] }) },
            {
              match: ["graphql", "parent{number}"],
              stdout: JSON.stringify({ data: { repository: { issue: { parent: { number: 4 } } } } }),
            },
          ],
        },
      );
      expect(r.status).toBe(0);
      const posted = r.ghCalls.find((c) => c.join(" ").includes("POST"))?.join(" ") ?? "";
      expect(posted).toContain("Parent #4");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  // A pull request run's `--number` is a PR number, and `gh issue view` on one
  // is an error rather than an answer.
  test("does not look the number up as an issue on a pull request run", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-post-result-"));
    writeFileSync(join(dir, "atomaton_output.txt"), "Reviewed.");
    try {
      const r = runWithFakeGh(
        scriptPath("post-result-comment.ts"),
        ["--number", "7", "--type", "pr", "--agent", "reviewer", "--run-url", "http://example.com/run/1", "--output", join(dir, "atomaton_output.txt")],
        { cwd: dir, env: { GITHUB_REPOSITORY: "owner/repo" }, rules: [{ match: ["comments", "POST"], stdout: "42" }] },
      );
      expect(r.status).toBe(0);
      expect(r.ghCalls.some((c) => c.includes("view"))).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

/**
 * What a run that ran out of iterations leaves behind.
 *
 * Measured: 17 minutes, 154k tokens, 352 tool calls, and the thread received
 * a one-line notice saying the limit was reached. Everything the run had worked out
 * was in the session, where nobody looks.
 */
describe("salvaging a run that ended before it reported", () => {
  const write = (session: unknown): string => {
    const dir = mkdtempSync(join(tmpdir(), "salvage-"));
    const path = join(dir, "session.json");
    writeFileSync(path, JSON.stringify(session));
    return path;
  };

  test("the last thing the agent said, not the last message", () => {
    const path = write({
      messages: [
        { role: "assistant", content: "I checked config.json and found 13 keys." },
        { role: "assistant", content: "", tool_calls: [{ id: "c1" }] },
        { role: "tool", tool_call_id: "c1", content: "grep output" },
      ],
    });
    expect(lastAgentText(path, 0)).toBe("I checked config.json and found 13 keys.");
  });

  /**
   * The defect this boundary exists for, measured in production.
   *
   * A session accumulates across runs, and these models write prose exactly once, in
   * their final turn. So a run that is stopped has no assistant text of its own at
   * all, and the newest one in the session belongs to whichever earlier run finished
   * -- which the salvage then published under "this run ended before it wrote a
   * report, below is the last thing it said, from the middle of the work". Every
   * clause of that was false about the text it showed.
   */
  test("an earlier run's conclusion is not this run's fragment", () => {
    const path = write({
      messages: [
        { role: "user", content: "read src/domain" },
        { role: "assistant", content: "Done. Here is the full report on all 32 modules." },
        // This run starts here, and never says anything in words.
        { role: "user", content: "now read src/scripts" },
        { role: "assistant", content: "", tool_calls: [{ id: "c1" }] },
        { role: "tool", tool_call_id: "c1", content: "file contents" },
      ],
    });
    expect(lastAgentText(path, 2), "the previous report is out of reach").toBeUndefined();
    expect(lastAgentText(path, 0), "and reachable only by looking below the boundary").toBe(
      "Done. Here is the full report on all 32 modules.",
    );
  });

  /**
   * A boundary nobody supplied means nothing is salvaged. Showing a person less than
   * they could have had is a smaller failure than showing them an old conclusion
   * labelled as a new fragment.
   */
  test("no boundary salvages nothing", () => {
    const path = write({
      messages: [{ role: "assistant", content: "something" }],
    });
    expect(lastAgentText(path)).toBeUndefined();
    expect(lastAgentText(path, Number.NaN)).toBeUndefined();
  });

  /**
   * The common shape: the last turns of a run that ran out are tool calls with no
   * words, which is exactly why the output file was empty.
   */
  test("nothing to salvage is a real answer", () => {
    const path = write({
      messages: [
        { role: "user", content: "do the thing" },
        { role: "assistant", content: "", tool_calls: [{ id: "c1" }] },
      ],
    });
    expect(lastAgentText(path, 0)).toBeUndefined();
  });

  test("a missing or unreadable session salvages nothing rather than failing", () => {
    expect(lastAgentText(undefined, 0)).toBeUndefined();
    expect(lastAgentText("/definitely/not/here.json", 0)).toBeUndefined();
    const path = write("not a session at all");
    expect(lastAgentText(path, 0)).toBeUndefined();
  });

  /**
   * Presenting a sentence from the middle of the work as a conclusion is worse than
   * posting nothing, because a reader would act on it.
   */
  test("the comment says it is not a report", () => {
    const body = buildCommentBody({
      agent: "engineer",
      runUrl: "http://example.com/run/1",
      output: "Now checking whether auto_triggers is read anywhere.",
      salvaged: true,
    });
    expect(body).toContain("ended before it wrote a report");
    expect(body).toContain("not a conclusion");
    expect(body.indexOf("ended before it wrote a report")).toBeLessThan(body.indexOf("Now checking"));
  });

  test("an ordinary report carries no such warning", () => {
    const body = buildCommentBody({
      agent: "engineer",
      runUrl: "http://example.com/run/1",
      output: "Done.",
    });
    expect(body).not.toContain("ended before it wrote a report");
  });
});

/**
 * The no-report notice, for the silence the run itself owns: a `completed` run
 * whose last assistant message was an empty string with no tool calls (#194),
 * or whose session is missing or unreadable (#186). The old skip deleted these
 * runs' comments entirely, and with them the `atomaton:ended` tag that lets a
 * thread's guard release.
 */
describe("the no-report notice for a run whose silence is its own", () => {
  test("says the run said nothing, without the cut-short machinery around it", () => {
    const body = buildCommentBody({
      agent: "engineer",
      notify: "octocat",
      wroteNothing: true,
      runUrl: "http://example.com/run/1",
      output: "_This run ended without saying anything._",
    });
    expect(body).toContain("ended before it said anything at all");
    expect(body).toContain("saved session");
    expect(body).toContain("@octocat");
    // Not tagged as one to resume: the run was not interrupted, it ended
    // believing itself done. Resuming it would restart an agent with nothing
    // left to do; what it needs is the person the mention fetches.
    expect(body).toContain("<!-- atomaton:ended=done answers=0 run=0 -->");
    expect(body).not.toContain("!resume");
    // No cut-short warning either: nothing ran out and nothing was stopped.
    expect(body).not.toContain("⚠️");
  });
});

/**
 * #441: the run that ended with nothing on its thread at all.
 *
 * A session died on its context budget, the core filed `failed`, the run's last
 * assistant turn was a tool call, and no tool had recorded an ending — so the step
 * that used to decide "a tool spoke for this run" skipped, the step succeeded (so
 * "Report failure" never ran), and the thread kept the `asked` that started the run.
 * Person-visible result: nothing.
 *
 * The comment is the failure notice's own words, on the comment that ends this run's
 * turn, under the `atomaton:ended` tag the watch and the guard read.
 */
describe("a failed run that said nothing", () => {
  const base = {
    agent: "atomaton",
    notify: "octocat",
    runUrl: "http://example.com/run/1",
    endedBecause: "failed",
    reported: false,
    output: "",
    ask: 11,
    "run-id": 22,
  };

  test("posts the failure notice, tagged as the ending the watch looks for", () => {
    const body = buildCommentBody(base);
    expect(body).toContain("did not finish");
    expect(body).toContain("The session was saved");
    expect(body).toContain("`/atomaton`");
    expect(body).toContain("`/atomaton recover`");
    expect(body).toContain("@octocat");
    // The tag the run watch and the thread guard read: a comment without it is not
    // an ending, which is what left this run's node locked.
    expect(body).toContain("<!-- atomaton:ended=done answers=11 run=22 -->");
  });

  /**
   * The excerpt is where the reason lands: the observed run's only explanation was two
   * WARN lines about its context budget, and a notice without them says "it stopped"
   * and nothing about why.
   */
  test("carries the log's own line saying why, below what to do about it", () => {
    const body = buildCommentBody({ ...base, excerpt: "WARN: Session exceeded its context limit (200430 of 200000 tokens)" });
    expect(body).toContain("Session exceeded its context limit");
    expect(body.indexOf("Session exceeded its context limit")).toBeGreaterThan(body.indexOf("Start clean"));
  });

  /** No log, no excerpt: the notice is what has to go out. */
  test("posts without an excerpt when the log gave up nothing", () => {
    expect(buildCommentBody(base)).not.toContain("```");
  });

  /**
   * One spelling of the failure notice, shared with `report_run_failure.ts` — that is
   * the point of `lib/failure-notice.ts`, and the two drifting apart is exactly the
   * kind of second copy this repository keeps removing. Every line the other caller's
   * notice carries is here too.
   */
  /**
   * The three things a person needs, written out by hand rather than compared against
   * `failureLines`' own return value.
   *
   * The old version of this test asked `failureLines` what it says and then looked for
   * that in the body — which passes for as long as both sides move together, and cannot
   * notice the sentences themselves going wrong. These are the sentences, and the reason
   * each is here:
   *
   *   - what became of the run, because "nothing happened" is the one reading a silent
   *     crash invites;
   *   - that the session survived, because it decides whether continuing is possible;
   *   - both ways forward, spelled as commands a person can copy. `/agent` alone would
   *     leave a run that is not worth resuming with no way to say so.
   */
  test("says what became of the run, that its session survived, and both ways forward", () => {
    const body = buildCommentBody({ ...base, excerpt: "boom" });
    expect(body).toContain("did not finish");
    expect(body).toContain("The session was saved.");
    expect(body).toContain("`/atomaton`");
    expect(body).toContain("`/atomaton recover`");
    expect(body).toContain("boom");
  });

  /**
   * Not the no-report wording. "It ended without saying anything" is true of a run that
   * finished; a failed run was interrupted, and the sentence a person needs is what
   * happened to their work rather than that the agent was quiet.
   */
  test("says it did not finish rather than that it ended quietly", () => {
    const body = buildCommentBody(base);
    expect(body).not.toContain("ended before it said anything at all");
    expect(body).not.toContain("This run ended without saying anything.");
  });
});

describe("post-result-comment.ts for a failed run with nothing to show", () => {
  /**
   * The run as the core saves it when a budget check kills it mid-work: `fetch`,
   * `fetch`, then the loop stops. The session's shape proves nothing — a session-ending
   * tool turns it into exactly this — so only the absence of an ending-comment record
   * decides, and this is the wiring half of the test above.
   */
  test("posts, rather than skipping on a session that happens to end in tool calls", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-post-result-"));
    try {
      writeFileSync(join(dir, "atomaton_output.txt"), "");
      writeFileSync(join(dir, "session.json"), JSON.stringify({
        messages: [
          { role: "user", content: "aggregate the children" },
          { role: "assistant", content: "", tool_calls: [{ id: "c1", type: "function", function: { name: "fetch", arguments: "{}" } }] },
          { role: "tool", tool_call_id: "c1", content: "ok" },
          { role: "assistant", content: "", tool_calls: [{ id: "c2", type: "function", function: { name: "fetch", arguments: "{}" } }] },
          { role: "tool", tool_call_id: "c2", content: "ok" },
        ],
      }));
      writeFileSync(join(dir, "atomaton_logs.txt"), "starting up\nWARN: Session exceeded its context limit (200430 of 200000 tokens)\n");
      const r = runWithFakeGh(
        scriptPath("post-result-comment.ts"),
        [
          "--number", "12", "--type", "issue", "--agent", "atomaton", "--notify", "octocat",
          "--ended-because", "failed", "--reported", "false",
          "--run-url", "http://example.com/run/1",
          "--session", join(dir, "session.json"),
          "--output", join(dir, "atomaton_output.txt"),
          "--logs-file", join(dir, "atomaton_logs.txt"),
        ],
        { cwd: dir, env: { GITHUB_REPOSITORY: "owner/repo" }, rules: [{ match: ["comments", "POST"], stdout: "42" }] },
      );
      expect(r.status, r.stderr).toBe(0);
      const posted = r.ghCalls.find((c) => c.join(" ").includes("_run by"))?.join(" ") ?? "";
      expect(posted, "a failed run owes the thread a comment whatever its session looks like").toContain("did not finish");
      expect(posted).toContain("The session was saved");
      expect(posted).toContain("Session exceeded its context limit");
      expect(posted).toContain("<!-- atomaton:ended=done");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  /**
   * A failed run that did leave text: the notice says what happened, and the text is
   * labelled a fragment. Presenting the last sentence before a failure as the run's
   * result is the false claim the `salvaged` warning exists to prevent.
   */
  test("labels whatever text it left as a fragment rather than a report", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-post-result-"));
    try {
      writeFileSync(join(dir, "atomaton_output.txt"), "I checked the config and found 13 keys.");
      const r = runWithFakeGh(
        scriptPath("post-result-comment.ts"),
        [
          "--number", "12", "--type", "issue", "--agent", "engineer", "--notify", "octocat",
          "--ended-because", "failed", "--reported", "true",
          "--run-url", "http://example.com/run/1",
          "--output", join(dir, "atomaton_output.txt"),
        ],
        { cwd: dir, env: { GITHUB_REPOSITORY: "owner/repo" }, rules: [{ match: ["comments", "POST"], stdout: "42" }] },
      );
      expect(r.status, r.stderr).toBe(0);
      const posted = r.ghCalls.find((c) => c.join(" ").includes("_run by"))?.join(" ") ?? "";
      expect(posted).toContain("did not finish");
      expect(posted).toContain("13 keys");
      expect(posted).toContain("ended before it wrote a report");
      expect(posted.indexOf("ended before it wrote a report")).toBeLessThan(posted.indexOf("13 keys"));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  /**
   * And the record still wins: a tool that recorded its own ending posted the comment
   * that IS this run's ending, so the footer goes onto it and nothing else is posted.
   * The old skip and the new one reach the same place from different evidence.
   */
  test("appends onto the tool's ending comment when one was recorded, even for a failed run", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-post-result-"));
    try {
      writeFileSync(join(dir, "atomaton_output.txt"), "");
      writeFileSync(join(dir, "ending-comment.json"), JSON.stringify({ commentId: "42", node: "12" }));
      const r = runWithFakeGh(
        scriptPath("post-result-comment.ts"),
        [
          "--number", "12", "--type", "issue", "--agent", "atomaton", "--ended-because", "failed",
          "--run-url", "http://example.com/run/1",
          "--output", join(dir, "atomaton_output.txt"),
          "--ending-comment", join(dir, "ending-comment.json"),
        ],
        {
          cwd: dir,
          env: { GITHUB_REPOSITORY: "owner/repo" },
          rules: [{ match: ["issues/comments/42"], stdout: "<!-- atomaton:ended=done -->\nAtomaton: closed." }],
        },
      );
      expect(r.status, r.stderr).toBe(0);
      expect(r.ghCalls.some((c) => c.includes("PATCH"))).toBe(true);
      expect(r.ghCalls.some((c) => c.includes("POST"))).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

/**
 * The footer is the one line of every comment somebody actually reads twice, and the
 * report it links to is written on a branch nobody browses by accident.
 */
describe("the metrics link in the footer", () => {
  const base = {
    agent: "engineer",
    runUrl: "https://example.com/run",
    output: "done",
  };

  test("it points at the report on atomaton-data", () => {
    expect(buildCommentBody({ ...base, repo: "acme/widgets" })).toContain(
      "[metrics](https://github.com/acme/widgets/blob/atomaton-data/metrics/report.md)",
    );
  });

  /** A broken link in every comment is worse than no link in any of them. */
  test("an unknown repository means no link rather than a guessed one", () => {
    const body = buildCommentBody(base);
    expect(body).toContain("_run by [engineer](https://example.com/run)_");
    expect(body).not.toContain("metrics");
  });

  /**
   * The footer is one block below the mention, not two blocks with it between
   * them. It used to sit with the run link only, with the token line above the
   * mention — which made the footer two pieces to assemble and left the comment a
   * session-ending tool posted nothing to copy. One block is what the appended
   * footer (`appendFooter`) and this one are made of, from one function.
   */
  test("one block, below the mention, carrying the token line with it", () => {
    const body = buildCommentBody({
      ...base,
      tokenLine: "_Tokens: 100 total (90 prompt + 10 completion)_",
    });
    expect(body.indexOf("@octocat")).toBeLessThan(body.indexOf("---"));
    expect(body.indexOf("_Tokens:")).toBeGreaterThan(body.indexOf("---"));
    expect(body.indexOf("_Tokens:")).toBeLessThan(body.indexOf("_run by"));
  });
});

describe("the run that reached a limit", () => {
  /**
   * One comment, one notification. The result comment already tells the person the
   * run stopped and how to continue; the tally that decides whether retrying is
   * worth it used to arrive in a second comment that mentioned the same login again.
   */
  test("the tool tally is in the footer, under the line saying what to do", () => {
    const body = buildCommentBody({
      agent: "engineer",
      notify: "octocat",
      endedBecause: "runtime",
      runUrl: "https://example.com/run",
      output: "I was reading the callers.",
      spentOn: "Spent on: 3 tool calls — `bash` 3.",
    });
    expect(body).toContain("_The run ran out of time. Comment `/engineer` to continue._");
    expect(body).toContain("_Spent on: 3 tool calls — `bash` 3._");
    expect(body.indexOf("Spent on:")).toBeGreaterThan(body.indexOf("ran out of time. Comment"));
  });

  test("the tally is absent on a run that did not reach a limit", () => {
    const body = buildCommentBody({ agent: "engineer", runUrl: "https://example.com/run", output: "All done." });
    expect(body).not.toContain("Spent on:");
  });

  /**
   * The output the runner gates the separate limit notice on. `true` means this
   * comment already named the person, and the notice would be a second notification
   * for one event; `false` is the cases where the notice still has to speak.
   */
  test("says which runs named the person", () => {
    expect(makesCompletionMention({ notify: "octocat", endedBecause: "runtime" })).toBe(true);
    expect(makesCompletionMention({ notify: "octocat", endedBecause: "iterations" })).toBe(true);
    // Nobody configured to mention: neither this comment nor the notice names anyone.
    expect(makesCompletionMention({ endedBecause: "runtime" })).toBe(false);
    // A closed sub-issue is silent by design here, so the notice still speaks.
    expect(makesCompletionMention({ notify: "octocat", endedBecause: "runtime", isSubIssue: true, issueClosed: true })).toBe(false);
    // A tool call already started the next run.
    expect(makesCompletionMention({ notify: "octocat", endedBecause: "runtime", chainContinues: "true" })).toBe(false);
  });
});

describe("buildFooter", () => {
  test("assembles every piece the run knows, in one block", () => {
    const footer = buildFooter({
      agent: "engineer",
      runUrl: "https://example.com/run",
      repo: "acme/widgets",
      tokenLine: "_Tokens: 100 total (90 prompt + 10 completion)_",
      toolTrouble: "Counted from the session: 1 refused or errored tool call.",
    });
    expect(footer).toContain("_Tokens: 100 total (90 prompt + 10 completion)_");
    expect(footer).toContain(
      "_run by [engineer](https://example.com/run) · [metrics](https://github.com/acme/widgets/blob/atomaton-data/metrics/report.md)_",
    );
    expect(footer).toContain("_Counted from the session: 1 refused or errored tool call._");
  });

  test("an absent piece is an absent line, not a guess at it", () => {
    const footer = buildFooter({ agent: "engineer", runUrl: "https://example.com/run" });
    expect(footer).toContain("---");
    expect(footer).toContain("_run by [engineer](https://example.com/run)_");
    expect(footer).not.toContain("metrics");
    expect(footer).not.toContain("Tokens");
    expect(footer).not.toContain("Counted from the session");
  });
});

describe("a closing message that was not a call", () => {
  /**
   * The ending the runner refuses. It is posted so that the work in it is not lost,
   * and it says why nothing in it was made -- without that sentence a reader would
   * take the text for a hand-off that happened.
   */
  test("says the message called more than one thing, and makes the machinery's own call", () => {
    const body = buildCommentBody({
      agent: "engineer",
      notify: "octocat",
      runUrl: "http://example.com/run/1",
      output: "Done.\n\n/engineer",
      endingInvalid: true,
      // Escaped by the caller, which is what the flag means.
      escapedMentions: ["alice"],
      escapedMentionsReason: "not-a-call",
    });
    expect(body).toContain("called more than one thing");
    expect(body).toContain("none of its calls");
    // The mention is the machinery's, because the agent's calls were refused.
    expect(body).toContain("@octocat");
    // And the notice says the notification was refused rather than unknown.
    expect(body).toContain("this run's text was not a call");
    expect(body).not.toContain("could not confirm");
  });

  /**
   * The valid case that must stay quiet: the agent handed the work to a person, so
   * the machinery's "no agent will run next" would ask a second person for a turn
   * that is not theirs.
   */
  test("stays quiet when the agent called the person itself", () => {
    const body = buildCommentBody({
      agent: "engineer",
      notify: "octocat",
      runUrl: "http://example.com/run/1",
      output: "Over to you, @alice.",
      reported: true,
      agentCalledHuman: true,
    });
    expect(body).toContain("@alice");
    expect(body).not.toContain("@octocat");
    expect(body).not.toContain("No agent runs next");
  });

  /** Nobody called and nothing following: the machinery speaks, as it always has. */
  test("speaks when the agent called nobody", () => {
    const body = buildCommentBody({
      agent: "engineer",
      notify: "octocat",
      runUrl: "http://example.com/run/1",
      output: "Done.",
      agentCalledHuman: false,
    });
    expect(body).toContain("@octocat");
  });
});

/**
 * What the comment does with the list the run was given: who a mention may notify,
 * and who a mention counts as calling.
 *
 * They were two reads of GitHub once — the escape set was the participants, the call
 * set was the participants plus `--notify` — and the gap was the worst shape this
 * machinery has: the owner's mention escaped, the machinery's own sentence suppressed
 * because the run had "called somebody", and nothing left that notified anyone. Now
 * both come out of one file, so the first time they can disagree is never.
 */
describe("post-result-comment.ts on a closing message", () => {
  const rules = [{ match: ["comments", "POST"], stdout: "42" }];

  const PEOPLE = JSON.stringify({
    humans: ["owner", "octocat"],
    participants: ["owner", "octocat", "stranger"],
    notify: "owner",
  });

  function post(dir: string, args: string[]) {
    writeFileSync(join(dir, "callees.json"), PEOPLE);
    const r = runWithFakeGh(
      scriptPath("post-result-comment.ts"),
      [
        "--number", "9", "--type", "issue", "--agent", "engineer",
        "--run-url", "http://example.com/run/1",
        "--output", join(dir, "atomaton_output.txt"),
        "--people-file", join(dir, "callees.json"),
        ...args,
      ],
      { cwd: dir, env: { GITHUB_REPOSITORY: "owner/repo" }, rules },
    );
    expect(r.status, r.stderr).toBe(0);
    return r.ghCalls.find((c) => c.join(" ").includes("_run by"))?.join(" ") ?? "";
  }

  /**
   * `resolveNotify` can name the parent issue's requester or the repository owner, and
   * neither has to appear on the thread. The run was told it may call that login, so
   * calling it has to reach them — and then the machinery must not ask a second time.
   */
  test("the owner it was told to call is neither escaped nor asked again", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-post-result-"));
    try {
      writeFileSync(join(dir, "atomaton_output.txt"), "Over to you, @owner.\n");
      const body = post(dir, ["--notify", "owner"]);
      expect(body, "the owner is callable even when the thread never saw them").toContain("@owner");
      expect(body).not.toContain("`@owner`");
      expect(body).not.toContain("No agent runs next");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  /**
   * Refused calls: the text is kept, every mention in it is left as text, and the
   * machinery makes the one call it still can. Without the warning a reader would take
   * the `/engineer` line for a hand-off that happened.
   */
  test("a refused message keeps its text, makes no calls, and says so", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-post-result-"));
    try {
      writeFileSync(join(dir, "atomaton_output.txt"), "Done.\n\n/engineer\n\n@stranger, your call.\n");
      const body = post(dir, ["--notify", "owner", "--ending-invalid", "true"]);
      expect(body).toContain("`@stranger`");
      expect(body).toContain("called more than one thing");
      expect(body).toContain("@owner");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  /**
   * The owner is in the call list, so a refused message that ends `@owner` was the one
   * case where the escape list and the call list could disagree and let a live mention
   * through: "none of its calls was made" would be false, and the owner would be told
   * "your turn" by the text while the sentence under it says nothing is running.
   */
  test("a refused message escapes even the owner it would have been allowed to call", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-post-result-"));
    try {
      writeFileSync(join(dir, "atomaton_output.txt"), "Done.\n\n/engineer\n\n@owner, your call.\n");
      const body = post(dir, ["--notify", "owner", "--reported", "true", "--ending-invalid", "true"]);
      expect(body).toContain("`@owner`");
      expect(body).toContain("called more than one thing");
      // The machinery's own sentence still reaches them: the turn comes back to a
      // person, it is only the refused text's own call that is not made.
      expect(body).toContain("No agent runs next");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

/**
 * The wiring the runner reads: `notified` is what keeps the separate limit notice
 * from repeating this comment's mention, and the tally has to reach this comment
 * because that notice no longer carries it.
 */
describe("post-result-comment.ts on a run that reached its limit", () => {
  function run(extra: string[] = [], session?: string) {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-post-result-"));
    try {
      const output = join(dir, "atomaton_output.txt");
      const githubOutput = join(dir, "github_output");
      writeFileSync(output, "I was part-way through the callers.");
      if (session !== undefined) writeFileSync(join(dir, "session.json"), session);
      const r = runWithFakeGh(
        scriptPath("post-result-comment.ts"),
        [
          "--number", "5", "--agent", "engineer", "--ended-because", "runtime",
          "--run-url", "http://example.com/run/1", "--output", output,
          ...(session === undefined ? [] : ["--session", join(dir, "session.json")]),
          ...extra,
        ],
        {
          cwd: dir,
          env: { GITHUB_REPOSITORY: "owner/repo", GITHUB_OUTPUT: githubOutput },
          rules: [{ match: ["comments", "POST"], stdout: "42" }],
        },
      );
      return { ...r, output: readFileSync(githubOutput, "utf8"), body: r.ghCalls.find((c) => c.includes("-f"))?.join(" ") ?? "" };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  const session = JSON.stringify({
    messages: [{ tool_calls: [{ function: { name: "bash" } }, { function: { name: "bash" } }] }],
  });

  test("writes notified=true and carries the tally when the comment mentioned the person", () => {
    const r = run(["--notify", "octocat"], session);
    expect(r.status).toBe(0);
    expect(r.output).toContain("notified=true");
    expect(r.body).toContain("@octocat");
    expect(r.body).toContain("Spent on: 2 tool calls");
  });

  test("writes notified=false when nobody was configured to mention", () => {
    const r = run([], session);
    expect(r.status).toBe(0);
    expect(r.output).toContain("notified=false");
    expect(r.body).not.toContain("@");
    // The tally is still there: it is this comment's now, not the notice's.
    expect(r.body).toContain("Spent on: 2 tool calls");
  });
});

/**
 * The excerpt a failure notice may carry, from the run's own log.
 *
 * It moved here with the notice: `report_run_failure.ts` was the file that had these
 * tests and the step that ran it, and both are gone now that one writer posts a run's
 * ending. The function lives in `lib/failure-notice.ts` and this file is where its
 * output reaches a person, so the tests belong on this side of the move.
 */
describe("the log excerpt a failure notice carries", () => {
  test("keeps only the lines that might say what went wrong", () => {
    const log = ["starting up", "ERROR: could not connect", "reading file", "panic: nope"].join("\n");
    const excerpt = logExcerpt(log);
    expect(excerpt).toContain("ERROR: could not connect");
    expect(excerpt).toContain("panic: nope");
    expect(excerpt).not.toContain("reading file");
  });

  test("stops at five, because a comment is not a log viewer", () => {
    const log = Array.from({ length: 20 }, (_, i) => `error ${i}`).join("\n");
    expect(logExcerpt(log).split("\n")).toHaveLength(5);
  });

  /**
   * The LAST five, not the first. A log opens with start-up chatter and ends with why it
   * stopped, so the head of the matching set is the least likely part to answer.
   */
  test("keeps the end of the matching set, where the reason is", () => {
    const log = ["error: connecting", "reading files", "error: still reading", "WARN: gave up"].join("\n");
    expect(logExcerpt(log)).toBe("error: connecting\nerror: still reading\nWARN: gave up");
  });

  /**
   * #441's only explanation was two WARN lines about a context budget, and an excerpt
   * keyed to errors alone was empty in exactly the case it was needed.
   */
  test("a warning counts as something that might say what went wrong", () => {
    expect(logExcerpt("starting\nWARN: Session exceeded its context limit (200430 of 200000 tokens)")).toContain(
      "Session exceeded its context limit",
    );
  });

  /**
   * `unauthorized` is one of the words this greps for, and is exactly the line a
   * provider emits with the credential in it. Actions masks secrets in the workflow log
   * and does nothing for an issue comment.
   */
  test("credential-shaped text does not survive into the comment", () => {
    // Built rather than written out, so this file never holds a credential-shaped
    // literal: the pattern is what is under test, and an assembled one exercises it
    // without teaching a scanner to flag the test.
    const key = `sk-ant-api03-${"A".repeat(24)}`;
    const excerpt = logExcerpt(`unauthorized: Bearer ${key}`);
    expect(excerpt).not.toContain(key);
    expect(excerpt).toContain("unauthorized");
  });

  test("a log with nothing interesting yields nothing", () => {
    expect(logExcerpt("all fine\nstill fine")).toBe("");
  });

  /**
   * #1179: a coloured log line is plain text once it is quoted into a comment.
   *
   * A fence does not render a colour. The comment the run posted showed the parameter
   * bytes in front of every word, and the result comment is also read back and compared
   * with what was written — a body holding ESC is one a read path can hand back spelled
   * `^[`, which is how that post was reported as a write that did not land on a comment
   * that was already on the thread.
   */
  test("a coloured log line loses its terminal formatting", () => {
    const log =
      "\u001b[2m2026-12-10T10:53:57Z\u001b[0m \u001b[31mERROR\u001b[0m " +
      "\u001b[2matoma::runner\u001b[0m\u001b[2m:\u001b[0m Run failed: timed out";
    const excerpt = logExcerpt(log);
    expect(excerpt).toBe("2026-12-10T10:53:57Z ERROR atoma::runner: Run failed: timed out");
    expect(excerpt).not.toContain("\u001b");
  });

  /**
   * The forms a terminal writes that are not a colour: an OSC hyperlink, a bare ESC, and
   * the carriage return a progress bar leaves. None of them is text, and any of them in
   * the body is a byte a read path may spell differently.
   */
  test("other terminal controls do not survive either", () => {
    const excerpt = logExcerpt("WARN \u001b]8;;https://example.com\u0007link\u001b]8;;\u0007 and\rERROR: failed");
    expect(excerpt).toContain("WARN link and");
    expect(excerpt).not.toContain("\u001b");
    expect(excerpt).not.toContain("\u0007");
    expect(excerpt).not.toContain("\r");
  });
});

/**
 * The hard crash: "Run agent" exited non-zero, and nothing else in the run writes.
 *
 * This is the shape the second writer existed for. atoma dies (or the machinery inside
 * the step does), the reads that turn atoma's exit into an ending never run — they
 * handle 0 and 2 — so `--ended-because` arrives empty, `--reported` arrives empty,
 * `--changed` arrives empty, and the session may not even have been written. What does
 * arrive is `--outcome failure`, and on its own that is the whole of what the script
 * needs: a step that failed with no ending recorded IS a failed run.
 *
 * Everything below runs the script the way the workflow runs it, through the fake `gh`,
 * so the comment and the colour are both measured rather than read off the source.
 */
describe("post-result-comment.ts on a hard crash", () => {
  /**
   * The judgment's reads, then the notice's POST.
   *
   * These fixtures used one catch-all rule (`api` + `comments`), which answered the
   * judgment's thread read as well as the post. That was enough while the script only
   * wrote: the thread read got the post's answer, parsed it as nothing, and the anchor
   * stood. It is not enough now that the write is READ BACK
   * (`lib/posted-comment.ts`) — the read-back has to reach a rule that can answer it,
   * and the thread read needs one of its own or the judgment sees an unreadable thread
   * and stands the handover down, which posts nothing at all. Each reader named for
   * itself is also the fixture describing the GitHub it means.
   */
  function crashRules(postStdout = "42"): FakeGhRule[] {
    return [
      // An empty page: the anchor reads it as a read that has not caught up with the
      // claim, and the handover stands — which is what a crash's thread looks like.
      { match: ["repos/owner/repo/issues/461/comments", "--paginate"], stdout: "[]" },
      { match: ["comments", "POST"], stdout: postStdout },
      { match: ["api", "repos/owner/repo/issues/461"], stdout: JSON.stringify({ state: "open" }) },
    ];
  }

  /** The run directory as a crashed step leaves it: a log, and nothing else. */
  function crashDir(log = "starting up\nERROR: provider returned 529 overloaded\n"): string {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-crash-"));
    writeFileSync(join(dir, "atomaton_output.txt"), "");
    writeFileSync(join(dir, "atomaton_logs.txt"), log);
    return dir;
  }

  /**
   * Exactly what the runner passes a crashed "Run agent" step.
   *
   * `--atoma-failed true` is the usual case — atoma itself exits non-zero — and a test
   * can drop it to say the machinery failed instead. The absent flag is not a second
   * mode the workflow has: it is what a failure BEFORE atoma (the tools file, the sudo
   * preflight) leaves, which is exactly what has to read as the machinery's.
   */
  function crashArgs(dir: string, extra: string[] = []): string[] {
    return [
      "--number", "461", "--type", "issue", "--agent", "atomaton", "--notify", "octocat",
      "--run-url", "http://example.com/run/1",
      "--outcome", "failure",
      "--output", join(dir, "atomaton_output.txt"),
      "--logs-file", join(dir, "atomaton_logs.txt"),
      "--ending-comment", join(dir, "ending-comment.json"),
      "--session", join(dir, "session.json"),
      "--people-file", join(dir, "callees.json"),
      "--ask", "11", "--run-id", "22",
      "--atoma-failed", "true",
      ...extra,
    ];
  }

  /** The same crash, told as the machinery's: the flag "Run agent" writes for atoma's own exit is simply not there. */
  function machineryFailureArgs(dir: string): string[] {
    return crashArgs(dir).filter((arg, index, all) => arg !== "--atoma-failed" && all[index - 1] !== "--atoma-failed");
  }

  /**
   * One comment, and it is the notice. Exactly one, because a crash that posted twice
   * would be the two-writers problem back in a different shape.
   */
  test("posts exactly one comment, and it is the did-not-finish notice", () => {
    const dir = crashDir();
    try {
      const r = runWithFakeGh(scriptPath("post-result-comment.ts"), crashArgs(dir), {
        cwd: dir,
        env: { GITHUB_REPOSITORY: "owner/repo" },
        rules: crashRules(),
      });
      expect(r.status, r.stderr).toBe(0);

      const posts = r.ghCalls.filter((call) => call.join(" ").includes("POST"));
      expect(posts, "one comment, not two").toHaveLength(1);

      const body = posts[0]?.join(" ") ?? "";
      // The three sentences a person needs, and the two ways forward.
      expect(body).toContain("did not finish");
      expect(body).toContain("The session was saved");
      expect(body).toContain("`/atomaton`");
      expect(body).toContain("`/atomaton recover`");
      // Where the run is, because a crashed run's log is the only explanation there is.
      expect(body).toContain("http://example.com/run/1");
      // The reason, out of the log.
      expect(body).toContain("provider returned 529 overloaded");
      // The tag the run watch and the thread guard read. Without it this comment is not
      // an ending, and the node's guard stays holding the turn.
      expect(body).toContain("atomaton:ended=done answers=11 run=22");
      // The mention sentence a crashed run gets, rather than the "task completed" one a
      // soft stop can reach: nothing finished here.
      expect(body).toContain("stopped mid-run");
      expect(body).toContain("@octocat");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  /**
   * The agent's own failure, notice posted: green. The notice IS the run's report, and a
   * red run beside it repeats that news in Notifications, where it drowns the runs whose
   * red is their only signal.
   */
  test("leaves the run green when the failure was atoma's own and the notice landed", () => {
    const dir = crashDir();
    try {
      const r = runWithFakeGh(scriptPath("post-result-comment.ts"), crashArgs(dir), {
        cwd: dir,
        env: { GITHUB_REPOSITORY: "owner/repo" },
        rules: crashRules(),
      });
      expect(r.status, r.stderr).toBe(0);
      expect(r.stderr).not.toContain("The machinery failed");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  /**
   * The machinery's failure: the notice still posts, and the run is red anyway. Red is
   * the machinery's signal, and the thread is healed beside it, not instead of it.
   *
   * `atoma-failed` absent is how the workflow says whose the failure was — the flag is
   * written only when atoma's own exit is a failure, and nothing else writes it.
   */
  test("leaves the run red when the failure was the machinery's, having still healed the thread", () => {
    const dir = crashDir();
    try {
      const r = runWithFakeGh(scriptPath("post-result-comment.ts"), machineryFailureArgs(dir), {
        cwd: dir,
        env: { GITHUB_REPOSITORY: "owner/repo" },
        rules: crashRules(),
      });
      expect(r.status, "the machinery's failure stays red").not.toBe(0);
      expect(r.stderr).toContain("The machinery failed");
      expect(r.ghCalls.some((call) => call.join(" ").includes("did not finish"))).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  /**
   * A crash that left some text: the notice, plus that text labelled a fragment.
   * Presenting the last thing said before a failure as the run's conclusion is the false
   * claim the fragment warning exists to prevent — and on a crash `reported` is never
   * written, so nothing else would have set it.
   */
  test("labels whatever text the crashed run left as a fragment", () => {
    const dir = crashDir();
    try {
      writeFileSync(join(dir, "atomaton_output.txt"), "I read the config and found 13 keys.");
      const r = runWithFakeGh(scriptPath("post-result-comment.ts"), crashArgs(dir), {
        cwd: dir,
        env: { GITHUB_REPOSITORY: "owner/repo" },
        rules: crashRules(),
      });
      expect(r.status, r.stderr).toBe(0);
      const body = r.ghCalls.find((call) => call.join(" ").includes("_run by"))?.join(" ") ?? "";
      expect(body).toContain("did not finish");
      expect(body).toContain("13 keys");
      expect(body).toContain("ended before it wrote a report");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  /**
   * A crash on a run that claimed no ask: the notice still posts, and the ending names
   * no ask. `0` is the honest record — the body of a new issue is not a comment — and it
   * matches no real id, so a reader comparing ids reads it as an answer to nothing rather
   * than guessing one.
   */
  test("posts for a crash on a run that claimed no ask, with the ids reading 0", () => {
    const dir = crashDir();
    try {
      const r = runWithFakeGh(
        scriptPath("post-result-comment.ts"),
        [
          "--number", "461", "--agent", "atomaton", "--run-url", "http://example.com/run/1",
          "--outcome", "failure", "--atoma-failed", "true",
          "--output", join(dir, "atomaton_output.txt"),
        ],
        { cwd: dir, env: { GITHUB_REPOSITORY: "owner/repo" }, rules: [{ match: ["comments", "POST"], stdout: "42" }] },
      );
      expect(r.status, r.stderr).toBe(0);
      const body = r.ghCalls.find((call) => call.join(" ").includes("_run by"))?.join(" ") ?? "";
      expect(body).toContain("atomaton:ended=done answers=0 run=0");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  /**
   * A crash with a recorded ending-comment still posts rather than patching it.
   *
   * The record says which comment a session-ending TOOL posted, and the old arrangement
   * posted the failure notice beside it anyway: the tool says what the run did, the
   * notice says that it then died, and only the second is an ending. Reading the record
   * here would turn a crash into a footer on a comment that reads as a hand-off, and the
   * thread would keep the tool's ending for a run that did not get that far.
   */
  test("posts rather than appending to an ending comment the run recorded", () => {
    const dir = crashDir();
    try {
      writeFileSync(join(dir, "ending-comment.json"), JSON.stringify({ commentId: "42", node: "461" }));
      const r = runWithFakeGh(scriptPath("post-result-comment.ts"), crashArgs(dir), {
        cwd: dir,
        env: { GITHUB_REPOSITORY: "owner/repo" },
        rules: crashRules("43"),
      });
      expect(r.status, r.stderr).toBe(0);
      expect(r.ghCalls.some((call) => call.join(" ").includes("POST")), "the notice is posted").toBe(true);
      expect(r.ghCalls.some((call) => call.includes("PATCH")), "and not appended to the tool's comment").toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  /**
   * A step that came back is a step that came back. `--outcome success` has to leave no
   * trace at all, or the fold would have changed every ordinary run's comment.
   */
  test("says nothing about a failure when the step came back", () => {
    const dir = crashDir("all fine\nnothing to report\n");
    try {
      writeFileSync(join(dir, "atomaton_output.txt"), "All done.");
      const r = runWithFakeGh(
        scriptPath("post-result-comment.ts"),
        [
          "--number", "5", "--type", "issue", "--agent", "engineer", "--run-url", "http://example.com/run/1",
          "--outcome", "success", "--output", join(dir, "atomaton_output.txt"),
        ],
        { cwd: dir, env: { GITHUB_REPOSITORY: "owner/repo" }, rules: [{ match: ["comments", "POST"], stdout: "42" }] },
      );
      expect(r.status, r.stderr).toBe(0);
      const body = r.ghCalls.find((call) => call.join(" ").includes("_run by"))?.join(" ") ?? "";
      expect(body).toContain("All done.");
      expect(body).not.toContain("did not finish");
      expect(body).not.toContain("The session was saved");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  /**
   * A notice `gh` refuses: red, and that is the only signal left. The exception is the
   * signal, and the step's own failure is what the run shows.
   */
  test("exits non-zero when the comment itself cannot be posted", () => {
    const dir = crashDir();
    try {
      const r = runWithFakeGh(scriptPath("post-result-comment.ts"), crashArgs(dir), {
        cwd: dir,
        env: { GITHUB_REPOSITORY: "owner/repo" },
        // The thread listing the judgment reads (#998) first — an empty page, which
        // the anchor reads as a read that has not caught up with the claim yet and
        // stands the handover on — and then the POST, refused.
        rules: [
          { match: ["repos/owner/repo/issues/461/comments", "--paginate"], stdout: "[]" },
          { match: ["comments", "POST"], code: 1, stdout: "gh: refused" },
        ],
      });
      expect(r.status).not.toBe(0);
      expect(r.stderr).toContain("Failed to post result comment");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  /**
   * #1179: a log that came out of a terminal still posts.
   *
   * The run this was filed from died on a failed stream read, and the two lines its
   * notice quoted were atoma's coloured WARN and ERROR lines. The comment reached the
   * thread, and the read-back this writer does before it trusts its own post disagreed
   * with what it had written — so a posted ending was reported as a lost write. What is
   * checked here is the body that goes out: nothing in it for a read path to spell
   * differently, and the log's own words still readable.
   */
  test("a coloured failure log posts, with an excerpt that carries no escapes", () => {
    const dir = crashDir(
      "starting up\n" +
        "\u001b[2m2026-12-10T10:53:57Z\u001b[0m \u001b[31mERROR\u001b[0m " +
        "\u001b[2matoma::runner\u001b[0m: Run failed: timed out\n",
    );
    try {
      const r = runWithFakeGh(scriptPath("post-result-comment.ts"), crashArgs(dir), {
        cwd: dir,
        env: { GITHUB_REPOSITORY: "owner/repo" },
        rules: crashRules(),
      });
      expect(r.status, r.stderr).toBe(0);
      const body = postedBody(r.ghCalls.find((call) => call.includes("--method") && call.includes("POST")));
      expect(body).toContain("2026-12-10T10:53:57Z ERROR atoma::runner: Run failed: timed out");
      expect(body).not.toContain("\u001b");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  /**
   * And the other way a write is not a write: `gh` exits 0, the id comes back, and the
   * comment the thread holds is not the one that was sent. The ending is the tag on that
   * comment — every later decision about whose turn this node is reads it — so a comment
   * that did not land is a claim standing over work nobody is doing, and the step says so
   * by failing rather than by publishing an id for a comment that says something else.
   */
  test("exits non-zero when the posted comment does not read back as written", () => {
    const dir = crashDir();
    try {
      const r = runWithFakeGh(scriptPath("post-result-comment.ts"), crashArgs(dir), {
        cwd: dir,
        env: { GITHUB_REPOSITORY: "owner/repo" },
        rules: [
          { match: ["repos/owner/repo/issues/461/comments", "--paginate"], stdout: "[]" },
          { match: ["comments", "POST"], stdout: "42" },
          // Somebody else's ending, or an earlier draft of this one: the id is real and
          // the body is not what this run wrote.
          { match: ["issues/comments/42", "--jq", ".body"], stdout: "<!-- atomaton:ended=done answers=11 run=22 -->\nAtomaton: finished." },
          { match: ["api", "repos/owner/repo/issues/461"], stdout: JSON.stringify({ state: "open" }) },
        ],
      });
      expect(r.status).not.toBe(0);
      expect(r.stderr).toContain("Failed to post result comment");
      expect(r.stderr).toContain("did not read back as written");
      expect(r.stderr).toContain("comment 42");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  /**
   * And the open-work read the runner passes reaches the thread (#1118). The fact comes
   * from the thread through `read-open-under.ts`, the same read the runner's own
   * ending decision takes; this is the half that turns it into the tag every later
   * reader asks, so a run that parked and wrote `done` would be telling them nothing
   * was happening on a node whose child was already running.
   */
  test("writes `waiting` when work is open under the node, from the read the runner passes", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-parked-"));
    try {
      writeFileSync(join(dir, "atomaton_output.txt"), "Dispatched the child and parked.");
      const r = runWithFakeGh(
        scriptPath("post-result-comment.ts"),
        [
          "--number", "5", "--type", "issue", "--agent", "atomaton", "--notify", "octocat",
          "--reported", "true",
          "--run-url", "http://example.com/run/1",
          "--output", join(dir, "atomaton_output.txt"),
          "--open-under", "1",
        ],
        { cwd: dir, env: { GITHUB_REPOSITORY: "owner/repo" }, rules: [{ match: ["comments", "POST"], stdout: "42" }] },
      );
      expect(r.status, r.stderr).toBe(0);
      const posted = r.ghCalls.find((call) => call.includes("--method") && call.includes("POST")) ?? [];
      const body = postedBody(posted);
      expect(body).toContain("<!-- atomaton:ended=waiting answers=0 run=0 -->");
      // The tag is `waiting` and the sentence agrees with it: a park neither mentions the
      // person nor claims that nothing runs next, and it does not ask the handover
      // judgment — a judgment that could stand the ending down would leave the thread
      // with no `waiting` on it at all.
      expect(body).not.toContain("@octocat");
      expect(body).not.toContain("No agent runs next");
      expect(r.ghCalls.some((call) => call.includes("--paginate")), "no thread read for a park").toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

/**
 * #998: the result comment is a handover when the machinery's sentence hands the turn
 * to a person, or when the run parks it on the required checks — and both were
 * decided on reads that are seconds old by the time the comment posts. The shared
 * handover judgment (`domain/work/handback.ts`) is asked first, and a stand-down
 * posts nothing: `comment_id` stays empty, and the newer flow's own ending speaks
 * for the run.
 */
describe("post-result-comment.ts and the handover judgment (#998)", () => {
  const minutesAt = (second: number) => `2024-01-01T00:00:${String(second).padStart(2, "0")}Z`;

  function run(args: string[], rules: FakeGhRule[]) {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-post-result-"));
    try {
      writeFileSync(join(dir, "atomaton_output.txt"), "Done.");
      const r = runWithFakeGh(
        scriptPath("post-result-comment.ts"),
        ["--run-url", "http://example.com/run/1", "--output", join(dir, "atomaton_output.txt"), ...args],
        { cwd: dir, env: { GITHUB_REPOSITORY: "owner/repo" }, rules },
      );
      const post = r.ghCalls.filter((call) => call.includes("--method") && call.includes("POST"));
      return { ...r, post, body: post[0]?.join(" ") ?? "" };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  // The machinery's sentence to a person is what makes this comment a handover, so
  // the gate is `--notify` plus an ending that names a person — a finished run here.
  const PERSON_ARGS = ["--number", "700", "--type", "issue", "--agent", "engineer", "--notify", "octocat", "--ask", "800", "--run-id", "42"];

  // Rule order matters: the listing read and the POST share their path (`issues/700/
  // comments`), and the state read shares the issue path — each rule carries the one
  // needle the others lack, and the listing rule comes first.
  const listing = (comments: unknown[], code = 0) => ({
    match: ["repos/owner/repo/issues/700/comments", "--paginate"],
    stdout: JSON.stringify(comments),
    code,
  });
  /** The ask, as the thread holds it: a person's command the run claimed. */
  const askCommand = { id: 800, body: "/engineer", created_at: minutesAt(0), user: { type: "User" } };
  const openNode = { match: ["api", "repos/owner/repo/issues/700"], stdout: '{"state":"open"}' };
  const post = { match: ["comments", "POST"], stdout: "42" };
  /**
   * The node's state reads, in the order they were made: `nodeFacts`'s (the mention
   * decision) and the judgment's (#1066). The comments listing is a different path and
   * carries `--paginate`, so it is not one of these.
   */
  const stateReads = (r: { ghCalls: string[][] }) =>
    r.ghCalls
      .map((call, index) => ({ call, index }))
      .filter(({ call }) => call.length === 2 && call[0] === "api" && call[1] === "repos/owner/repo/issues/700")
      .map(({ index }) => index);
  const postedAt = (r: { ghCalls: string[][] }) =>
    r.ghCalls.findIndex((call) => call.includes("--method") && call.includes("POST"));

  test("a person's handover posts when nothing newer stands on the thread", () => {
    const r = run(PERSON_ARGS, [listing([askCommand]), post, openNode]);
    expect(r.status, r.stderr).toBe(0);
    expect(r.post, "the comment posted").toHaveLength(1);
    // Read → judge → write (#1066): the thread is read at the judgment — after the
    // `facts` the mention decision read at the top — and before the comment. The node's
    // state is read twice for the same reason, and the SECOND read is the one the
    // judgment decides on: the test below gives it an answer the facts read never saw.
    expect(threadReadPrecedes(r.ghCalls, (call) => call.includes("--method") && call.includes("POST"))).toBe(true);
    expect(stateReads(r)).toHaveLength(2);
    expect(stateReads(r)[1]!).toBeLessThan(postedAt(r));
    expect(r.body).toContain("@octocat");
    expect(r.body).toContain("nothing runs next");
  });

  test("the node's state is read again at the judgment, not taken from the facts read", () => {
    // The mention decision reads the node once (`nodeFacts` → `readTargetState`) and then
    // its parent over GraphQL; the judgment reads the node again through
    // `threadStandingOn` (#1066). So there are TWO state reads, and the second sits after
    // the parent read — the position a standing reused from `facts`, or one hoisted above
    // `nodeFacts` to take its place, cannot produce. (`attempt` rules cannot tell the two
    // apart: the GraphQL and comments calls match the same needles, so their counters
    // move on every one of them.)
    const r = run(PERSON_ARGS, [listing([askCommand]), post, openNode]);
    expect(r.status, r.stderr).toBe(0);
    const states = stateReads(r);
    expect(states).toHaveLength(2);
    const parentAt = r.ghCalls.findIndex((call) => call.includes("graphql"));
    expect(parentAt).toBeGreaterThan(states[0]!);
    expect(states[1]!).toBeGreaterThan(parentAt);
    expect(states[1]!).toBeLessThan(postedAt(r));
  });

  test("a newer dispatch on the thread stands the person's handover down, and nothing posts", () => {
    const r = run(PERSON_ARGS, [
      listing([
        askCommand,
        {
          id: 801,
          body: "<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:dispatch=engineer -->\nAtomaton: `engineer` starting on this issue.",
          created_at: minutesAt(10),
          user: { type: "Bot" },
        },
      ]),
      post,
      openNode,
    ]);
    expect(r.status).toBe(0);
    expect(r.post, "the newer flow owns the turn").toHaveLength(0);
    expect(r.stderr).toContain("stands down");
  });

  /**
   * #1139's real order, and the reason both halves of a run's ending went missing: the
   * hand-off ending (the ask this run claims), the marker the hand-off's dispatch posted
   * beside it, and the claim — a separate comment naming the ENDING as its ask. The
   * newest turn event is then the marker that started this very run, and the newest-event
   * rule read the run's own beginning as the thread having moved: the failed run's notice
   * was never posted, the label release stopped on the same judgment, and the node wore
   * `in-progress` for ten hours with nothing saying the run had died.
   */
  test("the dispatch marker that started the run does not stand its own ending down", () => {
    const handoffAsk = {
      id: 800,
      body:
        "<!-- atomaton:llm-context=include -->\n<!-- atomaton:ended=handoff answers=700 run=7 -->\n\n" +
        "/engineer\n\nThe work in #700 is handed to you.",
      created_at: minutesAt(0),
      user: { type: "Bot" },
    };
    const r = run(PERSON_ARGS, [
      listing([
        handoffAsk,
        {
          id: 801,
          body: "<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:dispatch=engineer -->\nAtomaton: `engineer` starting on this issue.",
          created_at: minutesAt(10),
          user: { type: "Bot" },
        },
        {
          id: 802,
          body: "<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:took=800 run=42 -->\nAtomaton: claimed this turn.",
          created_at: minutesAt(11),
          user: { type: "Bot" },
        },
      ]),
      post,
      openNode,
    ]);
    expect(r.status, r.stderr).toBe(0);
    expect(r.post, "the run's own start is not the thread moving past it").toHaveLength(1);
  });

  test("a newer claim beside the ask stands the person's handover down", () => {
    const r = run(PERSON_ARGS, [
      listing([
        askCommand,
        // A separate claim beside a person's ask (#285): another run took the turn
        // over while this one was writing its result.
        { id: 801, body: "<!-- atomaton:took=800 run=99 -->", created_at: minutesAt(10), user: { type: "Bot" } },
      ]),
      post,
      openNode,
    ]);
    expect(r.status).toBe(0);
    expect(r.post).toHaveLength(0);
  });

  test("a hold the machinery armed after the ask stands the person's handover down", () => {
    const r = run(PERSON_ARGS, [
      listing([
        askCommand,
        // A machinery hold for a validation its own tool dispatched: a turn event
        // newer than the ask, so the thread's newest word is not the handover's —
        // "nothing runs next" beside a hold in flight says something false. The
        // hold is the anchor's word only for the `awaiting-checks` park, whose
        // machinery sentence expects it; a person-ward mention does not.
        { id: 801, body: "<!-- atomaton:hold=validation -->\nAtomaton: a validation is running.", created_at: minutesAt(10), user: { type: "Bot" } },
      ]),
      post,
      openNode,
    ]);
    expect(r.status).toBe(0);
    expect(r.post).toHaveLength(0);
    expect(r.stderr).toContain("stands down");
  });

  test("a thread nobody could read stands the person's handover down", () => {
    const r = run(PERSON_ARGS, [listing([], 1), post, openNode]);
    expect(r.status).toBe(0);
    expect(r.post).toHaveLength(0);
    expect(r.stderr).toContain("::warning::could not read the thread");
  });

  // The park (#937): the run waiting on its own required checks holds the turn for
  // the verdict flow the runner arms. The judgment's `concluded` scope is what the
  // checks read answers, and the run's own hold (`atomaton:hold=validation`, written
  // by its `check_merge_readiness` after the ask) is the newest event it may expect.
  const PARK_ARGS = [
    "--number", "710", "--type", "pr", "--agent", "reviewer", "--ask", "810", "--run-id", "42",
    "--readiness-blockers", "checks-pending",
  ];
  const parkListing = (comments: unknown[]) => ({
    match: ["repos/owner/repo/issues/710/comments", "--paginate"],
    stdout: JSON.stringify(comments),
  });
  /** The ask the run claimed, as a dispatch marker claimed in place (#285). */
  const claimedMarker = (id: number) => ({
    id,
    body: "<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:dispatch=reviewer -->\n/reviewer\n<!-- atomaton:took=810 run=42 -->",
    created_at: minutesAt(0),
    user: { type: "Bot" },
  });
  const hold = (id: number) => ({
    id,
    body: "<!-- atomaton:hold=validation -->\nAtomaton: a validation is running.",
    created_at: minutesAt(10),
    user: { type: "Bot" },
  });
  const PR_VIEW = {
    match: ["pr", "view", "710"],
    stdout: '{"state":"open","headRefOid":"abc1234","baseRefName":"main"}',
  };
  const BRANCH_RULES = {
    match: ["rules/branches/main"],
    stdout: '[{"type":"required_status_checks","parameters":{"required_status_checks":[{"context":"check"}]}}]',
  };
  const checkRuns = (status: string, conclusion?: string) => ({
    match: ["commits/abc1234/check-runs"],
    stdout: JSON.stringify({ check_runs: [{ name: "check", status, ...(conclusion === undefined ? {} : { conclusion }) }] }),
  });

  test("the park posts when the checks are still running and only the run's own hold is newer", () => {
    const r = run(PARK_ARGS, [parkListing([claimedMarker(810), hold(811)]), PR_VIEW, BRANCH_RULES, checkRuns("in_progress"), post]);
    expect(r.status, r.stderr).toBe(0);
    expect(r.post, "the park is written").toHaveLength(1);
    expect(r.body).toContain("<!-- atomaton:ended=waiting answers=810 run=42 -->");
  });

  test("the park stands down when the checks have their conclusion — the verdict owns the hand-off", () => {
    const r = run(PARK_ARGS, [parkListing([claimedMarker(810), hold(811)]), PR_VIEW, BRANCH_RULES, checkRuns("completed", "success"), post]);
    expect(r.status).toBe(0);
    expect(r.post).toHaveLength(0);
    expect(r.stderr).toContain("stands down");
  });

  /**
   * #1046: the exception is "the hold THIS run armed", not "the newest hold on the
   * thread". A person's stop ended the park, a newer turn was dispatched, and that run's
   * validation armed a hold of its own — so the newest hold is a word this park did not
   * write. Anchoring on it would make the thread's newest event read as the park's own
   * and post "nothing is running on this node" over the run that had just started.
   */
  test("the park stays silent when a resumed run armed a hold of its own", () => {
    const r = run(PARK_ARGS, [
      parkListing([
        claimedMarker(810),
        hold(811),
        {
          id: 820,
          body: "<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:dispatch=engineer -->\nAtomaton: `engineer` starting on this pull request.",
          created_at: minutesAt(20),
          user: { type: "Bot" },
        },
        hold(830),
      ]),
      PR_VIEW,
      BRANCH_RULES,
      checkRuns("in_progress"),
      post,
    ]);
    expect(r.status).toBe(0);
    expect(r.post, "the resumed run owns the turn").toHaveLength(0);
    expect(r.stderr).toContain("stands down");
  });

  test("the park stands down when something newer than the run's own hold took the turn", () => {
    const r = run(PARK_ARGS, [
      parkListing([
        claimedMarker(810),
        hold(811),
        {
          id: 812,
          body: "<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:dispatch=engineer -->\nAtomaton: `engineer` starting on this pull request.",
          created_at: minutesAt(20),
          user: { type: "Bot" },
        },
      ]),
      PR_VIEW,
      BRANCH_RULES,
      checkRuns("in_progress"),
      post,
    ]);
    expect(r.status).toBe(0);
    expect(r.post).toHaveLength(0);
    expect(r.stderr).toContain("stands down");
  });
});
