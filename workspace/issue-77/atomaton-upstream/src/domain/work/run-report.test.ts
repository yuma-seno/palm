import { describe, expect, test } from "bun:test";
import {
  askAwaitingRun,
  askUnanswered,
  endingLeftBy,
  lastEndingComment,
  parseRunTitle,
  releasesLabel,
  runDied,
  turnClaimedBy,
  type DatedComment,
} from "./run-report.ts";
import { endingWalkReaders, readers } from "../../adapters/github/thread.ts";
import type { IdentifiedComment } from "./thread.ts";

/**
 * The run watch's judgement, asked of strings alone. The readers are the REAL
 * ones (`endingWalkReaders`), because the mapping under test — that `done`,
 * `stopped` and `limit` return the node, that `handoff` keeps it, that a guard
 * quotation is nobody's ending — is the mapping the thread machinery itself
 * uses, and a test's own copy of it would test the copy.
 *
 * #285 replaced the two time gates with the thread's own identity: the claim
 * (`turnClaimedBy`) and the ending (`endingLeftBy`) are compared BY RUN ID, and
 * `askUnanswered` is what makes the watch's notice a once-per-ask event. The
 * time gates' tests — the marker-inside-lifetime branches, the command fallback's
 * four conditions — died with them; what stands here is the comparison and the
 * quotation rule the walks share.
 */

const START = "2026-10-22T10:00:00Z";

function comment(body: string, createdAt: string): DatedComment {
  return { body, createdAt };
}

function commentsWith(...bodies: string[]): DatedComment[] {
  // Timestamped a full day BEFORE the usual run start, unless a test names its own.
  return bodies.map((body, index) => comment(body, `2026-10-2${index}T09:00:00Z`));
}

describe("parseRunTitle", () => {
  test("reads the runner's run-name shape", () => {
    expect(parseRunTitle("engineer on #252")).toEqual({ agent: "engineer", number: 252 });
  });

  test("tolerates surrounding whitespace", () => {
    expect(parseRunTitle("  reviewer on #17 \n")).toEqual({ agent: "reviewer", number: 17 });
  });

  test("reads nothing in the runner's own name, which every run carried before run-name", () => {
    expect(parseRunTitle("Atomaton Runner")).toBeUndefined();
  });

  test("reads nothing in a title that is not this machinery's", () => {
    expect(parseRunTitle("deploy: apply v0.21.22 to .github/")).toBeUndefined();
    expect(parseRunTitle("engineer on #abc")).toBeUndefined();
    expect(parseRunTitle("on #252")).toBeUndefined();
    expect(parseRunTitle("engineer on #252 extra")).toBeUndefined();
    expect(parseRunTitle("")).toBeUndefined();
    expect(parseRunTitle(undefined)).toBeUndefined();
  });

  test("reads the entry workflows' agent-less shape, which their run-name writes", () => {
    expect(parseRunTitle("#252")).toEqual({ agent: undefined, number: 252 });
  });

  test("reads nothing in a node number that cannot exist", () => {
    expect(parseRunTitle("engineer on #0")).toBeUndefined();
    expect(parseRunTitle("engineer on #-3")).toBeUndefined();
    expect(parseRunTitle("#0")).toBeUndefined();
  });
});

/**
 * The identity gates (#285): the claim and the ending are compared BY RUN ID — the
 * watch's two questions are now reads of the thread, and the tests fix the
 * comparisons the estimations replaced.
 */
describe("turnClaimedBy / endingLeftBy", () => {
  const RUN = 424242;
  const OTHER = 999999;
  const ASK = 55;
  // The claim as the runner writes it: the tags the walk compares by run id, and the
  // line a person reads under them (#349). The visible line is part of the fixture so
  // that a reader which starts at the body's first line, or takes the whole body for
  // the tag, is caught here.
  const claim = (ask = ASK, run = RUN) =>
    `<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:took=${ask} run=${run} -->\nAtomaton: claimed this turn.`;
  const ended = (verb: string, answers: number, run: number, agent?: string) =>
    [...(agent ? [`<!-- atomaton:agent=${agent} -->`] : []), `<!-- atomaton:ended=${verb} answers=${answers} run=${run} -->`].join("\n");

  test("the claim names the ask the run took, by run id", () => {
    expect(turnClaimedBy(commentsWith(claim()), RUN, endingWalkReaders)).toBe(ASK);
    expect(turnClaimedBy(commentsWith(claim(ASK, OTHER)), RUN, endingWalkReaders)).toBeUndefined();
    expect(turnClaimedBy(commentsWith("just a remark"), RUN, endingWalkReaders)).toBeUndefined();
  });

  test("the claim's human-readable line is not read as an ending", () => {
    // The claim is claimed-and-unanswered, whatever prose it carries: a walk that
    // mistook the visible line for an ending would silence the watch on a dead run.
    expect(endingLeftBy(commentsWith(claim()), RUN, endingWalkReaders)).toBe(false);
    expect(askUnanswered(commentsWith(claim()), ASK, endingWalkReaders)).toBe(true);
  });

  test("the ending is the run's own, by run id", () => {
    expect(endingLeftBy(commentsWith(ended("done", ASK, RUN)), RUN, endingWalkReaders)).toBe(true);
    expect(endingLeftBy(commentsWith(ended("done", ASK, OTHER)), RUN, endingWalkReaders)).toBe(false);
    // An old-format ending does not parse, and an unreadable ending is not an
    // ending: the watch keeps its silence on a thread it cannot read.
    expect(endingLeftBy(commentsWith("<!-- atomaton:ended=done -->"), RUN, endingWalkReaders)).toBe(false);
  });

  test("an ended tag inside a guard quotation is the deleted author's words, not an ending", () => {
    const quotation = [
      "<!-- atomaton:llm-context=exclude -->",
      "<!-- atomaton:quotes=123 -->",
      "Your comment was removed because a run holds the turn on this issue/PR.",
      "<details><summary>Your comment, as you wrote it</summary>",
      "",
      "```",
      ended("done", ASK, RUN),
      "```",
      "",
      "</details>",
    ].join("\n");
    // The quotation carries the watched run's own ids — a walk that read it would
    // excuse the run for an ending that is a deleted person's comment.
    expect(endingLeftBy(commentsWith(quotation), RUN, endingWalkReaders)).toBe(false);
    expect(turnClaimedBy(commentsWith(quotation), RUN, endingWalkReaders)).toBeUndefined();
    expect(lastEndingComment(commentsWith(quotation), endingWalkReaders)).toBeUndefined();
  });

  /**
   * The inside writer's settlement, read as the same run having spoken (#847).
   *
   * One death gets one settlement whichever side of the run wrote it: a thread where
   * the dying run already recorded its failed handover must not read as "claimed and
   * unreported" to a later watch, or the watch's notice — a turn ending for a turn
   * nobody took — lands beside the record. The record is not an ending, though, so the
   * walks that mean "this turn ended" still do not see it.
   */
  test("a wrapped-up handover record is the run's own word about itself, but not an ending", () => {
    const record = `<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:handover=wrapped-up ask=${ASK} run=${RUN} -->\nAtomaton: this run stopped.`;
    expect(endingLeftBy(commentsWith(record), RUN, endingWalkReaders)).toBe(true);
    expect(endingLeftBy(commentsWith(record), OTHER, endingWalkReaders)).toBe(false);
    expect(lastEndingComment(commentsWith(record), endingWalkReaders)).toBeUndefined();
    expect(askUnanswered(commentsWith(record), ASK, endingWalkReaders)).toBe(true);
  });

  test("the watch notices only the claimed-and-unanswered pair", () => {
    // Claimed and answered: the run reported, silence.
    const reported = commentsWith(claim(), ended("done", ASK, RUN));
    expect(turnClaimedBy(reported, RUN, endingWalkReaders)).toBe(ASK);
    expect(endingLeftBy(reported, RUN, endingWalkReaders)).toBe(true);
    // Claimed and unanswered: the notice.
    const dead = commentsWith(claim());
    expect(turnClaimedBy(dead, RUN, endingWalkReaders)).toBe(ASK);
    expect(endingLeftBy(dead, RUN, endingWalkReaders)).toBe(false);
    // Neither: no turn the thread names, silence whatever the conclusion was.
    expect(turnClaimedBy(commentsWith("just a remark"), RUN, endingWalkReaders)).toBeUndefined();
  });

  test("the healed thread reads as answered — the notice is a once-per-ask event", () => {
    // The watch's notice carries `answers=<claimed ask> run=<watch id>`; after it,
    // the ask no longer reads as unanswered, so no later watch posts it again.
    const healed = commentsWith(claim(), ended("done", ASK, 9));
    expect(askUnanswered(healed, ASK, endingWalkReaders)).toBe(false);
    expect(askUnanswered(commentsWith(claim()), ASK, endingWalkReaders)).toBe(true);
    // An old-format ending does not parse, so it answers nothing — and the
    // machinery's `answers=0` matches no ask by construction.
    expect(askUnanswered(commentsWith("<!-- atomaton:ended=done -->"), ASK, endingWalkReaders)).toBe(true);
    expect(askUnanswered(commentsWith(ended("done", 0, 9)), ASK, endingWalkReaders)).toBe(true);
  });
});

describe("releasesLabel", () => {
  const at = "2026-10-22T09:00:00Z";

  test("releases on every ending that returned the node or left it waiting on a child", () => {
    for (const ended of ["done", "stopped", "limit", "waiting"]) {
      expect(releasesLabel(comment(`<!-- atomaton:ended=${ended} answers=0 run=0 -->`, at), endingWalkReaders), ended).toBe(true);
    }
  });

  test("holds on a hand-off, the one ending that leaves the turn with an agent", () => {
    expect(releasesLabel(comment("<!-- atomaton:ended=handoff answers=0 run=0 -->", at), endingWalkReaders)).toBe(false);
  });

  test("holds when the thread names no ending this rule can read", () => {
    expect(releasesLabel(undefined, endingWalkReaders)).toBe(false);
    expect(releasesLabel(comment("just a remark", at), endingWalkReaders)).toBe(false);
  });
});

/**
 * The pre-claim death's two comparisons (#848).
 *
 * `report-pre-claim-failure.ts` settles a handover nobody took from inside, and it
 * reaches only a job that failed under a step of its own. A cancelled job and one whose
 * runner vanished reach nothing, so the watch asks the thread the same question from
 * outside — and the two functions here are what keep it from answering for a run that
 * claimed nothing because it had nothing to do.
 */
describe("runDied", () => {
  test("reads GitHub's words for a run that did not finish its work", () => {
    for (const conclusion of ["failure", "cancelled", "timed_out", "startup_failure", "stale"]) {
      expect(runDied(conclusion), conclusion).toBe(true);
    }
  });

  test("a green run — and one this file has not seen — did not die", () => {
    // `success` is the no-op that claims nothing by design; `neutral`, an
    // `action_required` and anything new are not deaths either, because naming a death
    // is the only thing that lets the watch speak.
    for (const conclusion of ["success", "neutral", "action_required", "", "weird", undefined]) {
      expect(runDied(conclusion), String(conclusion)).toBe(false);
    }
    expect(runDied(" cancelled ")).toBe(true);
  });
});

describe("askAwaitingRun", () => {
  const STARTED = "2026-12-03T05:00:00Z";
  const BEFORE = "2026-12-03T04:59:00Z";
  const AFTER = "2026-12-03T05:01:00Z";
  const entry = (body: string, id: number, createdAt = BEFORE, isHuman = true): IdentifiedComment & { createdAt: string } => ({
    body,
    id,
    createdAt,
    isHuman,
  });
  const marker = (agent = "engineer") =>
    `<!-- atomaton:llm-context=exclude -->\n<!-- atomaton:dispatch=${agent} -->\nAtomaton: \`${agent}\` starting on this issue.`;

  test("names a person's command placed before the run started", () => {
    expect(askAwaitingRun([entry("/engineer\nfix the flake", 55)], readers, STARTED)).toEqual({ id: 55, marker: false });
  });

  test("the newest request is the one this run was started for", () => {
    const entries = [entry("/engineer\none", 41), entry("/reviewer\ntwo", 55), entry("just a remark", 56)];
    expect(askAwaitingRun(entries, readers, STARTED)).toEqual({ id: 55, marker: false });
  });

  test("says which kind of ask it is — a marker is the machinery's own", () => {
    expect(askAwaitingRun([entry(marker(), 77, BEFORE, false)], readers, STARTED)).toEqual({ id: 77, marker: true });
  });

  test("a request placed after the run started belongs to a later turn", () => {
    expect(askAwaitingRun([entry("/engineer\nlate", 55, AFTER)], readers, STARTED)).toBeUndefined();
  });

  test("nothing asked, or nothing to compare against, is no ask at all", () => {
    expect(askAwaitingRun([entry("just a remark", 55)], readers, STARTED)).toBeUndefined();
    expect(askAwaitingRun([entry("/engineer\nfix", 55)], readers, "")).toBeUndefined();
    expect(askAwaitingRun([entry("/engineer\nfix", 55)], readers, undefined)).toBeUndefined();
    expect(askAwaitingRun([], readers, STARTED)).toBeUndefined();
  });

  test("a quotation's command is the deleted author's words, and an untimed comment is not ordered at all", () => {
    const quoted = { ...entry("```\n/engineer quoted\n```", 55), quoted: true };
    expect(askAwaitingRun([quoted], readers, STARTED)).toBeUndefined();
    expect(askAwaitingRun([entry("/engineer\nuntimed", 55, "")], readers, STARTED)).toBeUndefined();
  });
});
