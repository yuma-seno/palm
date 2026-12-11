/**
 * work-tree.ts — read the work tree out of GitHub, so `domain/work/work-tree.ts` can do
 * arithmetic on it.
 *
 * ## Why a walk rather than one query
 *
 * There is no single query for "everything under #803", so the tree is found by
 * descending one level at a time. The trees this builds are shallow — an issue, its
 * sub-issues, their pull requests.
 *
 * ## One source per kind of edge, and why they differ
 *
 * A sub-issue comes from GitHub's own link, which is the only record of that edge —
 * `create_sub_issue` fails rather than leave one unmade. It also covers what no agent
 * made: an issue a person opened, decomposed with the sub-issue control and closed is
 * a tree this would otherwise see as a single node, and closing it would leave its
 * children open. That argument is `issue-links.ts`'s.
 *
 * A pull request comes from its `atomaton:parent-issue` tag, because GitHub's own
 * PR-to-issue link does not survive here: GitHub drops that link once anything but
 * the pull request's own merge closes the issue, and this design does that twice —
 * a sub-issue's pull request merges into its PARENT's branch, so the auto-close
 * never fires, and the post-merge agent closes the sub-issue itself. The count that
 * measured the drop is `adapters/github/tags.ts`'s.
 *
 * ## The pull request search is a prefilter, never the answer
 *
 * GitHub tokenizes, so a query for `atomaton:parent-issue=5` also returns the pull
 * requests of #50. Every result is checked against the tag reader before it is
 * believed — the same trap `aggregate-sub-issues.ts` used to document, and the reason
 * it re-read the body it had just searched on.
 *
 * ## What a failed read means here
 *
 * A subtree that could not be read in full is reported as such rather than returned
 * short. The callers act on what they are given — a stop posts to every node, a close
 * closes every node — and a partial tree silently treated as whole is a close that
 * leaves work running with nobody told.
 */
import { gh, ghRead } from "./gh.ts";
import { commentOn, commentOnVerified } from "./comments.ts";
import { issueLinks } from "./issue-links.ts";
import { commentBodies, runInFlight } from "./thread.ts";
import { issueOutcome, pullRequestOutcome, saysOpen } from "./outcome.ts";
import {
  ENDED_TAG,
  PARENT_ISSUE_TAG,
  STOP_TAG,
  isQuotation,
  stopRequestTagsOnly,
  withLLMContext,
} from "./tags.ts";
import { requesterLookup } from "./notify.ts";
import { receiptRepeatsRunReport, sameLogin } from "../../domain/work/stop-receipt.ts";
import {
  closeReachedNotice,
  descendants,
  MAX_DEPTH,
  nodesToClose,
  nodesToStop,
  stopReachedNotice,
  subtree,
  type NodeState,
  type RunHolding,
  type WorkNode,
} from "../../domain/work/work-tree.ts";

interface Listed {
  number: number;
  body?: string;
  state?: string;
  labels?: ({ name?: string } | string)[];
}

/**
 * The listing, or null when it could not be read as one.
 *
 * Null rather than `[]`, because the two answers travel to the same place and mean
 * opposite things. `[]` is "this parent has no children of that kind"; an unreadable
 * listing is "nobody knows", and a stop that walks a tree built from the second
 * reaches whatever it happened to see and reports success.
 *
 * The failed CALL was already reported. This is the narrower case — `gh` exited zero
 * and handed back something that is not JSON — and it was the one that answered
 * "none".
 */
function parseListed(stdout: string): Listed[] | null {
  try {
    return JSON.parse(stdout || "[]") as Listed[];
  } catch {
    return null;
  }
}

/**
 * Whether a run is in flight on a node, from its thread.
 *
 * The `atomaton/in-progress` label used to answer this, and it is a cache written
 * late: the runner sets it after the job starts and clears it when the job ends, so a
 * run that died leaves it set and a run that has been asked for but not yet started
 * has none. The thread is the answer itself -- see `runInFlight`.
 *
 * A read that fails is a problem, not "nothing is running": a stop that read a failed
 * read as idle would leave a live run going, and a resume would start a second one.
 *
 * `merged` is passed straight through to `runInFlight`, and every caller in this file
 * knows it: whether the node merged is in the same response that named it. It is what
 * makes a MERGED pull request stop reading as a run in flight forever (#449) — see
 * `runInFlight` for why a merge's promise is not a run coming. Deliberately not "is
 * closed" folded in here: an issue closed by the run working it is still holding that
 * run, and a pull request closed unmerged can be reopened and dispatched.
 */
function runningOn(repo: string, number: number, merged: boolean): { running: boolean; problem?: string } {
  try {
    return { running: runInFlight(repo, number, { merged }) };
  } catch (e) {
    return { running: false, problem: `could not read the thread on #${number}: ${(e as Error).message}` };
  }
}

/** One node, read through the endpoint that answers for an issue and a pull request alike. */
function readNode(repo: string, number: number): { node?: WorkNode; problem?: string } {
  const { code, stdout, stderr } = ghRead("api", `repos/${repo}/issues/${number}`);
  if (code !== 0) {
    return { problem: `could not read #${number}: ${(stderr || stdout).trim().split("\n")[0] ?? ""}` };
  }
  let raw: {
    state?: string;
    state_reason?: string | null;
    body?: string;
    labels?: { name?: string }[];
    pull_request?: { merged_at?: string | null };
  };
  try {
    raw = JSON.parse(stdout) as typeof raw;
  } catch {
    return { problem: `the response for #${number} was not JSON` };
  }

  const isPr = raw.pull_request !== undefined;
  if (raw.state !== "open" && raw.state !== "closed") {
    return { problem: `#${number} reported an unrecognised state ${JSON.stringify(raw.state ?? null)}` };
  }
  const state: NodeState =
    raw.state === "open"
      ? "open"
      : isPr
        ? pullRequestOutcome(Boolean(raw.pull_request?.merged_at))
        : issueOutcome(raw.state_reason);

  const merged = isPr && raw.state !== "open" && Boolean(raw.pull_request?.merged_at);
  const { running, problem } = runningOn(repo, number, merged);
  if (problem) return { problem };

  return {
    node: {
      number,
      kind: isPr ? "pr" : "issue",
      state,
      // A pull request's parent is its `atomaton:parent-issue` tag; an issue's is
      // GitHub's own sub-issue link, read by the caller that walks downward. This
      // used to be `PARENT_TAG.read(body) ?? PARENT_ISSUE_TAG.read(body)` — two
      // spellings tried in turn, three lines after `isPr` had already settled which
      // one this is, so an issue carrying a pull request's tag was accepted without
      // a word. The body is GitHub's, so the tag is read out of its prose: a sample
      // of the tag in a fenced block is not a parent (#304).
      parent: isPr ? PARENT_ISSUE_TAG.readProse(raw.body ?? "") : undefined,
      running,
    },
  };
}

/**
 * The issues filed under `parent`, and the pull requests opened for it.
 *
 * The issues come from GitHub's own sub-issue links, through `issueLinks`, which is
 * the single record of that edge — see `adapters/github/parent-issue.ts`. There used to be a
 * search for `atomaton:parent=N in:body` beside it and a union afterwards, because
 * `addSubIssue` was best-effort and a sub-issue could carry the tag and no link. It
 * is not best-effort any more: `create_sub_issue` fails if the link cannot be made, so
 * the link is what there is.
 *
 * Pull requests still come from their own tag. GitHub's PR-to-issue link is not
 * usable here and the reason is measured rather than assumed: of nine pull requests
 * this repository tagged, two carried a `closingIssuesReferences` entry. GitHub drops
 * the link once something other than that pull request's merge closes the issue, and
 * two things in this design do exactly that — a sub-issue's pull request merges into
 * its PARENT's branch rather than the default one, so the auto-close never fires, and
 * the post-merge agent closes the sub-issue itself. See `adapters/github/tags.ts`.
 */
function readChildren(repo: string, parent: number): { nodes: WorkNode[]; problems: string[] } {
  const nodes: WorkNode[] = [];
  const problems: string[] = [];

  const prs = ghRead(
    "pr", "list", "--repo", repo, "--state", "all", "--limit", "200",
    "--search", `${PARENT_ISSUE_TAG.search(parent)} in:body`,
    "--json", "number,body,state,labels",
  );
  if (prs.code !== 0) problems.push(`could not list the pull requests for #${parent}`);
  const listedPrs = parseListed(prs.stdout);
  if (listedPrs === null) problems.push(`the pull request listing for #${parent} was not readable`);
  for (const found of listedPrs ?? []) {
    // `proseOnly` here is also what keeps the search above honest: search matches the
    // tag text inside a fence too, and the read is the confirmation that a listed body
    // actually carries the link (#304).
    if (PARENT_ISSUE_TAG.readProse(found.body ?? "") !== parent) continue;
    // Whether it merged is `gh`'s own word on this row, so the thread read can be told
    // the one fact that makes its promise meaningless (#449).
    const merged = !saysOpen(found.state) && found.state === "MERGED";
    const { running, problem } = runningOn(repo, found.number, merged);
    if (problem) {
      problems.push(problem);
      continue;
    }
    nodes.push({
      number: found.number,
      kind: "pr",
      // `gh` says outright whether it merged, so the outcome needs nothing else.
      state: saysOpen(found.state) ? "open" : pullRequestOutcome(found.state === "MERGED"),
      parent,
      running,
    });
  }

  // The sub-issues, and the pull requests GitHub itself knows about. `issueLinks`'s
  // docstring is the argument for asking it: "the relationships have to survive an
  // issue a person opened, decomposed and closed without an agent ever touching it,
  // and markers only exist where an agent has been."
  //
  // A pull request GitHub knows about and the tag search above missed still does —
  // rare by construction, since it is one no agent opened.
  const links = issueLinks(repo, parent);
  if (links.unavailable) {
    problems.push(`could not read GitHub's own links for #${parent}: ${links.unavailable}`);
  }
  const already = new Set(nodes.map((node) => node.number));
  for (const child of links.children) {
    if (already.has(child.number)) continue;
    // An issue, so nothing about it can be "merged": closing is how a run finishes,
    // and the run working a closed issue is still in flight. See `runInFlight`.
    const { running, problem } = runningOn(repo, child.number, false);
    if (problem) {
      problems.push(problem);
      continue;
    }
    already.add(child.number);
    nodes.push({
      number: child.number,
      kind: "issue",
      // Already the tree.s vocabulary: `issue-links.ts` reads GitHub.s reason and
      // answers in it, so there is nothing left here to decide.
      state: child.state,
      parent,
      running,
    });
  }
  for (const linked of links.pullRequests) {
    if (already.has(linked.number)) continue;
    const { node, problem } = readNode(repo, linked.number);
    if (!node) {
      problems.push(problem ?? `could not read #${linked.number}`);
      continue;
    }
    already.add(linked.number);
    nodes.push({ ...node, parent });
  }

  return { nodes, problems };
}

/**
 * `root` and everything under it.
 *
 * `problems` is not decoration: a caller that closes a subtree has to know whether the
 * subtree it is closing is the whole one.
 */
export function readWorkTree(repo: string, root: number): { nodes: WorkNode[]; problems: string[] } {
  const { node, problem } = readNode(repo, root);
  if (!node) return { nodes: [], problems: [problem ?? `could not read #${root}`] };

  const nodes: WorkNode[] = [node];
  const problems: string[] = [];
  const seen = new Set<number>([root]);
  let frontier = [root];

  for (let depth = 0; depth < MAX_DEPTH && frontier.length > 0; depth += 1) {
    const next: number[] = [];
    for (const parent of frontier) {
      const found = readChildren(repo, parent);
      problems.push(...found.problems);
      for (const child of found.nodes) {
        if (seen.has(child.number)) continue;
        seen.add(child.number);
        nodes.push(child);
        // A merged pull request is a leaf that has left the tree, and nothing is ever
        // filed under one, so it is not descended into.
        if (child.kind === "issue") next.push(child.number);
      }
    }
    frontier = next;
  }

  return { nodes, problems };
}

/**
 * How the last run on `number` ended, or that the thread could not be read at all.
 *
 * Three answers, and they used to be two. `undefined` meant both "nothing on this
 * thread says" — an issue whose runs all predate `ENDED_TAG`, or one that never ran —
 * and "the read failed". `/resume` folded the second into the first: a node whose thread
 * could not be read was reported as not interrupted, on the strength of a read that never
 * happened (#1047). A union rather than an `undefined` with a flag beside it, so a caller
 * cannot reach the ending without having answered whether there is one to read.
 */
export type LastEnding =
  /** The thread was read: `ending` is the newest verb, or `undefined` when nothing says. */
  | { readonly readable: true; readonly ending: string | undefined }
  /** The thread was not read, so nothing follows about how the last run on it ended. */
  | { readonly readable: false; readonly problem: string };

/**
 * How the last run on `number` ended, from the most recent result comment that says.
 *
 * Read newest first, and `ending: undefined` when the thread was read and nothing says.
 * `/resume` treats that as "nothing interrupted here", which is the answer that starts no
 * work it was not asked for; a thread that could not be read is not that answer, and
 * comes back as itself.
 *
 * The bodies are read as one JSON array rather than flattened into lines, because the
 * reader must know where a body ENDS: the notice quoting a removed comment carries
 * that comment verbatim, and an `atomaton:ended` tag inside it is the DELETED author's
 * words -- a subtree resume reading it would treat the quoted ending as the node's own.
 * See `isQuotation`.
 *
 * With `--paginate`, `gh` writes one JSON document per page to the same stream, and
 * the splitting of those pages is `thread.ts`'s `listComments` — the one reader of
 * "every comment on this node" (it used to be nine). A thread past 100 comments must
 * still name its ending. The reader throws on a failed read and this function answers
 * it as itself: that policy is this function's, the I/O is the reader's.
 */
export function lastEnding(repo: string, number: number): LastEnding {
  let bodies: string[];
  try {
    bodies = commentBodies(repo, number);
  } catch (e) {
    return { readable: false, problem: `could not read the thread on #${number}: ${(e as Error).message}` };
  }
  for (let i = bodies.length - 1; i >= 0; i -= 1) {
    const body = bodies[i] ?? "";
    if (isQuotation(body)) continue;
    // `readProse`: a person quoting `atomaton:ended` in a fenced sample is writing
    // about endings, not ending anything (#304).
    const ended = ENDED_TAG.readProse(body);
    if (ended) return { readable: true, ending: ended.verb };
  }
  return { readable: true, ending: undefined };
}

/**
 * What became of a node's person-facing receipt.
 *
 * Four answers, because a caller acts differently on each and two of them used to be one
 * boolean. A receipt left off on purpose is not a post that failed — a caller reading it
 * as one fails the step on a stop that landed everywhere it was aimed. And a post that
 * answered with a comment id is not "nothing was posted": which of the two it was decides
 * whether the thread still needs to be told what became of the write the receipt promised.
 */
export type ReceiptOutcome =
  /** The receipt — the comment a person reads — was posted, and read back as written. */
  | "posted"
  /** Left off on purpose: its reader is the person who acted, and a run will report to them. */
  | "suppressed"
  /**
   * The post answered with a comment id, and the body did not read back as it was written.
   *
   * It may be on the thread; this cannot say. What it can say is that the receipt's own
   * words ("the removal follows this") are on the thread if it is, so a caller that acts on
   * this failure has a claim to correct. `failed` has none: nothing was written.
   */
  | "unverified"
  /** Nothing reached the thread: the post itself failed. */
  | "failed";

/**
 * What a subtree-wide stop or close actually achieved, in the words its receipt uses.
 *
 * A receipt that names work a stop reached, or work a close closed, is a claim about
 * writes that had not happened when the receipt was written. The adapter posts the
 * subtree first and composes the receipt from this, so every past tense on the thread is
 * one it saw the answer for — and a node it could not reach is named as unreached rather
 * than dropped, because a stop that silently covered less than it said is the failure
 * this exists for.
 */
export interface SubtreePropagation {
  /** Descendants a stop request was posted on. */
  reached: number[];
  /** Descendants whose stop request could not be posted. */
  unreached: number[];
  /** Nodes under the root a close closed. Only the close path fills this. */
  closed: number[];
  /** Open nodes the close could not close. Only the close path fills this. */
  unclosed: number[];
}

/**
 * What is true when the root's receipt is written: the writes' own answers, and the run
 * read taken at the write (#1051).
 *
 * Every past tense on the thread is one the writes answered, and the holding is the read
 * this call made seconds before the comment went out — never the tree walk's `running`,
 * which counts a request no run has picked up yet and is a claim this cannot keep.
 */
export type ReceiptFacts = SubtreePropagation & { readonly holding: RunHolding };

/**
 * What a subtree-wide stop posts on the node the person named.
 *
 * The receipt is what a reader needs; the tag is what a running job needs. They are not
 * always the same comment — see `domain/work/stop-receipt.ts` for when the prose is left
 * off and the tag is not — and the adapter, not the caller, is what knows which nodes
 * are watching for one.
 */
export interface SubtreeStopRequest {
  /**
   * The root's comment, built from what the writes achieved and the run read.
   *
   * A function rather than a string, and that is the fix for the receipt that was written
   * before its own subjects: "it also reached #12" was composed from the tree the stop
   * was ABOUT to walk, so a descendant whose post failed was still named as reached, and
   * the only trace was a warning in the job log. The adapter has the answers by the time
   * it asks for the body.
   */
  receipt: (facts: ReceiptFacts) => string;
  /** The login whose action this is. "" suppresses nothing, and resolves nobody. */
  actor: string;
  /**
   * Whether the ROOT's receipt says nothing the run's own report will not.
   *
   * True for a receipt that only tells the person their action arrived. False for a
   * `/stop` that also carried other commands: the removed comment's text and the list
   * of commands nobody acted on are preserved on that receipt and exist nowhere else,
   * so it is posted whoever reads it. Descendants are unaffected either way — their
   * notice is one line about the stop reaching them, and its run says the rest.
   *
   * A receipt that DOES carry something no run will report — a descendant a stop could
   * not reach, a node a close could not close, a run whose holding nobody could read —
   * is posted whatever this says: the caller is describing its prose, and the facts have
   * the last word on its content.
   */
  rootReceiptOnlyRepeats?: boolean;
  /**
   * Whether a run holds the root, asked by this call when the comment is about to be
   * written (#1051).
   *
   * Required rather than defaulted to the tree walk's answer: a default would put the
   * stale read silently back in place for the next caller, and the walk's `running` is
   * not this question — it also counts a request no run has picked up yet.
   */
  runHoldingRoot: () => RunHolding;
}

/** What a subtree-wide stop did, in the words its caller reports with. */
export interface SubtreeStop {
  /** The nodes a stop request was posted on, the root included when a run holds it. */
  stopped: number[];
  /**
   * The nodes whose receipt was left off, because the person who acted is the one the
   * run's report will mention. The stop tag still went out wherever a run was watching.
   */
  suppressed: number[];
  /**
   * What became of the root's comment: the receipt, the stop request on its own, or
   * nothing when a suppressed receipt had no run there to carry a tag to.
   *
   * Its own field rather than a `rootNotified` boolean, because callers used to decide
   * a failure by looking for the root's number in the problem strings — which matched
   * a problem ABOUT the root as readily as a failure to reach it — and then by whether
   * anything at all was posted, which a deliberate silence fails too.
   */
  root: ReceiptOutcome;
  /** Anything that could not be read or written. A partial answer says so. */
  problems: string[];
}

/** What a subtree-wide close did. */
export interface SubtreeClose extends SubtreeStop {
  /** The nodes that were closed, the root excluded — GitHub closed that one already. */
  closed: number[];
}

/**
 * Ask every running node under `root` to stop, post the root's comment, and — for the
 * close path — close what the stop covered.
 *
 * Two orders matter here, and both are the opposite of what they were:
 *
 *   - the descendants first, the root's receipt last. The receipt says what the stop
 *     reached and what a close closed, and neither is known before the writes have
 *     answered. The root's own tag is a second or two later than it used to be; a
 *     receipt that names work it never reached is wrong for as long as the thread lives.
 *   - the CLOSES after every stop request. A run about to be closed out from under is
 *     told before it is, and a notification posted after the close would reach a run
 *     that had already lost the node it was working on.
 *
 * The root's comment is posted through `commentOnVerified`, because it is the write that
 * gates another one: `request-stop.ts` deletes the person's `/stop` only once that
 * receipt has been read back (for the text it preserves) and that read-back is what the
 * caller's fatal check reads.
 *
 * Shared by stop and close, which differ in the notice a descendant reads and in whether
 * the descendants are closed — not in who they tell, or in how they decide whether to.
 */
function across(args: {
  repo: string;
  root: number;
  /** The subtree, root included. */
  all: readonly WorkNode[];
  request: SubtreeStopRequest;
  /** What a reached descendant reads: `stopReachedNotice` or `closeReachedNotice`. */
  reached: (root: number) => string;
  /** Close the open descendants, after every stop request has gone out. */
  closes: boolean;
  problems: string[];
}): SubtreeClose {
  const { repo, root, all, request, problems } = args;
  const stopped: number[] = [];
  const suppressed: number[] = [];
  const propagation: SubtreePropagation = { reached: [], unreached: [], closed: [], unclosed: [] };
  const requester = requesterLookup(repo, request.actor);

  // Whether a run the root's receipt speaks for will report to the person the receipt
  // would. Only then is the receipt the second telling of one fact. Asked of the tree
  // first, so a subtree with no run left in it costs no lookup at all.
  const anyRunning = all.some((node) => node.running);
  const rootRequester = anyRunning ? requester(root) : "";
  const rootRepeats =
    request.rootReceiptOnlyRepeats !== false &&
    receiptRepeatsRunReport({
      actor: request.actor,
      requester: rootRequester,
      aRunReports:
        rootRequester !== "" &&
        all.some((node) => node.running && sameLogin(rootRequester, requester(node.number))),
    });

  for (const node of nodesToStop(descendants(all, root))) {
    const quiet =
      receiptRepeatsRunReport({
        actor: request.actor,
        requester: requester(node.number),
        aRunReports: true,
      });
    const body = quiet
      ? stopRequestTagsOnly()
      : withLLMContext("exclude", [STOP_TAG.write("requested"), args.reached(root)].join("\n"));
    if (commentOn(repo, node.number, body)) {
      stopped.push(node.number);
      propagation.reached.push(node.number);
      if (quiet) suppressed.push(node.number);
    } else {
      propagation.unreached.push(node.number);
      problems.push(`could not post the stop request on #${node.number}`);
    }
  }

  if (args.closes) {
    for (const node of nodesToClose(descendants(all, root))) {
      // A pull request is closed through its own command; `gh issue close` refuses one.
      const closeIt = node.kind === "pr"
        ? gh("pr", "close", String(node.number), "--repo", repo)
        : gh("issue", "close", String(node.number), "--repo", repo);
      if (closeIt.code === 0) propagation.closed.push(node.number);
      else {
        propagation.unclosed.push(node.number);
        problems.push(`could not close #${node.number}`);
      }
    }
  }

  // The receipt, or the stop request on its own when the receipt would only repeat the
  // run's report — the tags, and the one line that keeps the comment from reading as
  // blank. With no run on the root there is no tag to carry, and nothing is posted
  // there: a comment carrying no stop would notify the very person the suppression
  // spares, and a stop on a node nobody is watching requests nothing.
  //
  // Suppression is a claim about the receipt's CONTENT — that it says nothing the run's
  // report will not — and it stopped being true the moment the receipt started carrying
  // what the writes answered. A node a stop could not reach, or one a close could not
  // close, is a fact no run will report, because no run there was told; dropping the
  // receipt over it is how those failures got as far as a job log and no further. The
  // same holds for a holding nobody could read: the receipt's whole point then is the
  // sentence that says so (#1051), and no run will say it.
  //
  // The holding is read here, at the write, and not taken from the walk above: the walk
  // read the tree seconds ago, and the sentence is about now (#1051).
  const holding = request.runHoldingRoot();
  const unreported =
    propagation.unreached.length > 0 || propagation.unclosed.length > 0 || holding === "unknown";
  const receiptLeftOff = rootRepeats && !unreported;
  const rootBody = receiptLeftOff
    ? holding !== "idle"
      ? stopRequestTagsOnly()
      : ""
    : request.receipt({ holding, ...propagation });
  let rootOutcome: ReceiptOutcome;
  if (rootBody === "") {
    suppressed.push(root);
    rootOutcome = "suppressed";
  } else {
    const posted = commentOnVerified(repo, root, rootBody);
    if (!posted.ok) {
      problems.push(
        posted.id === null
          ? `could not post the stop request on #${root}`
          : `the stop request on #${root} did not read back as it was written`,
      );
      rootOutcome = posted.id === null ? "failed" : "unverified";
    } else {
      if (receiptLeftOff) suppressed.push(root);
      if (holding !== "idle") stopped.push(root);
      rootOutcome = receiptLeftOff ? "suppressed" : "posted";
    }
  }

  return { stopped, suppressed, root: rootOutcome, problems, closed: propagation.closed };
}

/**
 * Ask every run in `root`'s subtree to stop, and leave the receipt where the person
 * will look.
 *
 * The root's comment is posted whether or not a run holds it: it is the answer to what
 * the person did, and a parent whose chain runs on its children has no run of its own
 * to speak for it — unless the person who acted is the one a run's own report will
 * reach, in which case the stop goes out there without the receipt around it.
 *
 * Descendants are told where the stop came from. Nobody typed anything on them, and an
 * unexplained stop on an issue somebody is watching reads as a malfunction.
 */
export function requestStopAcross(repo: string, root: number, request: SubtreeStopRequest): SubtreeStop {
  const { nodes, problems } = readWorkTree(repo, root);
  return across({
    repo,
    root,
    all: subtree(nodes, root),
    request,
    reached: stopReachedNotice,
    closes: false,
    problems,
  });
}

/**
 * Close everything under `root`, having asked every run in it to stop.
 *
 * The root itself is not closed here: this runs on the `issues: closed` event, so it
 * is already closed by the time anything below happens. Stopping comes first, so a run
 * that is about to be closed out from under is told before it is.
 */
export function closeSubtreeUnder(repo: string, root: number, request: SubtreeStopRequest): SubtreeClose {
  const { nodes, problems } = readWorkTree(repo, root);
  return across({
    repo,
    root,
    all: subtree(nodes, root),
    request,
    reached: closeReachedNotice,
    closes: true,
    problems,
  });
}
