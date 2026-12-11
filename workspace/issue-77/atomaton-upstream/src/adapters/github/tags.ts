/**
 * tags.ts — canonical encode/decode for every `<!-- atomaton:xxx=... -->`
 * HTML-comment marker Atomaton embeds in issue/PR bodies and comments to carry
 * state across otherwise-stateless GitHub Actions workflow runs.
 *
 * This is the ONE place each tag's
 * wire format is defined; every reader/writer imports from here instead of
 * re-deriving its own regex.
 */
import { AGENT_NAME_PATTERN } from "../../domain/work/agent-name.ts";
import type { WrappedUpHandover } from "../../domain/work/handover.ts";
import { LOGIN_PATTERN } from "../../domain/work/mention.ts";
import { fenceSegments } from "../../shared/fence.ts";

/**
 * The prefix every tag carries, written once.
 *
 * It was written twice -- once in the regex and once in the renderer -- and the
 * two agreed, so a rename that moved every literal `atoma:<key>` in the codebase
 * left both of these behind: `atoma:${key}` has a `$` after the colon, not a
 * letter, so a pattern written for the literals could not see them. The readers
 * then expected one prefix and the writer produced the other.
 */
const TAG_PREFIX = `atomaton:`;

export interface AtomatonTag<T> {
  /**
   * The tag's name with the prefix but no value or wrapper, e.g. `atomaton:dispatch`.
   *
   * A workflow `if:` that only asks whether a comment carries the tag cannot call
   * `has` — it is a GitHub expression, not TypeScript — so it writes
   * `contains(body, 'atomaton:dispatch')` by hand. That literal is the one place a
   * rename of the key would not follow, so the workflow builds it from here.
   */
  readonly marker: string;
  /** Render this tag's HTML-comment form, ready to prepend/embed in a body or comment. */
  write(value: T): string;
  /**
   * Extract this tag's value from anywhere in `text`, or undefined if absent.
   *
   * Raw: it sees a tag inside a fenced code block as readily as one in prose. Right
   * for text this machinery assembled itself — a string `write` just built, a test
   * fixture — and wrong for anything GitHub handed over, where the fence makes the
   * tag a sample rather than a record. Those go through `readProse`.
   */
  read(text: string): T | undefined;
  /**
   * Extract this tag's value from a GitHub body or comment, or undefined if absent.
   *
   * The ONE way a tag is read out of text GitHub wrote back: through `proseOnly`
   * first, so a tag inside a fenced code block is not read. The machinery writes
   * tags in prose — every `write` call site prepends one to a body or comment — so
   * nothing it wrote is lost, and a person quoting the format in a fence (this
   * issue tracker does it constantly) is not taken for the machinery speaking (#304).
   */
  readProse(text: string): T | undefined;
  /** True if `text` contains this tag at all, regardless of its value. */
  has(text: string): boolean;
  /** True if a GitHub body or comment carries this tag at all, outside fenced code. See `readProse`. */
  hasProse(text: string): boolean;
  /**
   * What to put in a GitHub search to find bodies carrying this tag with this value.
   *
   * The tag's own text without the comment wrapper, because GitHub's search does not
   * match `<!-- ... -->` — measured: a tree walk searching for `write()`'s output found
   * none of its children, on a repository where every one of them carried the tag.
   *
   * Never the predicate. GitHub tokenizes, so a search for `atomaton:parent-issue=5`
   * also returns the pull requests of #50; every hit is confirmed with `read`
   * afterwards.
   */
  search(value: T): string;
}

/**
 * The wire form of every tag defined below, collected as each one is made.
 *
 * `withoutTags` reads this rather than a second list, so a tag added later is
 * stripped from the moment it exists. A list written by hand would be the same
 * fact in two places, and the half that falls behind is the half that leaks.
 */
const EVERY_TAG_PATTERN: string[] = [];

function makeTag<T>(key: string, valuePattern: string, parse: (raw: string) => T, render: (value: T) => string): AtomatonTag<T> {
  const pattern = `<!--\\s*${TAG_PREFIX}${key}=(?:${valuePattern})\\s*-->`;
  EVERY_TAG_PATTERN.push(pattern);
  const re = new RegExp(`<!--\\s*${TAG_PREFIX}${key}=(${valuePattern})\\s*-->`);
  const read = (text: string): T | undefined => {
    const m = re.exec(text);
    return m ? parse(m[1]!) : undefined;
  };
  return {
    marker: `${TAG_PREFIX}${key}`,
    write: (value) => `<!-- ${TAG_PREFIX}${key}=${render(value)} -->`,
    read,
    readProse: (text) => read(proseOnly(text)),
    has: (text) => re.test(text),
    hasProse: (text) => re.test(proseOnly(text)),
    search: (value) => `${TAG_PREFIX}${key}=${render(value)}`,
  };
}

/** Numeric-valued tag, e.g. `atomaton:foo=42`. */
function numericTag(key: string): AtomatonTag<number> {
  return makeTag(key, "\\d+", Number, String);
}

/** String-valued tag, e.g. `atomaton:foo=bar-baz`. */
function stringTag(key: string, valuePattern: string): AtomatonTag<string> {
  return makeTag(key, valuePattern, (raw) => raw, (value) => value);
}

/**
 * A tag whose value is several named fields on one line, e.g.
 * `atomaton:ended=done answers=12 run=34`.
 *
 * The wire form is still one comment line and still registered in
 * `EVERY_TAG_PATTERN`, so `withoutTags` strips it like any other tag; what the
 * compound maker adds is that the fields are parsed and rendered as one record,
 * because the turn-identity tags (#285) carry an ask id and a run id TOGETHER —
 * a reader that got them from two tags could not tell which run a lone ask
 * belonged to, which is the ambiguity this identity exists to end.
 *
 * `parse` receives the full match so it can re-read the value string field by
 * field; returning `undefined` makes the comment unreadable, which for these tags
 * is the honest answer — an ending whose ask and run are not both on it is not an
 * ending this machinery can reason about.
 */
function makeCompoundTag<T>(
  key: string,
  valuePattern: string,
  parse: (match: RegExpExecArray) => T | undefined,
  render: (value: T) => string,
  searchValue: (value: T) => string,
): AtomatonTag<T> {
  const pattern = `<!--\\s*${TAG_PREFIX}${key}=(?:${valuePattern})\\s*-->`;
  EVERY_TAG_PATTERN.push(pattern);
  // The whole value is NOT captured — the value pattern's own groups are the fields,
  // and a wrapping capture would shift every one of them by one. `parse` reads the
  // field groups straight off the match.
  const re = new RegExp(`<!--\\s*${TAG_PREFIX}${key}=(?:${valuePattern})\\s*-->`);
  const read = (text: string): T | undefined => {
    const m = re.exec(text);
    return m ? parse(m) : undefined;
  };
  return {
    marker: `${TAG_PREFIX}${key}`,
    write: (value) => `<!-- ${TAG_PREFIX}${key}=${render(value)} -->`,
    read,
    readProse: (text) => read(proseOnly(text)),
    has: (text) => re.test(text),
    hasProse: (text) => re.test(proseOnly(text)),
    search: searchValue,
  };
}

/**
 * A human asked the run on this issue/PR to stop.
 *
 * Written by `request-stop.ts` on the comment it posts, and polled for by the running
 * job itself -- which is the whole reason it is a comment and not a label or a file.
 * Nothing outside a job can reach into that job's filesystem, so the signal has to be
 * somewhere both sides can see, and a comment is also the record of who asked and
 * when.
 *
 * The reader must ignore requests older than its own run. A stop from last week is
 * not a stop of this run, and a job that read one would refuse to start work.
 */
export const STOP_TAG = stringTag("stop", "requested");

/**
 * How a run ended, written on its own result comment — with what the run was
 * answering and which run wrote it (#285).
 *
 * Asked by `/resume` over a work tree: "which nodes under this one were stopped?" is
 * a question about the thread, and without this it could only be guessed from the
 * presence of a session — which almost every node that ever ran has. The thread
 * already carries `AGENT_TAG` for the same kind of question (`resolve-resume-agent.ts`
 * reads it to name the agent), so the ending goes beside it rather than into a store
 * that would have to be kept in sync.
 *
 * `stopped` is a person's stop or a closed issue's; `limit` is a spent iteration or
 * time budget; `done` is every ordinary ending. Only the first is resumed
 * automatically, because only it was interrupted rather than finished.
 *
 * `handoff` is the one ending that leaves the node with an agent rather than giving
 * it back, and it is what `domain/work/thread.ts` reads to answer "is a comment
 * arriving mid-turn". It is a fourth value rather than a second tag because it is the
 * same fact -- how this turn ended -- and a reader that wants only the three older
 * answers still gets them: `/resume` looks for `stopped` and nothing else.
 *
 * `waiting` is the same fact for the OTHER way a run leaves work behind: not the next
 * agent on this node (`handoff`), but a child started under it (`launch_sub_agent`,
 * `create_pr`). The run ends inside that call, so no result comment of the usual kind
 * follows -- this is how that ending reaches the thread. `thread.ts` reads it to keep
 * the node off the `asked` that started the run, which the aggregation gate would
 * otherwise read as a request nobody had taken up.
 *
 * `refused` is the ending a REFUSED dispatch writes (#194): a run ended `handoff`,
 * promising a successor, and the dispatch of that successor did not happen. The
 * promise is the only thing keeping the thread's newest word "a hand-off" -- the state
 * every reader after that treats as "a run is working or coming" -- so the refusal
 * writes the ending itself and gives the node back. Written by the dispatch step of
 * the run that made the promise, never by the run's own report: the report said
 * "handed off" and was true when it was written.
 *
 * ## `answers` and `run`
 *
 * The ending is an ANSWER: `answers` names the ask comment id it answers, and `run`
 * names the run that wrote it. Both are comparisons' inputs, not prose — the run
 * watch asks "does an ending with MY run id exist", and the thread fold asks "does
 * an ending answering THIS claim's ask exist", and neither can be answered from a
 * verb alone. `answers=0` means the run was answering no comment — the body of a
 * new issue is the ask there, and the body is not a comment — and matches no real
 * comment id, which is the honest encoding of "answered nothing".
 *
 * An ending without both fields does not parse, and a comment that does not parse as
 * an ending is not an ending: the machinery reads its own wire format strictly, so a
 * partially-written ending is silence rather than a half-truth.
 */
export const ENDED_TAG = makeCompoundTag<{ verb: string; answers: number; run: number }>(
  "ended",
  String.raw`(stopped|limit|done|handoff|waiting|refused) answers=(\d+) run=(\d+)`,
  (match) => {
    const verb = match[1];
    const answers = match[2];
    const run = match[3];
    if (verb === undefined || answers === undefined || run === undefined) return undefined;
    return { verb, answers: Number(answers), run: Number(run) };
  },
  ({ verb, answers, run }) => `${verb} answers=${answers} run=${run}`,
  ({ verb }) => `atomaton:ended=${verb}`,
);

/**
 * The claim of a turn: which run took up which ask, written when the run STARTS (#285).
 *
 * This is the identity the ending (`ENDED_TAG`) answers: `ask` is the comment id of
 * the ask the run took up — a person's command, a dispatch marker, or the ending
 * another run left as its directive — and `run` is the run id of the taker, the same
 * value the run watch receives as `github.event.workflow_run.id`, so "did THIS run
 * take a turn" and "does THIS run have an ending" are both reads of the thread and
 * never a guess from times or titles.
 *
 * The claim is written by the runner at start, so the window between a comment
 * landing and a run claiming it is visible as exactly that — unclaimed — rather
 * than being folded into "some run is working". Two runs reaching for one ask are
 * separated by the ids themselves: the claim comment with the smaller id holds the
 * turn, and the other run backs off. `ask=0` is never written — a run with no ask
 * comment (a new issue's body) mints one: it posts the dispatch marker its own
 * agent would have had and claims that, so every claim on the thread names a
 * comment a later ending can answer (#636).
 */
export const TOOK_TAG = makeCompoundTag<{ ask: number; run: number }>(
  "took",
  String.raw`(\d+) run=(\d+)`,
  (match) => {
    const ask = match[1];
    const run = match[2];
    if (ask === undefined || run === undefined) return undefined;
    return { ask: Number(ask), run: Number(run) };
  },
  ({ ask, run }) => `${ask} run=${run}`,
  ({ ask }) => `atomaton:took=${ask}`,
);

/**
 * A handover that never completed: the ask the machinery put down and the run that was
 * to claim it and did not (`domain/work/handover.ts`).
 *
 * Deliberately NOT an `atomaton:ended`. The turn's ending says how a TURN ended, and a
 * run that never claimed took none — writing `ended=done` for it said a turn had ended
 * under a run that took no turn, and the readers that fold endings agreed with that by
 * accident: `whoseTurn` read a return, `requestOutstanding` read a spent request,
 * `shapedThread.holder` read a person, all of it one fact (this run claimed nothing)
 * dressed as another (an agent finished). The label and the thread then told the same
 * story for the wrong reason.
 *
 * Unlike `refused` (#194), which is the machinery's word that a dispatch NEVER HAPPENED,
 * this records a dispatch that happened and a taker that died before completing it. Both
 * leave the node with a person; only this one leaves a run behind.
 *
 * `ask` and `run` together, the way `TOOK_TAG` carries them: the pair is what a reader
 * compares, and neither is prose. `ask=0` means the run had no ask it could name — a run
 * started by a new issue's body mints one only at claim (#636), which this run never
 * reached — and `0` matches no real comment id, the same honest encoding `answers=0`
 * uses. A record without both fields does not parse, and one that does not parse is not
 * a settlement.
 *
 * Written by the run that died before claiming, as its job comes down
 * (`report-pre-claim-failure.ts`), and read by every writer and reader that must not say
 * the same thing twice: `endingLeftBy` (the run watch's "this run already settled" gate),
 * `handoverOf` and the `handoverOfRun` beside it (the settlement itself — by ask, and, for
 * the `ask=0` record a body-started run posts, by the only key that record has),
 * `wrapUpHandover` (the writers' gate, through those two), and `TurnReaders.wrappedUp`
 * (the thread's event fold).
 */
export const HANDOVER_TAG = makeCompoundTag<WrappedUpHandover>(
  "handover",
  String.raw`(wrapped-up) ask=(\d+) run=(\d+)`,
  (match) => {
    const state = match[1];
    const ask = match[2];
    const run = match[3];
    if (state !== "wrapped-up" || ask === undefined || run === undefined) return undefined;
    return { state, ask: Number(ask), run: Number(run) };
  },
  ({ state, ask, run }) => `${state} ask=${ask} run=${run}`,
  ({ state }) => `atomaton:handover=${state}`,
);

/**
 * The record that a take-down CLOSED an ask because a newer claim replaced it (#827).
 *
 * `supersede` is the ask comment that came down, `by` is the ask of the claim that
 * replaced it, and `run` is that claim's run — the same identity `TOOK_TAG` carries,
 * so a reader can tell which run closed the older ask and which request it closed it
 * in favour of.
 *
 * ## Why this is a write, and why on the notice
 *
 * `took` and `answers` are the two records an ask's life used to leave; both are
 * written by the run that owned the ask. An ask a run never took up had no such
 * writer, so "a newer request took the turn" lived only in the read-time re-derivation
 * (`askStanding`'s `newer-ask`/`moved-past`) — and a re-derivation cannot tell the
 * next reader whether anything was ever done about it. The claim that supersedes an
 * older command is the moment something can be: the run taking the turn removes the
 * dead command and writes this tag on the notice that replaces it.
 *
 * The notice, not a comment of its own: the tag's job is to close an ask whose comment
 * is being deleted, so it is written only where the DELETE landed (`removed-comment.ts`
 * pairs the two). A tag on a notice about a comment still on the page would claim a
 * closing that did not happen, which is the divergence the pairing exists to prevent.
 *
 * Read by `askStanding`, which returns `superseded` for it — before the re-derivation,
 * because this is a record rather than a guess. It rides on a body that also carries
 * `QUOTES_TAG` (the preserved text of the removed command), so a reader collecting it
 * must do so before it skips quotations; the preserved text sits in a fence, so
 * `readProse` keeps a tag quoted inside it from counting.
 */
export const SUPERSEDE_TAG = makeCompoundTag<{ supersede: number; by: number; run: number }>(
  "supersede",
  String.raw`(\d+) by=(\d+) run=(\d+)`,
  (match) => {
    const supersede = match[1];
    const by = match[2];
    const run = match[3];
    if (supersede === undefined || by === undefined || run === undefined) return undefined;
    return { supersede: Number(supersede), by: Number(by), run: Number(run) };
  },
  ({ supersede, by, run }) => `${supersede} by=${by} run=${run}`,
  ({ supersede }) => `atomaton:supersede=${supersede}`,
);

// `PARENT_TAG` (`atomaton:parent`, sub-issue -> parent issue) was here. GitHub's own
// sub-issue link answers the same question and a person can change it, while this was
// written once at creation and never rewritten -- so re-parenting in the web UI left
// two answers in the system with nothing to say they differed. `adapters/github/parent-issue.ts`
// carries the argument.

/**
 * PR -> the issue it was created to deliver (set via `create_pr`).
 *
 * ## Why this one stays when the issue-to-issue tag went
 *
 * Not symmetry, and not habit: GitHub's own PR-to-issue link does not survive in this
 * design, and that was measured rather than assumed. Of the nine pull requests this
 * repository had tagged, SEVEN carried a correct `Closes #N` line and only TWO
 * appeared in `closingIssuesReferences`.
 *
 * GitHub drops the link once the issue is closed by anything other than that pull
 * request's merge, and two things here do exactly that:
 *
 *   - A sub-issue's pull request merges into its PARENT's branch, not the default
 *     one, so GitHub's auto-close never fires for it at all. That is the stacking
 *     design in `branch-placement.ts`, chosen so sub-issues can see each other's work.
 *   - After a merge, `dispatchPostMergeAgent` re-invokes the agent to confirm and
 *     close the sub-issue. By the time it does, the link is gone.
 *
 * So the edge exists and GitHub will not keep it. Making it keepable means giving up
 * stacking or giving up the post-merge confirmation, which is a larger question than
 * where a number is written down.
 */
export const PARENT_ISSUE_TAG = numericTag("parent-issue");
/** Who to `@mention` on completion/escalation. */
export const NOTIFY_TAG = stringTag("notify", LOGIN_PATTERN);
/** Which agent originally created a PR (for post-merge/rejection re-invocation). */
export const ORIGIN_AGENT_TAG = stringTag("origin-agent", AGENT_NAME_PATTERN);
/** Slash-command-equivalent dispatch marker on a bot-authored comment. */
export const DISPATCH_TAG = stringTag("dispatch", AGENT_NAME_PATTERN);
/** Tags a posted result comment with which agent generated it (used by reconcile-github-session.ts to exclude an agent's own past comments from its future shared context). */
export const AGENT_TAG = stringTag("agent", AGENT_NAME_PATTERN);
/**
 * The head commit an expiry notice was posted for (#961).
 *
 * The one identity the expiry's notice carries, so a later expiry of a different wait
 * on the SAME head can see that the person was already told and stand down — hisho PR
 * #52 posted five expiry notices on one pull request, two of them 28 seconds apart,
 * because each successive wait's expiry could only see its own ask. A push changes the
 * head, and a wait on the new head is a question the person has not been asked about:
 * the value is the SHA, so a notice for an older commit never stands a newer one down.
 */
export const EXPIRY_HEAD_TAG = stringTag("expiry-head", "[0-9a-f]{7,40}");

/**
 * Which head a validation's report comment was written for (#995).
 *
 * Validation reports on a pull request — the failure brief, and the notice that the tree
 * is waiting for its conflict markers to be resolved — and every one of them used to be
 * a new comment. A head is validated more than once (`create_pr`, `commit_and_push`, a
 * person's `/agent`, `check_merge_readiness`, a re-validation after a token blip), so one
 * head could carry the same failing brief several times over, and the marker notice —
 * which had no duplicate check at all — was re-posted in full on every re-validation of
 * an unresolved tree.
 *
 * The value is the head commit, which is the identity a report is about: what a reader
 * wants on the thread is the verdict on the commit the pull request carries now. A later
 * validation of the SAME head edits that one comment; a new head posts a new one, and the
 * old one stays as the record of what that commit was told.
 *
 * Read only on a comment the machinery wrote — a person quoting the tag in their own
 * comment is prose about the format, and editing their words is not this marker's to do.
 *
 * The value pattern is `EXPIRY_HEAD_TAG`'s rather than the full 40 hex: the two carry the
 * same thing, and a reader that silently stopped recognising its own report would re-post
 * it on every validation — the duplicate this tag exists to stop — with nothing to show
 * for it. The narrower form buys nothing, because the author check above is what keeps a
 * stray tag out.
 */
export const REPORT_HEAD_TAG = stringTag("report-head", "[0-9a-f]{7,40}");

/**
 * Whether the run that posted this comment changed anything.
 *
 * `yes` when it pushed a commit, opened a pull request or merged one; `no` when it
 * ran and left the repository as it found it. Read by `domain/work/progress.ts`, which
 * counts consecutive `no`s rather than keeping a counter -- see that file for why a
 * counter in the session could not work.
 */
export const CHANGED_TAG = stringTag("changed", "yes|no");
/** Marks a GitHub comment as human-visible operational audit only; excluded from future LLM context reconciliation. */
export const LLM_CONTEXT_TAG = stringTag("llm-context", "include|exclude");
/** Idempotency marker: atomaton dispatch was already triggered for a given closed sub-issue's completion (see adapters/aggregation.ts). Fresh tag with no pre-existing data, written as plain `N`. */
export const AGGREGATED_TAG = numericTag("aggregated");
/** Progress marker: which sub-issue's completion a progress comment reports on. Write-only (nothing parses it back); written as plain `N`. */
export const SUB_RESULT_TAG = numericTag("sub-result");

/**
 * The machinery holds this node's turn for a validation it started (#965).
 *
 * A validation runs on a pull request while nothing has claimed anything ON that pull
 * request: `create_pr` posts its `waiting` ending on the ISSUE, and the run it dispatches
 * claims that comment — so the pull request's own thread was empty for the whole check,
 * and a person's comment there was read as a person's turn and kept. A verdict then
 * landed minutes later on a thread that had moved under it.
 *
 * `atomaton:hold=validation` is the missing fact: the machinery has asked for a run here
 * and it has not taken the turn up yet. Read by `TurnReaders.isMachineryHold` — and read
 * NARROWLY, deliberately. It is not a dispatch marker and it names no agent, so the
 * questions a dispatch asks (`askSuperseded`'s run-coming branch, the outstanding-request
 * ordering check) do not see it, and a push ask keeps exactly the identity it had.
 *
 * Written by the three things that can start a validation:
 *
 *   - `commit_and_push`'s push comment, which is also the ask the re-validated run
 *     claims — the claim closes the hold the way a claim closes an ask, and the tag
 *     comes off if the dispatch it was posted for did not happen.
 *   - `create_pr`, on the pull request, AFTER the dispatch succeeded. Posted before, a
 *     refused dispatch would leave a hold nothing will ever take up, and the guard
 *     would remove every person's comment on that pull request for good.
 *   - `check_merge_readiness`, on the pull request, under the same rule: it starts a
 *     validation of its own for a required context nothing has written, and the window
 *     that opens is the same one. Its dispatch names no ask, so no run claims the marker
 *     — the verdict's take-down, or the dispatch's when the agent it named was not
 *     started (#1230), is the only end it has.
 *
 * The other end of its life is `validate-pull-request.ts`: a verdict that dispatches
 * nobody deletes the unclaimed hold markers, because nothing is coming to take them.
 */
export const HOLD_TAG = stringTag("hold", "validation");

/**
 * The notice saying a pull request edits `.github/workflows/`, and so that those edits
 * are not in effect yet (#896).
 *
 * A pull request's checks run the workflow definitions the BASE branch holds — that is
 * the whole reason the entry point is `pull_request_target` rather than `pull_request`
 * (`src/workflows/atomaton-pr-entry.wac.ts`). Somebody who fixed a workflow and saw the
 * same failure again has nothing on the page telling them which definitions ran, so
 * `adapters/actions/workflow-change-notice.ts` says it there.
 *
 * It doubles as the record that the notice was posted. A pull request enters validation
 * more than once — a push, a person's command, a re-validation after a token blip — and
 * each entrance is a separate process, so "has this been said" has to live somewhere
 * that outlasts one. A comment on the thread is the only such place. The MARKER is read
 * rather than the prose, so rewording the notice does not post a second copy.
 */
export const WORKFLOW_NOTICE_TAG = stringTag("workflow-notice", "posted");

/**
 * The notice saying a run's session could not be saved — so the store still holds
 * whatever an earlier run left there, and the next run here continues from that.
 *
 * The session store is the one place a run's own history lives, and a failed save used
 * to be a `::warning::` in a log nobody reads after the fact. The thread is what the
 * next run — and the person deciding whether to resume — actually reads, so the loss is
 * recorded there. `save-agent-session.ts` posts it and reads it back; the tag is what
 * that read-back looks for, and what tells a later reader this comment is the
 * machinery's record rather than a remark about one.
 */
export const SESSION_UNSAVED_TAG = stringTag("session", "unsaved");

/**
 * What the patrol did about a stranded turn, recorded on the node's thread.
 *
 * Two values, one record per act:
 *
 *   - `redispatched` — the patrol started the agent the thread was asking for, because
 *     nothing else was going to. Written after the dispatch, so a patrol that could not
 *     post it does not count an attempt it never made.
 *   - `escalated` — the patrol has stopped trying and told a person. It carries the
 *     notice itself, so the record and the sentence a person reads are one comment.
 *
 * ## Why the record is on the thread
 *
 * "How many times has the patrol already tried this" is a question that outlives one
 * run. Each pass of the patrol is its own process with no memory of the last, and a
 * counter in a session or an environment variable would be gone by the next pass — so
 * the thread is the only place it can live, the same reason `atomaton:workflow-notice`
 * doubles as its own receipt.
 *
 * The count is the RECORDS, not a number written on them: the argument in
 * `domain/work/progress.ts` is that a count nobody can recompute goes stale, and here the
 * comments are the count. A pass reads how many `redispatched` records stand since the
 * last thing that made progress — a person's comment, a claim, or an ending — because
 * that is what "the patrol keeps trying and nothing starts" means. Every re-dispatch
 * posts a fresh dispatch marker, which is a new ask rather than progress, so without a
 * reset point further up the record list the attempts would accumulate for the life of
 * the issue.
 *
 * ## Why it must not be a turn event
 *
 * The patrol's own comment sits in the thread it judges, so anything a reader takes for
 * a turn event would be the patrol answering its own question: a marker-shaped record
 * would be a new ask the next pass found stranded, and an ending-shaped one would move
 * the turn. `domain/work/thread.ts`'s `eventOf` folds exactly four shapes — a quoted
 * comment, an ending, a wrapped-up handover, and a request (a `/agent` line or a
 * dispatch marker) — so a tag-only record with no command line on it is not one. The
 * patrol's tests hold that, because the failure is silent: the patrol would re-dispatch
 * itself forever.
 */
export const PATROL_TAG = stringTag("patrol", "redispatched|escalated");

/** The two values [`PATROL_TAG`] carries, read by name where the patrol writes one. */
export const PATROL_REDISPATCHED = "redispatched";
export const PATROL_ESCALATED = "escalated";

/**
 * The machinery's notice that preserves a removed person's comment, and the id of the
 * comment it quotes.
 *
 * Written by the two notices that remove a person's comment. The mid-run guard
 * (`guard-comment-during-run.ts`) replaces a deleted comment with one that reads its body
 * back before the delete and folds it in inside a `<details>` block, so what somebody
 * spent time writing survives on the page. The stop receipt (`request-stop.ts`) does the
 * same with the rest of a comment that began with `/stop`. The value is the deleted
 * comment's id -- the record of what the notice is quoting, though the comment it names
 * is gone.
 *
 * Read by `adapters/github/thread.ts` when it builds a thread entry: a comment carrying
 * this tag is a QUOTATION of a person's words, and the fold must not take what is
 * inside it for the machinery speaking. See `domain/work/thread.ts`'s `quoted`, which
 * is what this tag becomes -- a `/agent` line in the quoted text must not name an agent
 * and a tag the quoted text carries must not end the turn, or the notice hands the
 * deleted comment back the power the guard removed it to take away.
 */
export const QUOTES_TAG = numericTag("quotes");

/**
 * Whether this body is the machinery's notice that preserves a removed person's
 * comment.
 *
 * The domain reads the same fact as `ThreadEntry.quoted`, through the one entry
 * builder (`adapters/github/thread.ts`'s `entryOf`). But agent routing is not decided
 * by the thread fold alone: several readers scan RAW comment bodies -- `mostRecentAgent`
 * for `/resume` and the aggregation gate, `lastEnding` for a subtree resume,
 * `stopRequested` for the stop poll, the CI-retry count and the no-progress count.
 * None of them builds an entry, so none of them can see `quoted` -- and the quoted
 * text is verbatim, so a `/agent` line or a tag inside it would be taken for this
 * repository's own speech, handing the deleted comment back the power the guard
 * removed it to take away. They ask the tag here instead.
 *
 * The tag is written only by the machinery -- the guard's notice and the stop receipt --
 * so on a raw body it marks a quotation. A person writing the same tag in their own text
 * is prose about the machinery, and their command was already acted on when the comment
 * was posted; a reader that steps over the body falls through to the record underneath
 * rather than losing anything that has not already been spent.
 *
 * Stepping over the WHOLE body is right for a reader asking whose words a tag is: the
 * quoted text is the deleted author's, and these notices write no such tag in their own
 * prose. It is wrong where the notice's own prose IS the signal -- a stop receipt quotes
 * the removed comment and carries the stop tag in its prose -- so `watch-for-stop.ts`
 * asks `proseOnly` instead (#297).
 *
 * Read raw rather than `hasProse`, deliberately (#304's boundary). The tag is written
 * only by the machinery, in prose, so the fence rule buys nothing on the notices -- and
 * the failure directions are not symmetric. A quotation notice whose tag line sat inside
 * a fence would stop being a quotation, and the deleted comment preserved inside it
 * would speak again: the exact power the guard removed it to take away. A person quoting
 * the tag in a fence of their own comment is skipped by these readers, which is the
 * safer loss -- one ask to re-post, not a deleted comment back in the machinery's mouth.
 */
export function isQuotation(body: string): boolean {
  return QUOTES_TAG.has(body);
}

/**
 * Whether a body is an agent's RESULT comment — the thing the no-progress count walks.
 *
 * `atomaton:agent` says which agent wrote a body, and that is no longer the same
 * question (#354). Since a turn comment that PARKS the node carries the tag too, the
 * tag alone no longer distinguishes the two shapes a reader here has to tell apart:
 *
 *   - a RESULT comment — the run ended and reported, which `post-result-comment` writes
 *     with `atomaton:changed` beside the tag, and which the tallies count
 *   - a `waiting` ending — the run ended inside a child-starting tool, so the node's
 *     turn is PARKED and its work is under it, not handed to the next agent on it
 *     (`domain/work/thread.ts`)
 *
 * The no-progress count asks which runs reported changing nothing. A parked turn is
 * not one of those: it is a decomposition progressing, and a long orchestration parks
 * once per batch. Counted as a run that changed nothing, a batch of parks would reach
 * the limit with an escalation about an agent loop that was not happening.
 *
 * A quotation is not a result comment either, for the reason `isQuotation` gives.
 *
 * ## The one `waiting` ending that is a result (#937)
 *
 * A turn that ends `awaiting-checks` holds the node for the checks its merge needed,
 * and its own result comment says `waiting` — the same word a park uses, because it is
 * the same fact for every other reader. Excluded here, it is a run the no-progress count never sees: a
 * wait that keeps re-arming itself would spin past the only ceiling the chain has. What tells the two apart is the writer, not a
 * second vocabulary: `post-result-comment` writes `atomaton:changed` beside the agent
 * tag and the park's turn comment does not.
 */
export function isResultComment(body: string): boolean {
  if (isQuotation(body)) return false;
  if (!AGENT_TAG.hasProse(body)) return false;
  const verb = ENDED_TAG.readProse(body)?.verb;
  // A `waiting` ending is a park on work under the node — unless `post-result-comment`
  // wrote it, which is the one writer that also writes `atomaton:changed` beside the
  // agent tag. That is the shape of a turn that ended holding the node for a check it
  // armed a wait for (#937), and it IS a result: the run reported, and the tallies that
  // bound a chain have to see it, or a wait nothing ends never reaches their ceiling.
  // The park's own comment carries no `changed` tag, so nothing #354 excluded changes.
  return verb !== "waiting" || CHANGED_TAG.hasProse(body);
}

/**
 * `body` with the tag saying how the model's next context should treat it, on its own line
 * above the body.
 *
 * Its own line above the body is the shape every writer of this tag uses, and composing it
 * here is what keeps the tag's spelling and its position from being re-decided at each of
 * them. The position is convention rather than contract: `readProse` finds the tag anywhere
 * in a body, so a reader would follow one that drifted — which is exactly why nothing should
 * be able to drift.
 *
 * For a body built as ONE string. A site that builds a LINES array some other code composes
 * with — `turn-comment.ts`'s `turnHeader`, and the notices that splice a conditional
 * `quotes` line under the first one — keeps `LLM_CONTEXT_TAG.write` as its first element:
 * the caller owns that list's length and order, and a whole-body helper cannot express it.
 */
export function withLLMContext(value: "include" | "exclude", body: string): string {
  return `${LLM_CONTEXT_TAG.write(value)}\n${body}`;
}

/**
 * The line a person reads under the stop tags.
 *
 * GitHub renders neither tag, so a body of tags alone reaches the page as a comment
 * somebody posted and left blank (#1110) — the same reason the claim marker carries
 * one (`claim-turn.ts`, #349). It is the sentence the full receipt opens with, spelled
 * once here so the two cannot drift; `request-stop.ts` reads it from here.
 */
export const STOP_REQUEST_NOTICE = "Atomaton: stop requested.";

/**
 * The stop request with no receipt around it: the tag a running job polls for, and the
 * one line that keeps the comment from reading as empty.
 *
 * The comment is the channel — a run learns of a stop only by polling its own thread
 * for `STOP_TAG` — so a receipt that would only repeat the run's own report still posts
 * this. What the suppression leaves off is the receipt's prose, not the comment: the
 * notification happens either way, and this line says only what the tag already says,
 * so it adds no news. `domain/work/stop-receipt.ts` decides when that happens.
 */
export function stopRequestTagsOnly(): string {
  return withLLMContext("exclude", [STOP_TAG.write("requested"), STOP_REQUEST_NOTICE].join("\n"));
}

// `readAnyParentTag` was here: `PARENT_TAG.read(text) ?? PARENT_ISSUE_TAG.read(text)`,
// for a walk that did not know whether it held an issue or a pull request. With one
// tag left there is nothing to choose between, and the one caller that walks upward
// asks GitHub which kind it is looking at -- see `adapters/github/notify.ts`.

/**
 * `text` with every Atomaton tag removed.
 *
 * These markers exist to carry state between workflow runs through GitHub, which
 * means they live in issue bodies, pull request bodies and comments -- exactly the
 * text that becomes an agent's context. Nothing removed them on the way in, so an
 * agent read its own delivery machinery's bookkeeping as part of the conversation:
 * who to mention, whether the last run changed anything, and -- the one that gives
 * the shape away -- `llm-context=exclude`, a note saying this must not reach the
 * model, reaching the model.
 *
 * A tag on a line of its own takes the whole line with it, line ending included.
 * `
` as well as `
`: the machinery writes its comments through `gh --body` and gets
 * `
`, but an issue or pull request body a person edited in the browser comes back
 * with `
`, and those are the bodies `parent`, `notify` and `origin-agent` live in.
 * Matching only `
` left a stray carriage return and a blank line at the top of exactly
 * the text a person had touched.
 *
 * A tag inside a line takes the spacing on its right, so removing it reads as removing
 * a word rather than leaving a gap where one was.
 *
 * The line ending may also arrive written rather than typed. A tool server hands a
 * pull request body back inside a JSON document, where the newline after a tag is
 * the two characters `\` and `n`; matching only a real one left those behind as
 * escapes, so the body read as starting with blank lines.
 *
 * Only a tag with a real value is removed. Prose about the tags -- an issue
 * discussing `<!-- atomaton:parent=N -->` -- does not match the value patterns and
 * survives, which is what keeps this from quietly editing a conversation about
 * itself.
 *
 * A fenced code block is left alone. A tag-shaped literal inside one is a code
 * sample -- the text is about the machinery, not the machinery speaking -- and the
 * same argument holds for a diff, where the literal is part of a change under
 * review. Stripping those made a reviewer read `commandsIn("")` where the
 * committed line was `commandsIn("<!-- atomaton:dispatch=reviewer -->")`: a diff
 * that was not the diff (#293). The machinery only writes tags in prose, so
 * nothing is lost by stepping over fences.
 */
export function withoutTags(text: string): string {
  return fenceSegments(text)
    .map((segment) => (segment.code ? segment.text : stripTags(segment.text)))
    .join("");
}

function stripTags(text: string): string {
  const tags = EVERY_TAG_PATTERN.join("|");
  const lineEnd = String.raw`(?:\r?\n|(?:\\r)?\\n)?`;
  return text.replace(new RegExp(String.raw`(?:^[ \t]*)?(?:${tags})[ \t]*${lineEnd}`, "gm"), "");
}

/**
 * `text` with every fenced code block blanked out, for the tag readers.
 *
 * `read` scans anywhere in its argument, so a fenced sample carrying
 * `<!-- atomaton:llm-context=exclude -->` would drop the comment that quotes it
 * from an agent's context, and one carrying `agent=engineer` would mark it as
 * that agent's own result. The readers ask this first and see only prose.
 */
export function proseOnly(text: string): string {
  return fenceSegments(text)
    .map((segment) => (segment.code ? "\n" : segment.text))
    .join("");
}
