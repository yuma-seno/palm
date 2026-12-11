/**
 * run-facts.ts — the phase of `post-result-comment.ts` that reads what the run left.
 *
 * The token line out of its log, its session file, the last thing it said, and the
 * thread facts the mention decision needs. Every read here is optional by design: the
 * comment is what has to go out, and these are additions to it, never preconditions.
 */
import { existsSync, readFileSync } from "node:fs";
import { parentIssueOf } from "../../../../adapters/github/parent-issue.ts";
import { readPullRequestObject } from "../../../../adapters/github/pull-request.ts";
import { PARENT_ISSUE_TAG } from "../../../../adapters/github/tags.ts";
import { readTargetState } from "../../../../adapters/github/target-state.ts";
import { renderTokenLine } from "../../../../domain/record/token-line.ts";
import type { TargetState } from "../../../../domain/work/closed-target.ts";
import type { Session } from "../../../../domain/work/session.ts";

/**
 * The token counts the run reported, and deliberately no money.
 *
 * This used to multiply the counts by a hardcoded `0.15 / 0.6` per million and
 * print an `Estimated cost`. That number could not be right, for three reasons
 * at once, pulling in different directions:
 *
 *   1. The rate was one model's, applied to every model. It matched no model
 *      any agent here runs — the three agents are on three different ones.
 *   2. `prompt` is not the input total. Providers report the tokens that missed
 *      the cache, so a cached prefix is absent from the number entirely.
 *   3. Whatever `prompt` did contain was charged at the full uncached rate,
 *      though most of it is cache reads at a fraction of that.
 *
 * The errors did not even share a sign, so the printed figure could not be
 * called high or low — only meaningless. A confident wrong number is worse than
 * no number, so it is gone.
 *
 * Getting it right needs one of two things, and neither is wanted here. A price
 * table is configuration that silently goes stale and then produces confident
 * wrong numbers again — the state this is leaving. Reading the real charge from
 * the provider works, but only one of the four providers Atoma supports reports
 * one at all: OpenRouter returns `usage.cost`, while OpenAI and Anthropic report
 * tokens only, and GitHub Copilot bills per request rather than per token, so
 * the figure does not exist there even in principle.
 *
 * So: tokens, which every provider reports and which are a measurement rather
 * than a derivation. Add money here only when it arrives from the provider as
 * money.
 */
export function tokenUsageLine(logsFile: string): string | undefined {
  if (!existsSync(logsFile)) return undefined;
  const usageLine = readFileSync(logsFile, "utf8")
    .split("\n")
    .find((l) => l.includes("ATOMA_TOKEN_USAGE:"));
  if (!usageLine) return undefined;

  const prompt = /prompt=(\d+)/.exec(usageLine)?.[1];
  const completion = /completion=(\d+)/.exec(usageLine)?.[1];
  const total = /total=(\d+)/.exec(usageLine)?.[1];
  // Atoma prints `cached=unknown` when no inference reported one, and this clause
  // is then absent rather than zero. Zero is a claim that the cache did nothing;
  // absent says the provider never told us, and the two want opposite responses.
  // The digits-only pattern is what makes `unknown` fall through to absent.
  const cached = /cached=(\d+)/.exec(usageLine)?.[1];

  return renderTokenLine({ total, prompt, completion, cached });
}

/** The pull request fields this file needs, as the REST object carries them. */
interface PullRequestFacts {
  state?: string;
  /** Only this tells a merged pull request from one closed unmerged; `state` says `closed` for both. */
  merged_at?: string | null;
  /** Carries `atomaton:parent-issue`, the issue the pull request delivered. */
  body?: string;
}

/**
 * What the mention decision needs to know about the node this run worked on.
 *
 * The four facts answer two different questions, and they are read for two different
 * reasons:
 *
 * - `isSubIssue` and `issueClosed` feed `shouldMentionOnCompletion`, and every run needs
 *   them. A failed read answers "no" for both: a run mentioning a person it need not have
 *   is a smaller harm than a run that silently drops the only signal that work has
 *   stopped.
 * - `target` and `parentIssue` are what `mentionLine` reads to decide whether its advice
 *   can be followed, and they are only asked for an INTERRUPTED ending — the other two
 *   endings say what the run did, which no thread state can change. On a pull request that
 *   is the read that costs nothing on the ordinary review.
 *
 * Skipped for a pull request until something is interrupted: `--number` is a PR number
 * there, and `gh issue view` on one is an error rather than an answer, so the pull
 * request half goes through `readPullRequestObject` — the reader that answers for one and
 * carries the body in the same response.
 *
 * The state is `readTargetState`'s, not a second read of `gh issue view --json state`.
 * That copy looked for the literal `"CLOSED"` and could not tell a merged pull request
 * from a closed one — the distinction `target-state.ts` exists to make, and the one that
 * decides whether "resume it" is advice a person can follow.
 */
export function nodeFacts(
  number: string,
  type: string | undefined,
  interrupted: boolean,
): { isSubIssue: boolean; issueClosed: boolean; target?: TargetState; parentIssue?: number } {
  const repo = process.env.GITHUB_REPOSITORY ?? "";

  if (type !== "issue") {
    if (!interrupted) return { isSubIssue: false, issueClosed: false };
    const read = readPullRequestObject<PullRequestFacts>(repo, Number(number));
    if (!read.known) {
      return { isSubIssue: false, issueClosed: false, target: { known: false, why: read.why } };
    }
    const { state, merged_at: mergedAt, body } = read.value;
    if (state !== "open" && state !== "closed") {
      const why = `unrecognised pull request state ${JSON.stringify(state ?? null)}`;
      return { isSubIssue: false, issueClosed: false, target: { known: false, why } };
    }
    return {
      isSubIssue: false,
      issueClosed: false,
      target: { known: true, kind: "pr", state: state === "open" ? "open" : mergedAt ? "done" : "abandoned" },
      parentIssue: PARENT_ISSUE_TAG.readProse(body ?? ""),
    };
  }

  const target = readTargetState(number, repo);
  // GitHub's own link, like every other reader of this relationship. The body's
  // `atomaton:parent` tag is gone -- it recorded the parent at creation and nothing
  // rewrote it. `known: false` falls in with the rest of this function's failures.
  const found = parentIssueOf(repo, Number(number));
  const parent = found.known && found.parent > 0 ? found.parent : undefined;
  return {
    isSubIssue: parent !== undefined,
    issueClosed: target.known && target.state !== "open",
    target,
    parentIssue: parent,
  };
}

/**
 * The last thing the agent actually said, out of the session.
 *
 * For the iteration-limit case only. Walks backwards for an assistant message with
 * text, because the last few turns of a run that ran out are tool calls with no
 * words -- which is why the output file was empty in the first place.
 *
 * **And for the models this repository runs today, it finds nothing.** Measured over
 * 244 stored sessions after this was written: these agents write prose exactly once,
 * in their final turn (450 assistant turns, 1 with text; 204 turns, 1; 200 turns, 0).
 * When the loop ends the turn before that, there is nothing earlier to recover. The
 * only place that can produce the report is the inference loop itself, which is
 * the run's own files.
 *
 * Kept rather than removed: it costs nothing when there is nothing, and it works for
 * a model that narrates as it goes. But it is not the fix, and reading it as one
 * would leave the real gap open.
 *
 * `undefined` when there is nothing to salvage, which is a real outcome -- a run that
 * made 324 tool calls and never wrote a sentence has nothing to report, and saying so
 * is better than posting an empty comment.
 */
/**
 * The last thing THIS run said, if it said anything.
 *
 * `from` is where this run's own messages begin -- everything below it was written by
 * an earlier run or is the GitHub context put in front of this one. Without that
 * boundary this walks the whole accumulated session and finds the previous run's
 * final report, which it then publishes under a warning saying "this run ended before
 * it wrote a report, below is the last thing it said, from the middle of the work".
 * Every clause of that is false about the text it shows.
 *
 * Measured: a run stopped after 19 iterations republished the previous run's
 * complete conclusion. It is easy to reach because these models write prose exactly
 * once, in their final turn -- so a run that is stopped has no assistant text of its
 * own at all, and the newest one in the session always belongs to somebody else.
 *
 * An absent or unreadable boundary salvages nothing. The failure of showing a person
 * less than they could have had is smaller than the failure of showing them an old
 * conclusion labelled as a new fragment.
 */
/**
 * The session, or nothing.
 *
 * Every failure here is silent on purpose. The comment is the thing that has to go
 * out; what is read from the session -- the salvaged last message, the count of what
 * the tools did -- is an addition to it and never a precondition for it.
 */
export function readSession(path: string | undefined): Session | undefined {
  if (!path || !existsSync(path)) return undefined;
  try {
    return JSON.parse(readFileSync(path, "utf8")) as Session;
  } catch {
    return undefined;
  }
}

export function lastAgentText(sessionPath: string | undefined, from?: number): string | undefined {
  if (from === undefined || !Number.isFinite(from)) return undefined;
  const messages = readSession(sessionPath)?.messages ?? [];
  for (let i = messages.length - 1; i >= from; i -= 1) {
    const message = messages[i];
    if (message?.role !== "assistant") continue;
    const content = message.content;
    if (typeof content === "string" && content.trim() !== "") return content;
  }
  return undefined;
}
