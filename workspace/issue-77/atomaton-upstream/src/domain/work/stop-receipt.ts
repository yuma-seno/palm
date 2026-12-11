/**
 * stop-receipt.ts — whether a stop or close receipt still has anything to tell the
 * person who acted.
 *
 * ## The two comments
 *
 * Stopping a run leaves two comments seconds apart. The first is a **receipt**, from
 * the workflow the person's action triggered: the command arrived, and a stop has
 * been asked for — which is all it can say, because the run has not stopped yet. The
 * second is the **record**, from the run itself: it stopped, how far it got, and the
 * turn is back with the person. `docs/work/how-it-works/the-two-comments-a-stop-leaves.md`
 * is the same split, written for a person rather than for this code.
 *
 * ## Why one of them is sometimes one too many
 *
 * The receipt exists for a reader the record will not reach: a requester who did not
 * act — somebody who asked for the work by commenting, or who opened the issue — has
 * no other sign that the stop they are waiting on arrived. When the person who acted
 * IS that requester, the receipt tells them what they just did, and the run's own
 * report says it again a few seconds later with the part that matters.
 *
 * GitHub notifies a subscriber for every comment on the thread, and neither comment
 * carries an `@` — so the duplicate is a notification, not a mention. The notification
 * cannot be spared, because the tag has to be posted for the run to see it; what is
 * left off is the prose a person reads, which is the part that says what they just did.
 *
 * ## What is never dropped
 *
 * The comment carrying `atomaton:stop=requested` is the channel, not the receipt: a
 * running job learns of a stop only by polling its own thread for that tag
 * (`watch-for-stop.ts`). So the suppressed case still posts that comment, with only the
 * receipt's prose left off: the tags, and one line saying the stop was requested.
 * GitHub renders the tags not at all, so without that line a posted comment reads as
 * blank, which is a fault of its own (#1110) — and the line repeats nothing but the tag.
 *
 * ## The direction it fails in
 *
 * A different person, an unresolvable requester, or an action that was nobody's — the
 * bot closer `stop-on-close.ts` refuses — all post today's receipt. A comparison that
 * came back empty is answered "not the same person", never "suppress": a receipt
 * nobody needed costs one notification, while one suppressed that WAS needed leaves a
 * person with no sign that their stop reached the run. Only the second is a failure.
 *
 * Pure: the caller resolves the logins from GitHub, this decides.
 */

/**
 * Whether two GitHub logins are the same account.
 *
 * Case-insensitive, because GitHub's own names are: `Octocat` in a `notify` tag and
 * `octocat` on an event are one person. Empty never equals anything — an unresolved
 * login is not evidence that two unknown people are one.
 */
export function sameLogin(a: string, b: string): boolean {
  const left = a.trim().toLowerCase();
  const right = b.trim().toLowerCase();
  return left !== "" && right !== "" && left === right;
}

/** What one node's receipt is decided from. */
export interface ReceiptSubject {
  /** The login that acted — the person whose `!stop` or close this is. "" when it was nobody's. */
  actor: string;
  /** Who this node's run will mention when it reports: `resolveNotify`'s answer for it. */
  requester: string;
  /**
   * Whether a run whose report will reach `requester` is being asked to stop.
   *
   * True for a node that is running. False when nothing the receipt speaks for has a
   * run left to report — the case the receipt exists for, because it is then the only
   * word the requester gets.
   */
  aRunReports: boolean;
}

/**
 * Whether this receipt repeats what the run's own report will say to the same person.
 *
 * Decided per node, and the node is the one the receipt is posted on: the root's
 * receipt speaks for the whole subtree below it, a descendant's for itself.
 */
export function receiptRepeatsRunReport(subject: ReceiptSubject): boolean {
  return subject.aRunReports && sameLogin(subject.actor, subject.requester);
}
