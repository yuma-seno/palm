#!/usr/bin/env bun
/**
 * search.ts — finds the issues, and the code, that answer a question.
 *
 * Two stages, and the division of labour matters. BM25 casts a net over every
 * passage of every issue and comment; a cross encoder then reads the twenty
 * issues it caught and decides which of them actually answers what was asked.
 * The first stage is not semantic and does not need to be — its only job is to
 * avoid losing the answer before the second stage sees it.
 *
 * Measured over this repository, 181 issues and 22 questions phrased the way an
 * agent phrases them:
 *
 *   BM25 alone, recall@20 ......... 100%
 *   plus the cross encoder, top 1 .. 91%, top 3 100%
 *
 * A dense vector index alongside BM25 changed the final ranking on none of the
 * 22, which is why there is no embedding model here, no vector store, and
 * nothing to re-embed when an issue is edited. Enlarging the embedding model
 * 16-fold changed nothing either; enlarging the reranker moved top 1 from 27%
 * to 91%. The whole budget belongs to the second stage.
 *
 * Ask it a question, not a keyword. Phrasing the query as a sentence rather
 * than a title was worth more than every other change combined — recall at 5
 * went from 48% to 95% on the same index with the same models. Which is why the
 * tool description spends its length on how to phrase the question: the caller
 * writes the query, so the caller holds the largest lever on the result.
 *
 * The same reasoning makes the language of the query part of the contract. The
 * first stage matches character bigrams and nothing else, so a question asked
 * in a language the issues are not written in shares no bigrams with them and
 * scores near zero — the answer never reaches the cross encoder, which is
 * multilingual and would have recognised it. An agent reads English
 * instructions while this repository's issues are Japanese, so this is a live
 * hazard rather than a theoretical one, and the description says so outright.
 */
// `@huggingface/transformers` is NOT imported here. See `loadRerankerOnce`.
import { buildMcpTools, defineMcpTool, positiveInt, serveMcpServer, withoutBookkeeping, z } from "../../../adapters/mcp/mcp-tool.ts";
import { nodeNumber } from "../../../adapters/runner/run-node.ts";
import { report } from "../../../adapters/mcp/mcp-report.ts";
import { buildIndex, rankIssues, score, type Bm25Index, type Chunk } from "../../../shared/bm25.ts";
import { corpusFrom } from "../../../domain/machinery/code-corpus.ts";
import {
  CANDIDATES as CODE_CANDIDATES,
  documentFor as codeDocumentFor,
  passagesOf,
  queryCoverage,
  rankFiles,
  resultsOf,
  unknownNames,
  unknownNamesNotice,
  unreachableQueryReason,
  type CodePassage,
} from "../../../shared/code-search.ts";
import { getRerankerModel } from "../../../adapters/runner/config.ts";
import { MODEL_CACHE_DIR } from "../../../domain/machinery/model-cache.ts";
import { readFileSync } from "node:fs";
import { gitRun } from "../../../adapters/github/gh.ts";
import {
  INDEX_BRANCH,
  INDEX_PATH,
  INDEX_VERSION,
  fetchIssues,
  mergeIssues,
  newestTimestamp,
  sweepDue,
  sweepIssues,
  withDerived,
  type IndexedIssue,
  type IssueIndex,
} from "../../../adapters/github/issue-index.ts";
// Named for sessions because that is what the branch was built to hold, but
// both take a path and content and care about neither. The index is stored the
// same way for the same reason: a runner has no other durable storage between
// runs, and the push-retry loop already handles the races that sibling agents
// cause.
import { restoreFromBranch, saveAsOnlyCommit } from "../../../entrypoints/machinery/lib/atomaton-data.ts";
import { hardenCredentialHolder } from "../lib/harden.ts";

const REPO = process.env.GITHUB_REPOSITORY ?? "";

/** How many issues the cross encoder reads. Twenty held every answer in measurement. */
const CANDIDATES = 20;

/**
 * How many results a caller gets when it names no `limit`.
 *
 * Beside `CANDIDATES` and published in the description below from the same constants,
 * because the two numbers are the tool's whole contract for `limit`: they were typed
 * into that prose separately, and the promise there — "a larger number returns 20" —
 * was not what the schema did with one.
 */
const DEFAULT_LIMIT = 3;

/** How much of an issue the cross encoder is shown. Beyond this its input truncates anyway. */
const DOCUMENT_BUDGET = 1800;

/**
 * How much of the matched passage the caller is shown.
 *
 * Enough to tell whether it is worth opening, not enough to be a substitute for
 * opening it. The excerpt's job is to carry the reader to
 * `get_issue_comments`, not to replace it.
 */
const EXCERPT_BUDGET = 700;

const SEARCH_SCHEMA = z.object({
  query: z
    .string()
    .min(1)
    .describe(
      [
        "A whole question, in the language the issues are written in.",
        "",
        "Phrasing is the single biggest factor in whether the right issue comes back — a question found the answer twice as often as the keywords from the same question. Ask what you actually want to know, in one sentence, including the words you would use when explaining it to a person:",
        "",
        "  good: why does a branch get created at the first commit rather than up front",
        "  poor: branch creation",
        "",
        "  good: is it already known that the reviewer cannot approve its own pull request",
        "  poor: reviewer approve",
        "",
        "  good: has anyone tried using an embedding model for this search before",
        "  poor: embedding",
        "",
        "Write it in the language this repository's issues are written in, which is the language of the issue in front of you — not necessarily the language you are being instructed in. The first stage matches characters rather than meaning, so a question in the wrong language finds nothing at all.",
      ].join("\n"),
    ),
  limit: positiveInt(
    `How many issues to return. Defaults to ${DEFAULT_LIMIT}, which held the answer for every question measured. ` +
      `At most ${CANDIDATES}: the ranking pipeline considers that many candidates, so a larger \`limit\` is ` +
      "refused rather than quietly returning fewer.",
  )
    .max(CANDIDATES)
    .optional(),
});

function log(message: string): void {
  console.error(`[atomaton-search] ${message}`);
}

// On the trusted OS user: this process holds a credential, and the shell and every
// third-party server run as a different one, so neither can read its environment.
// Within this class it still makes itself unreadable to its peers and drops
// writable directories from its PATH. See `../lib/harden.ts` for what that closes,
// what it costs, and what it deliberately leaves open.
hardenCredentialHolder(log);

/**
 * The node this run sits on, which is never a useful search result.
 *
 * Its whole text is already in the prompt, so returning it spends a slot on
 * something the reader has in front of them. That would be a small waste if it
 * were occasional; measured, it took first place on all six searches of a run,
 * because the issue holding the question is by construction the best match for
 * that question. This is not something ranking can fix — the passage genuinely
 * is the most relevant one, and the cross encoder agreed with BM25 about it
 * every time. What disqualifies it is identity, not relevance, so it is removed
 * by identity.
 *
 * The node, not the session: on a pull request run the number is the pull
 * request's, which the index of issues does not hold, so the exclusion is a
 * no-op there — the parent issue the run's conversation resolves to is no
 * longer in this process's environment to name, and naming the node is the one
 * fact that stays true on every run. See `adapters/runner/run-node.ts` for the
 * two axes, and #248 for what conflating them cost.
 */
function currentIssue(): number | undefined {
  return nodeNumber();
}

/**
 * The index, brought up to date.
 *
 * A stored index is refreshed with `?since=`, so an index that is already
 * current costs two requests. With nothing stored, everything is fetched — one
 * request per hundred issues and per hundred comments — and that is the only
 * time this is slow.
 */
function loadIndex(): IssueIndex {
  const stored = restoreFromBranch(INDEX_BRANCH, INDEX_PATH);
  let previous: IssueIndex | undefined;
  if (stored) {
    try {
      const parsed = JSON.parse(stored) as IssueIndex;
      if (parsed.version === INDEX_VERSION) previous = parsed;
      else log(`index format ${parsed.version} is not ${INDEX_VERSION}; rebuilding it`);
    } catch {
      // Not a report: it rebuilds, the answer is correct, and it does not repeat.
      // The word WARN is gone from the text because atoma's fallback channel reads
      // severity out of the words -- leaving it would put this in front of an agent
      // as a problem, which is the false positive this exists to remove.
      log("the stored index was not valid JSON; rebuilding it");
    }
  }

  const since = previous?.updatedThrough;
  const fresh = fetchIssues(REPO, since);

  // The backstop for the `?since=` cursor, which can skip an issue GitHub's listing
  // had not caught up with. Run at most once a day: it lists every issue's metadata,
  // which is cheap, and re-fetches only the ones the index is missing or has stale.
  // See `sweepIssues` for why the cursor cannot be trusted to find them itself.
  const now = new Date();
  const sweep = previous !== undefined && sweepDue(previous.lastSweep, now);
  const swept = sweep && previous ? sweepIssues(REPO, previous.issues) : undefined;
  if (sweep) log(`sweep: ${swept!.length} issues after listing every one`);

  if (previous && fresh.length === 0 && !sweep) {
    log(`index current: ${previous.issues.length} issues, nothing changed since ${since}`);
    return previous.bm25 && previous.chunks ? previous : withDerived(previous);
  }

  const issues = mergeIssues(swept ?? previous?.issues ?? [], fresh);
  log(`index: ${issues.length} issues (${fresh.length} fetched${since ? ` since ${since}` : " — full build"})`);

  const index = withDerived({
    version: INDEX_VERSION,
    updatedThrough: newestTimestamp(fresh, since ?? "1970-01-01T00:00:00Z"),
    ...(sweep ? { lastSweep: now.toISOString() } : previous?.lastSweep ? { lastSweep: previous.lastSweep } : {}),
    issues,
  });

  // Saving is best-effort. A failure costs the next search a full fetch; it
  // must not cost this one its answer. The reason travels with the report: "could
  // not save" twice in one run with no cause behind it is not diagnosable from the
  // outside, and the report -- not the log -- is where the run that pays the cost
  // reads what is wrong.
  const reason = saveAsOnlyCommit(INDEX_BRANCH, INDEX_PATH, JSON.stringify(index), `atomaton: issue search index (${issues.length} issues)`);
  if (reason) {
    // Reported, not just logged: the next search rebuilds, and so does the one
    // after it. A cost that repeats is one somebody can fix.
    report("warning", `could not save the search index; every search from here rebuilds it (${reason})`);
  }
  return index;
}

type Reranker = { score(query: string, documents: string[]): Promise<number[]> };

/**
 * The load, started once and awaited by everyone who needs it.
 *
 * A promise rather than the resolved value, and this is the whole fix. The
 * reranker is a 544MB ONNX file, and loading it took 63.9 seconds, measured.
 * atoma gave up on the call at 60.0s, so the first search of every run failed,
 * and the answer arrived fifteen seconds after nobody was waiting for it.
 *
 * That 63.9s was a download. It is not one any more: the runner keeps the cache
 * between runs with `actions/cache`, keyed on the model name -- see the step in
 * `workflows/atomaton-runner.wac.ts`, and `domain/machinery/model-cache.ts` for why the
 * directory is a constant three places share. What is left on a cache hit is the
 * ONNX session initialisation, which nothing can cache.
 *
 * Holding the resolved value meant the load could only begin when a search asked
 * for it, and the whole 63.9s landed inside that one request. Holding the promise
 * means it can begin at startup instead -- see `main` at the bottom of this file.
 * In the run that measured this there were 47 seconds between the server
 * connecting and the first search arriving, so most of the load fits in time
 * nobody was using.
 *
 * It also makes two concurrent first searches share one load rather than starting
 * two, which the resolved-value form did not.
 */
let loading: Promise<Reranker> | undefined;

function loadReranker(): Promise<Reranker> {
  if (loading) return loading;
  loading = loadRerankerOnce();
  // A failed load must not be remembered as a failure forever: the next search
  // should be allowed to try again, since a download can fail for reasons that do
  // not repeat. Reranking already falls back to the first-stage order, which put
  // the answer in the top twenty on every one of the 22 measured questions.
  loading.catch(() => {
    loading = undefined;
  });
  return loading;
}

/**
 * Where the model weights are cached.
 *
 * transformers.js defaults to a `.cache` directory INSIDE its own package, under
 * `node_modules`. That worked only by accident: `node_modules` happened to sit in
 * the work tree, which the tool user could write.
 *
 * It cannot now, and the failure was quiet -- the load reported
 *
 *   EACCES: permission denied, mkdir '.../node_modules/@huggingface/transformers/.cache'
 *
 * and fell back to the first-stage BM25 order. Every search still answered, and
 * answered worse, for as long as nobody read the log.
 *
 * Loosening the permission was the wrong fix. A library the servers import is not
 * theirs to write, and a package directory is not a cache directory -- it is
 * reinstalled, and on a fresh runner it is empty anyway, so caching there buys
 * nothing even when it is allowed. `XDG_CACHE_HOME` is where a cache goes, and the
 * runner already points it somewhere this user owns.
 *
 * Falls back to `/tmp` rather than leaving the default in place, because the
 * default is a path that is now guaranteed to fail.
 */
function cacheDirectory(): string {
  const base = process.env.XDG_CACHE_HOME?.trim() || "/tmp";
  return `${base}/${MODEL_CACHE_DIR}`;
}

async function loadRerankerOnce(): Promise<Reranker> {
  // Imported here rather than at module scope, and that is not a micro-optimisation.
  // At module scope it ran before the server answered anything, so starting this
  // server at all cost minutes: the MCP test suite went from 42s to 3m28s and still
  // timed out, which is why this was for a long time the one server with no
  // round-trip test. It has one now. `atoma validate --with-live-tools` starts every
  // server a definition declares, and would have paid the same cost wherever it runs.
  //
  // Nothing above this function uses the package, so nothing above it needs to wait:
  // `tools/list`, the BM25 first stage and the issue index are all reachable before
  // the reranker exists. A search that never reranks never loads it at all.
  const { AutoTokenizer, AutoModelForSequenceClassification, env: transformersEnv } = await import(
    "@huggingface/transformers"
  );
  transformersEnv.cacheDir = cacheDirectory();
  log(`model cache: ${transformersEnv.cacheDir}`);
  const model = getRerankerModel();
  const started = Date.now();
  const tokenizer = await AutoTokenizer.from_pretrained(model);
  const cross = await AutoModelForSequenceClassification.from_pretrained(model, { dtype: "q8" });
  log(`reranker ${model} loaded in ${((Date.now() - started) / 1000).toFixed(1)}s`);

  return {
    async score(query: string, documents: string[]): Promise<number[]> {
      const scores: number[] = [];
      for (let i = 0; i < documents.length; i += 8) {
        const batch = documents.slice(i, i + 8);
        const inputs = tokenizer(batch.map(() => query), {
          text_pair: batch,
          padding: true,
          truncation: true,
          max_length: 512,
        });
        const { logits } = await cross(inputs);
        scores.push(...(logits.tolist() as number[][]).map((row) => row[0] ?? 0));
      }
      return scores;
    },
  };
}

/**
 * What the cross encoder reads about a candidate.
 *
 * The passage that matched, under the issue's title, and then as much of the
 * body as the budget still allows. The order is the point: the encoder truncates
 * at its own token limit, so whatever is first is what it actually judges. Handing
 * it the head of the issue instead — which is what this did — means a decision
 * argued in the eighth comment is ranked on the strength of the opening
 * paragraph, and a long issue is judged on words nobody matched.
 *
 * The title always survives, because a passage alone often does not say what it
 * is about. The body tail is context, and is the first thing to go.
 */
function documentFor(issue: IndexedIssue, passage: string): string {
  const head = `${issue.title}\n${passage}`.slice(0, DOCUMENT_BUDGET);
  const remaining = DOCUMENT_BUDGET - head.length;
  return remaining > 200 ? `${head}\n${issue.body.slice(0, remaining)}` : head;
}

async function searchIssues(a: z.infer<typeof SEARCH_SCHEMA>): Promise<string> {
  // Neither of the two refusals below searched anything, so neither may arrive looking
  // like a result: "there is no repository to search" and "the index is empty" both
  // read as "no issue answers this", which is a claim about the issues that nothing
  // established. A handler that throws is what `serveMcpServer` turns into `isError`,
  // and the github tools are the way in while this server cannot search at all. See
  // #1063.
  if (!REPO) {
    throw new Error(
      "GITHUB_REPOSITORY is not set, so this server was started without a repository and nothing was searched. " +
        "That is this run's environment, not a finding about the issues: read them with the github tools " +
        "(`list_issues`, `get_issue`) instead.",
    );
  }

  const index = loadIndex();
  const chunks = index.chunks as Chunk[] | undefined;
  const bm25 = index.bm25 as Bm25Index | undefined;
  if (!chunks?.length || !bm25) {
    throw new Error(
      "The issue index holds no issues, so nothing was searched. An index that never filled looks exactly like " +
        "a repository with no issues, and this cannot tell them apart: `list_issues` answers directly, and " +
        "`get_issue` reads one whose number you already have.",
    );
  }

  const candidates = rankIssues(chunks, score(bm25, a.query), CANDIDATES).filter((match) => match.issue !== currentIssue());
  if (candidates.length === 0) return `Nothing matched "${a.query}".`;

  const byNumber = new Map(index.issues.map((issue) => [issue.number, issue]));
  const documents = candidates.map((match) => documentFor(byNumber.get(match.issue)!, chunks[match.chunk]?.text ?? ""));

  let ordered = candidates;
  try {
    const scores = await (await loadReranker()).score(a.query, documents);
    ordered = candidates
      .map((match, i) => [match, scores[i] ?? 0] as const)
      .sort((x, y) => y[1] - x[1])
      .map(([match]) => match);
  } catch (error) {
    // The first stage alone still put the answer in the top twenty every time;
    // it just orders them less well. Better a rougher answer than none.
    // The answer is worse than it should be and looks exactly like a good one,
    // which is the whole of it. Nothing else says so.
    report(
      "warning",
      `reranking failed (${(error as Error).message}); these results are first-stage ordered, not reranked`,
    );
  }

  const limit = a.limit ?? DEFAULT_LIMIT;
  const results = ordered.slice(0, limit).map((match) => {
    const issue = byNumber.get(match.issue)!;
    const chunk = chunks[match.chunk];
    return {
      number: match.issue,
      title: issue.title,
      state: issue.state,
      url: `https://github.com/${REPO}/issues/${match.issue}`,
      // Where the match is, said in the terms the reader can act on: the number
      // to hand to `get_issue_comments`, or the body to read with
      // `get_issue`.
      matched_in: locationOf(chunk?.source),
      comment: typeof chunk?.source === "number" ? chunk.source : undefined,
      excerpt: (chunk?.text ?? "").slice(0, EXCERPT_BUDGET).trim(),
    };
  });

  log(
    `query ${JSON.stringify(a.query.slice(0, 60))} -> ${results.map((r) => `#${r.number}(${r.matched_in})`).join(", ")}`,
  );
  return JSON.stringify(results, null, 2);
}

/** How a match's origin is named to the caller. */
function locationOf(source: Chunk["source"] | undefined): string {
  if (typeof source === "number") return `comment ${source}`;
  return source === "title" ? "title" : "body";
}

const CODE_SCHEMA = z.object({
  query: z
    .string()
    .min(1)
    .describe(
      [
        "A whole question about what the code does, in one sentence.",
        "",
        "Phrasing decides whether the answer comes back at all. Measured against this repository: 30 questions asked as sentences put the right file in the top five 70% of the time and in the top twenty 93.3%; the 142 regex patterns agents actually searched with reached 41.5% and 64.8%. Same index, same corpus — only the query changed.",
        "",
        "  good: where is the atomaton/in-progress label added to and removed from an issue",
        "  good: how does a run decide the base branch for a stacked pull request",
        "  bad:  in_progress label",
        "  bad:  createLabel|labels.create|ensureLabel",
        "",
        "The last one is the mistake worth naming, because it is the one that actually happens: listing synonyms because you do not know what the thing is called. Ask for the behaviour instead — the words in a doc comment are prose, and prose is what this matches.",
        "",
        "In the language the code and its comments are written in. The first stage matches character bigrams, so a question in another language shares none with them and scores near zero — the answer never reaches the second stage, which would have recognised it.",
      ].join("\n"),
    ),
  limit: positiveInt(
    "How many files to return. Defaults to 3. Each carries a line range, so three of them " +
      "is three places to read rather than three files to open.",
  ).optional(),
});

/**
 * Every tracked file, read fresh.
 *
 * No cache, and the freshness question therefore does not exist: a file this run just
 * edited is in the next search. Measured at 275ms for the whole build, against a
 * reranker that takes 55 seconds to load -- see `shared/code-search.ts`.
 */
function codePassages(): CodePassage[] {
  const listed = gitRun("ls-files", "-z");
  if (listed.code !== 0) {
    // An error rather than an empty list. It used to be logged and returned as `[]`,
    // which the caller could not tell apart from a tree whose every file the index
    // leaves out, and both arrived as "there is nothing to search" -- a claim about
    // the code made without one file being read. See #1063.
    throw new Error(
      `search_code could not list the tracked files: \`git ls-files\` exited ${listed.code} ` +
        `(${(listed.stderr || listed.stdout).trim() || "no output"}). Nothing was searched, so this says nothing ` +
        "about what the code contains — find the place with a `grep` through the shell, or by the name of the " +
        "file you want.",
    );
  }
  const paths = corpusFrom(listed.stdout.split("\0"));
  const passages: CodePassage[] = [];
  for (const file of paths) {
    let text: string;
    try {
      text = readFileSync(file, "utf8");
    } catch {
      // A tracked path that cannot be read is one file missing from the index, not a
      // failed search.
      continue;
    }
    passages.push(...passagesOf(file, text));
  }
  log(`code index: ${paths.length} files, ${passages.length} passages`);
  return passages;
}

async function searchCode(a: z.infer<typeof CODE_SCHEMA>): Promise<string> {
  const passages = codePassages();
  if (passages.length === 0) {
    // `git ls-files` succeeded here, so the tree was listed and the index kept none of
    // it -- still nothing ranked, and the sentence this replaces said "there is nothing
    // to search", which is the one thing that was not established. A search that did
    // run and matched nothing is the branch further down, and that one means it.
    throw new Error(
      "search_code found nothing to index: `git ls-files` listed the tracked paths and the index kept none of " +
        "them, so nothing was searched — binary, generated, dependency and lock files are left out by design. " +
        "That is not evidence the answer is absent: `grep` through the shell finds a string you already know, " +
        "and a path you already know is worth opening directly.",
    );
  }

  const bm25 = buildIndex(passages.map((p) => p.text));

  // Before ranking, because the ranking in this case is meaningless: measured on the
  // first real use, three Japanese questions against this English corpus returned
  // whichever files contain a Japanese test fixture, and the answer was outside the
  // top twenty for all three. See `shared/code-search.ts`.
  const coverage = queryCoverage(bm25, a.query);
  const unreachable = unreachableQueryReason(coverage);
  if (unreachable !== undefined) {
    log(`code query rejected: ${Math.round(coverage * 100)}% of its words are in the corpus`);
    return unreachable;
  }

  const candidates = rankFiles(passages, score(bm25, a.query), CODE_CANDIDATES);
  if (candidates.length === 0) {
    return `Nothing matched "${a.query}". Try the behaviour you are looking for in a whole sentence, in the language the code is written in.`;
  }

  let ordered = candidates;
  try {
    const documents = candidates.map((match) => codeDocumentFor(passages[match.passage]!));
    const scores = await (await loadReranker()).score(a.query, documents);
    ordered = candidates
      .map((match, i) => [match, scores[i] ?? 0] as const)
      .sort((x, y) => y[1] - x[1])
      .map(([match]) => match);
  } catch (error) {
    // The first stage alone put the answer in the top twenty 93.3% of the time; it
    // just orders them less well. A rougher answer beats none -- and saying so
    // matters, because a worse answer looks exactly like a good one.
    report(
      "warning",
      `reranking failed (${(error as Error).message}); these code results are first-stage ordered, not reranked`,
    );
  }

  const results = resultsOf(passages, ordered.slice(0, a.limit ?? 3), EXCERPT_BUDGET);
  log(`code query ${JSON.stringify(a.query.slice(0, 60))} -> ${results.map((r) => `${r.path}:${r.lines}`).join(", ")}`);

  // Beside the results rather than instead of them: the rest of the question still
  // ranks, and a name can be absent because it lives in a file the index leaves out.
  // What must not happen again is the verification run's outcome -- three unrelated
  // files handed back for a question about two names that exist nowhere, with nothing
  // in the answer saying so.
  const missing = unknownNames(bm25, a.query);
  const notice = unknownNamesNotice(missing);
  if (notice !== undefined) log(`code query names nothing known: ${missing.join(", ")}`);
  return notice === undefined ? JSON.stringify(results, null, 2) : `${notice}\n\n${JSON.stringify(results, null, 2)}`;
}

const { tools, dispatch: rawDispatch } = buildMcpTools([
  defineMcpTool({
    name: "search_issues",
    description:
      "Search this repository's issues and their discussion by meaning, not by keyword. Ask a whole question — 'why does a branch get created at the first commit rather than up front' — and the issues that answer it come back, most relevant first, with an excerpt. Use it to find why something is the way it is, whether a problem is already known, or whether the work has been attempted before; the comments are usually where the decision was argued, and they are searched too. Read `query` before calling: how the question is phrased, and what language it is in, decide whether the answer comes back at all. The issue this run is working on is excluded from the results, since you can read it directly — so a decision recorded there will not appear here.",
    schema: SEARCH_SCHEMA,
    handler: searchIssues,
  }),
  defineMcpTool({
    name: "search_code",
    description:
      "Find the code that answers a question about what this project does, by meaning rather than by matching text. " +
      "Ask a whole question — 'how does a run decide the base branch for a stacked pull request' — " +
      "and the files that answer it come back, most relevant first, each with the line range and an excerpt, " +
      "so the next step is reading forty lines rather than a whole file. " +
      "Use it when you do not know where something lives or what it is called; use a `grep` when you know the exact string " +
      "and want every place it appears. " +
      "Read `query` before calling: how the question is phrased decides whether the answer comes back at all, " +
      "and listing synonyms because you do not know the name is the one phrasing that fails. " +
      "The corpus is THIS REPOSITORY'S TRACKED FILES, and nothing else — a checkout, a dependency or a download " +
      "somewhere else on the disk is invisible here and returns nothing rather than saying so. " +
      "Searching outside the repository means `grep` through the shell. " +
      "The index is built from the tracked files at the moment you call, so a file this run has already edited is current.",
    schema: CODE_SCHEMA,
    handler: searchCode,
  }),
]);

// `search_issues` returns issue prose, which carries Atomaton's own state markers.
// `search_code` returns source, where a tag-shaped literal is the code rather than a
// note about it, so it keeps what it found. See `withoutBookkeeping`.
const dispatch = withoutBookkeeping(rawDispatch, ["search_issues"]);

async function main(): Promise<void> {
  // Start the reranker load now, and do not await it. The 63.9 seconds it takes
  // are the same either way; what changes is whether they are spent inside the
  // first search_issues call -- where they exceeded atoma's request timeout and
  // the call failed -- or during the minute the agent spends reading the issue
  // before it searches for anything.
  //
  // Not awaited, so a server whose model cannot be fetched still serves: the
  // failure surfaces on the first search, which falls back to the first-stage
  // ranking rather than returning nothing. Awaiting here would instead hold up
  // the MCP handshake and take the whole run down with it.
  //
  // The rejection handler is what keeps a promise nobody has awaited yet from
  // becoming an unhandled rejection, which is fatal.
  void loadReranker().catch((error) => {
    // The earliest moment this could have been noticed. Not yet a worse answer --
    // the first search retries -- but if that fails too it is, and this is the line
    // that names the cause.
    report(
      "warning",
      `could not preload the reranker (${(error as Error).message}); the first search will try again`,
    );
  });
  await serveMcpServer({ name: "atomaton-search-mcp", version: "1.0.0", tools, dispatch, log });
}
if (import.meta.main) void main();
