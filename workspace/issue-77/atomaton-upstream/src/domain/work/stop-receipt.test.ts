import { describe, expect, test } from "bun:test";
import { receiptRepeatsRunReport, sameLogin } from "./stop-receipt.ts";

/**
 * The rule, on its own: a receipt is the run's news told early only when the person who
 * acted is the one the run will mention, and a run is left to do the mentioning.
 *
 * Every `false` here is a receipt that stays, which is the direction that cannot leave
 * somebody waiting on a stop nobody told them about.
 */
describe("receiptRepeatsRunReport", () => {
  test("the person who acted is the one the run will report to", () => {
    expect(receiptRepeatsRunReport({ actor: "octocat", requester: "octocat", aRunReports: true })).toBe(true);
  });

  // GitHub logins are case-insensitive, and the two sides arrive from different places:
  // the event's actor, and a `notify` tag or an author.
  test("the same account spelled with different case", () => {
    expect(receiptRepeatsRunReport({ actor: "OctoCat", requester: "octocat", aRunReports: true })).toBe(true);
  });

  test("somebody else acted, so the receipt is what tells the requester", () => {
    expect(receiptRepeatsRunReport({ actor: "hubot", requester: "octocat", aRunReports: true })).toBe(false);
  });

  // Nothing a run will say reaches anybody: the receipt is the only word the requester
  // gets, so it is posted even to the person who acted.
  test("nothing the receipt speaks for has a run left to report", () => {
    expect(receiptRepeatsRunReport({ actor: "octocat", requester: "octocat", aRunReports: false })).toBe(false);
  });

  // The fail-safe direction, both halves: an unresolved login is not evidence that two
  // unknown people are one, so the receipt is delivered.
  test("a requester nobody could resolve delivers", () => {
    expect(receiptRepeatsRunReport({ actor: "octocat", requester: "", aRunReports: true })).toBe(false);
  });

  test("an action that was nobody's delivers", () => {
    expect(receiptRepeatsRunReport({ actor: "", requester: "octocat", aRunReports: true })).toBe(false);
  });
});

describe("sameLogin", () => {
  test("compares case-insensitively, around whitespace", () => {
    expect(sameLogin(" octocat ", "OctoCat")).toBe(true);
  });

  test("empty is nobody, and nobody is not somebody", () => {
    expect(sameLogin("", "")).toBe(false);
    expect(sameLogin("octocat", "")).toBe(false);
    expect(sameLogin("", "octocat")).toBe(false);
  });

  test("two different people are two people", () => {
    expect(sameLogin("octocat", "hubot")).toBe(false);
  });
});
