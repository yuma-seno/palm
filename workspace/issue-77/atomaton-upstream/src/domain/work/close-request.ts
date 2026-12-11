/**
 * close-request.ts — the comment an agent leaves when closing an issue is not
 * its own to do.
 *
 * ## The defect
 *
 * Two code paths conclude an issue — `request_close_issue`, and the internal
 * close `merge_pr` runs on a parent issue — and both ask GitHub who opened it
 * before doing anything. A person's issue is not closed by an agent — that part
 * was never in question. What the github server's close used to do with the
 * answer was return a tool ERROR — "Refusing to close issue #N: opened by a
 * human, not a bot" — and post nothing at all.
 *
 * Measured across the runs held at the time: 30 refusals, 22 of them the last
 * act of the run. The agent, handed a refusal at the moment it had decided it
 * was finished, wrote the refusal into its report — so the person reading the
 * thread got a paragraph of tool mechanics they had not asked about, and in that
 * half got no request to close anything either, because an error posts no
 * comment. #933 is one of those reports.
 *
 * ## The rule
 *
 * Whether a person or an agent opened the issue is the TOOL's question, not the
 * agent's. Calling a close tool means "I am done here" and ends the session
 * either way; the tool decides whether it may close, and when it may not, the
 * comment it was going to post anyway gains one line at the top asking the
 * person to close it. Nothing errors, and nothing in the agent's result invites
 * it to explain a decision it did not make.
 *
 * ## What it may say was read, and not assumed (#1054)
 *
 * The line asking a person to close an issue was written without looking at the
 * issue first. An issue a person had already closed by hand therefore got a
 * comment asking them to close it, and one whose state nobody could read got the
 * same comment — the failure this repository keeps finding, a sentence asserting
 * what was never checked. So the state is read immediately before the comment is
 * written and passed in here, which is the one place the three answers are
 * worded: open, closed, and "nobody could tell". The last two ask for no close
 * and say which of them it is; silence about a close is not one of the options,
 * because the reader cannot tell it from a request they never got.
 *
 * This module is the one place the wording lives, so the two paths cannot say it
 * differently or forget it. Pure: the caller reads the state, resolves who to
 * mention, and says what the agent had to say.
 */
import type { TargetState } from "./closed-target.ts";
import { mentionPrefix } from "./mention.ts";

export interface CloseRequest {
  /**
   * The login to ask, empty when nobody could be resolved.
   *
   * Empty is a real case and not an error — `resolveNotify` falls back to the
   * repository owner and returns `""` only when even that could not be read. The
   * request still gets posted: a comment nobody is pinged about is still on the
   * thread, and the alternative is an issue that silently stays open.
   */
  notify?: string;
  /** What the agent had to say about the work, posted underneath the request. */
  body?: string;
  /**
   * The issue's state, read immediately before this comment is written.
   *
   * Required rather than optional, because the optional version is the defect: a
   * caller that does not read it gets a comment claiming the issue is open.
   */
  state: TargetState;
}

/**
 * Whether the comment asks the reader to close the issue, and when not, why.
 *
 * The caller's own outcome turns on this: an issue nobody was asked about is not
 * one waiting on a person's answer, and a comment posted on an already-closed
 * issue is not a close requested.
 */
export type CloseAsk = "asked" | "already-closed" | "state-unreadable";

/** The comment to post, and which of the three things it says about closing. */
export interface CloseConclusion {
  comment: string;
  ask: CloseAsk;
}

/**
 * The one line asking a person to close their own issue.
 *
 * Exported for the tests and for anything that needs to recognise it; callers
 * building a comment want `conclusionComment` below, which puts it where it has
 * to be and only when it is true.
 */
export const CLOSE_REQUEST_LINE =
  "**This issue was opened by a person: close it yourself if the work below is done, " +
  "or comment what to do instead.**";

/**
 * What the comment says when the issue is already closed.
 *
 * It still asks something, because the reader came to act and "nothing happened"
 * is not an instruction: reopening is the one way back, and it is the person's to
 * take.
 */
export const ALREADY_CLOSED_LINE =
  "**This issue is already closed, so there is nothing here to ask you to close.** " +
  "Reopen it if the work it describes is not done.";

/**
 * What the comment says when nobody could read the state.
 *
 * The alternative — writing the request anyway — is a sentence about a state
 * nobody looked at, which is exactly what #1054 is. So it says the read failed,
 * names what came back, and leaves the decision where it belongs: the person can
 * see whether the issue is still open, and this cannot.
 */
function stateUnreadableLine(why: string): string {
  return (
    "**Whether this issue is still open could not be read, so this does not ask you to close it.** " +
    `The read failed with: ${why}. If it is still open and the work below looks done, close it yourself.`
  );
}

/** The line this comment opens with, and what it says about closing. */
function closingLine(state: TargetState): { line: string; ask: CloseAsk } {
  if (!state.known) return { line: stateUnreadableLine(state.why), ask: "state-unreadable" };
  // Only an open issue is one a close can still be asked for. `done` and
  // `abandoned` are both closed, and which way it was closed changes nothing here:
  // neither is waiting on anybody to close it.
  if (state.state === "open") return { line: CLOSE_REQUEST_LINE, ask: "asked" };
  return { line: ALREADY_CLOSED_LINE, ask: "already-closed" };
}

/**
 * The comment to post when closing the issue is not this call's to do.
 *
 * The line about closing goes FIRST, above the agent's own conclusion. It used to
 * be appended after it, which put the only sentence addressed to the reader
 * under however many paragraphs of report the agent had written — and the reader
 * is the one being asked to act.
 *
 * The caller tags it `exclude` before posting: it is addressed to the person, not to
 * the model, and an untagged copy joins the next run's context as something the agent
 * was told. The tag is the caller's because this module is pure and the tag format
 * lives in `adapters/github/tags.ts`.
 */
export function conclusionComment(request: CloseRequest): CloseConclusion {
  const mention = mentionPrefix(request.notify);
  const body = (request.body ?? "").trim();
  const { line, ask } = closingLine(request.state);
  const head = `${mention}${line}`;
  return { comment: body ? `${head}\n\n${body}` : head, ask };
}
