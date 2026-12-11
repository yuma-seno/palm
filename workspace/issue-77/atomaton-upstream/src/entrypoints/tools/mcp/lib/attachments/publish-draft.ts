/**
 * `publish_draft` — put documents on an orphan branch and report the branch, the commit
 * and a URL per file, plus the raw URL and markdown a comment renders an image from.
 *
 * The server this tool is served from, and why the shell cannot do the same thing, are in
 * `tools/mcp/attachments.ts`. What decides this tool's answers is here: the commit that is
 * built out of objects (nothing is checked out), the guards holding it away from the
 * default branch and the run's own work branch, and the two URL shapes it reports.
 */
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join, resolve, sep } from "node:path";
import { z } from "../../../../../adapters/mcp/mcp-tool.ts";
import { getDocsBranch } from "../../../../../adapters/runner/config.ts";
import { gitRun, gitRunWith, mustSucceed } from "../../../../../adapters/github/gh.ts";
import {
  checkedOutBranch,
  readOriginBranch,
  readRemoteDefaultBranch,
} from "../../../../../adapters/github/branch-reads.ts";
import { TMP_ROOT, escapeLabel, log, resolveRepo } from "./shared.ts";

/** The environment that puts one `git` command in this call's index rather than the run's. */
function indexEnv(indexPath: string): { env: Record<string, string> } {
  return { env: { GIT_INDEX_FILE: indexPath } };
}

/**
 * The largest draft this server will hand to `git`.
 *
 * Far above the 25MB attachment ceiling, so this bound is about not being handed an
 * accident — a log, an image dump — rather than about that limit.
 */
const MAX_READ_BYTES = 128 * 1024 * 1024;

/** The blob mode every published draft gets: an ordinary, non-executable file. */
const DRAFT_FILE_MODE = "100644";

/**
 * The commit identity for a published draft, as `git -c` pairs.
 *
 * Passed per command rather than read from configuration, because the runner's own
 * `git config user.name` is a shell step that may or may not have run by the time a
 * server is started — and a commit that cannot be created for want of an identity is
 * work silently not published. The value is the one that step writes, so a run that
 * built the commit on the command line and one that did not are the same commit
 * either way.
 */
function commitIdentity(): string[] {
  const agent = (process.env.AGENT ?? "").trim() || "engineer";
  const name = `atomaton-${agent}`;
  return ["-c", `user.name=${name}`, "-c", `user.email=${name}@users.noreply.github.com`];
}

/**
 * A path a caller wants on the branch, resolved against a local original.
 *
 * `path` and `target` are separate because they are different questions: where the
 * draft is on disk (which the run's own tools can reach) and where it goes on the
 * branch (which is a URL a person reads).
 */
const DRAFT_FILE_SCHEMA = z.object({
  path: z
    .string()
    .min(1)
    .describe("A local draft file: a path inside this run's checkout, or an absolute one under /tmp."),
  target: z
    .string()
    .min(1)
    .describe("Where it goes on the branch, such as `designs/12/overview.md`. A relative path; no leading slash and no `..`."),
});

export const PUBLISH_DRAFT_SCHEMA = z.object({
  files: z
    .array(DRAFT_FILE_SCHEMA)
    .min(1)
    .describe("The drafts to publish, each as a local `path` and the `target` it takes on the branch."),
  message: z.string().min(1).describe("Commit message for this publication."),
});

/**
 * A target's path, percent-encoded segment by segment.
 *
 * A target is allowed to contain a space and a `#`, both of which end the path in a
 * URL — an unencoded `#` would make the link open the branch at a fragment that does
 * not exist, and a space is not even a legal URL character. A parenthesis is the third
 * and the least obvious: `encodeURIComponent` leaves both alone, and CommonMark ends a
 * link destination at an unbalanced `)`, so `a).png` closes the image early and renders
 * as broken markdown instead of a picture.
 *
 * `encodeURIComponent` per segment rather than once over the whole path, so the `/`
 * separators survive. Both URLs below are the same encoding over a different host and
 * path prefix, which is why this is one function rather than the same loop twice.
 */
function encodedPath(target: string): string {
  return target
    .split("/")
    .map((segment) => encodeURIComponent(segment).replace(/\(/g, "%28").replace(/\)/g, "%29"))
    .join("/");
}

/**
 * Where a published draft is read as a document: the blob URL a person pastes.
 *
 * Deliberately not the raw URL. A raw URL is for a program to fetch; what goes into
 * an issue comment is a link somebody clicks, and the blob view renders the markdown.
 * Measured on #12's thread against a real file on `main`.
 *
 * An IMAGE is the exception, and `rawUrlFor` says why.
 */
export function blobUrlFor(repo: string, branch: string, target: string): string {
  return `https://github.com/${repo}/blob/${encodeURIComponent(branch)}/${encodedPath(target)}`;
}

/**
 * Where an image is read so a comment renders it: the raw URL, inside `![alt](...)`.
 *
 * Not the blob URL, which a comment shows as a link labelled with the URL. Two things
 * make the raw host the right one and were measured on #489's thread: GitHub proxies it
 * through camo even for a private repository, so the picture appears in a comment; and
 * `raw.githubusercontent.com` is a host `fetch_attachment` does not allow, so the
 * picture is for a reader rather than something a later run can read back.
 *
 * A raw URL is also not stable the way an attachment is — the same path resolves to
 * whatever the branch holds now, so replacing the file changes what an old comment
 * shows, and rewriting the branch breaks the link. That is the price of not asking a
 * person for a credential, which is a decision taken on #489.
 */
export function rawUrlFor(repo: string, branch: string, target: string): string {
  return `https://raw.githubusercontent.com/${repo}/${encodeURIComponent(branch)}/${encodedPath(target)}`;
}

/**
 * The extensions a comment renders in place, so `publish_draft` can offer a raw URL.
 *
 * The image half of GitHub's own attachment list. Video is deliberately absent: a bare
 * raw URL is an image reference, and GitHub promotes a URL into a player only for its
 * own attachment host — so a video published this way would be a link, which
 * `blobUrlFor` already gives.
 */
export const INLINE_IMAGE_EXTENSIONS: readonly string[] = [
  "png",
  "gif",
  "jpg",
  "jpeg",
  "svg",
  "webp",
  "bmp",
  "tif",
  "tiff",
];

/** The extension of a target's last segment, lowercased, or `""` when it has none. */
export function extensionOf(target: string): string {
  const name = target.slice(target.lastIndexOf("/") + 1);
  const dot = name.lastIndexOf(".");
  return dot <= 0 ? "" : name.slice(dot + 1).toLowerCase();
}

/**
 * The two fields an image adds to `publish_draft`'s answer, or nothing for any other file.
 *
 * The alt text is the file's own name without its extension, escaped by the same
 * `escapeLabel` `attach_file` uses — an alt containing `](` would otherwise close the
 * image early and turn it into a link to wherever it pointed. The caller gets the
 * markdown to paste rather than the pieces, because the rule that a video needs its own
 * paragraph has no analogue here: this is always a whole image.
 */
export function inlineImageFor(
  repo: string,
  branch: string,
  target: string,
): { raw_url: string; markdown: string } | null {
  if (!INLINE_IMAGE_EXTENSIONS.includes(extensionOf(target))) return null;
  const name = target.slice(target.lastIndexOf("/") + 1);
  const dot = name.lastIndexOf(".");
  const raw = rawUrlFor(repo, branch, target);
  return { raw_url: raw, markdown: `![${escapeLabel(dot <= 0 ? name : name.slice(0, dot))}](${raw})` };
}

/**
 * What `git update-index --index-info` is fed, in the `-z` form.
 *
 * Exported because it is the one string whose exact shape decides what lands on the
 * branch: a tab between the object id and the path, a NUL after each record. The `-z`
 * form is what makes a path with a space survive — the newline form would split it.
 */
export function indexInfoFor(entries: { blob: string; target: string }[]): string {
  return entries.map((entry) => `${DRAFT_FILE_MODE} blob ${entry.blob}\t${entry.target}\0`).join("");
}

/** What one published draft resolves to before anything is pushed. */
export interface DraftFile {
  /** Absolute path of the local original, checked for readability. */
  source: string;
  /** Path on the branch, checked for the shape git accepts. */
  target: string;
}

/**
 * Resolve the drafts a caller named, or say which one is unusable.
 *
 * Every refusal below is a hole that would otherwise be found after a push: a path
 * resolved against the wrong directory, a target that git will not accept, and two
 * drafts writing the same path — which would publish one file and report two.
 *
 * A relative `path` is resolved against `process.cwd()`, which is the work tree for
 * the same reason it is in `mcp/files.ts`: atoma starts every server as a child of the
 * run and inherits the directory the run was started in, which the runner starts at
 * the workspace root. A server started anywhere else resolves relative paths there,
 * and the refusal below says which directory that was rather than leaving the caller
 * to guess.
 */
export function resolveDraftFiles(files: { path: string; target: string }[]): DraftFile[] {
  const base = resolve(process.cwd());
  // The work tree and /tmp — the pinned interface: a draft is either a file in the
  // checkout or an absolute path under /tmp, which is where a conversion step puts its
  // output. `/tmp/atomaton-workspace` is the one subdirectory of it that survives a run.
  const roots = [base, TMP_ROOT];
  const seen = new Set<string>();
  const out: DraftFile[] = [];

  for (const file of files) {
    const source = isAbsolute(file.path) ? resolve(file.path) : resolve(base, file.path);
    if (!roots.some((root) => source === root || source.startsWith(root + sep))) {
      throw new Error(
        `'${file.path}' resolves to '${source}', which is outside the places a draft may be read from ` +
          `(${roots.join(", ")}). Pass an absolute path, or one relative to ${base}.`,
      );
    }
    let size: number;
    try {
      const stats = statSync(source);
      if (!stats.isFile()) {
        throw new Error(`'${file.path}' is not a file (${source}); a draft is one file per target.`);
      }
      size = stats.size;
    } catch (error) {
      if (error instanceof Error && error.message.includes("is not a file")) throw error;
      throw new Error(`could not read '${file.path}': no such file at ${source}`);
    }
    if (size > MAX_READ_BYTES) {
      throw new Error(`${source} is ${size} bytes, past the ${MAX_READ_BYTES}-byte ceiling this tool publishes.`);
    }
    const target = normalizeTarget(file.target);
    if (seen.has(target)) {
      throw new Error(`two drafts target '${target}'; one would overwrite the other and the result would report both.`);
    }
    seen.add(target);
    out.push({ source, target });
  }
  return out;
}

/**
 * The target as git will accept it, or the reason it will not.
 *
 * Checked here rather than left to `git update-index`, because git's answer to a bad
 * path is a warning on stderr and exit code 0 in one case (`Ignoring path /etc/x`):
 * the push would then succeed with the file simply absent, and the tool would report
 * a URL for a document that is not on the branch.
 */
function normalizeTarget(target: string): string {
  const trimmed = target.replace(/^\/+/, "");
  if (!trimmed) throw new Error("a draft's target cannot be empty.");
  if (isAbsolute(target) || target.startsWith("/")) {
    throw new Error(`target '${target}' must be relative to the branch, not absolute.`);
  }
  if (trimmed.startsWith("-")) {
    throw new Error(`target '${target}' starts with '-', which the index listing would read as an argument.`);
  }
  if (trimmed.includes("\\")) {
    throw new Error(`target '${target}' contains a backslash; branch paths are separated by '/'.`);
  }
  if (/[\t\n\r\0]/.test(trimmed)) {
    throw new Error(`target '${target}' contains a tab, newline or NUL, which the index listing cannot express.`);
  }
  const parts = trimmed.split("/");
  if (parts.some((part) => part === "" || part === "." || part === "..")) {
    throw new Error(`target '${target}' has an empty, '.' or '..' path segment, which git will not accept.`);
  }
  if (parts.some((part) => part.toLowerCase() === ".git")) {
    throw new Error(`target '${target}' is under .git, which git refuses to write a blob into.`);
  }
  return trimmed;
}

/**
 * Build the tree this call pushes, in an index of its own.
 *
 * `GIT_INDEX_FILE` is set for these commands and never on `process.env`: the run's own
 * checkout has an index, and a tool call that left the variable set would silently
 * redirect the next `git` in the same process — a `commit_and_push`, say — at a tree
 * holding nothing but drafts. Each helper below is one step of the same shape: read a
 * tree into the temporary index, change one thing, write it back out.
 */
function gitInIndex(indexPath: string, args: string[]): ReturnType<typeof gitRunWith> {
  return gitRunWith(indexEnv(indexPath), ...args);
}

function gitInIndexStdin(indexPath: string, args: string[], input: string): ReturnType<typeof gitRunWith> {
  return gitRunWith({ ...indexEnv(indexPath), stdin: input }, ...args);
}

/** The branch's current tip on the remote, or `undefined` when it does not exist yet. */
function remoteTip(branch: string): string | undefined {
  // `branch-reads.ts`'s read, so "origin has no such branch" and "origin could not be
  // reached" stay different answers: only the first means this publish creates the
  // branch, and the second is refused rather than turned into a root commit.
  const read = readOriginBranch(branch);
  if (!read.known) {
    throw new Error(
      `could not read '${branch}' from origin, so it is unknown whether publishing would create it or append to ` +
        `it: ${read.why}`,
    );
  }
  return read.present ? read.sha : undefined;
}

/** The commit that a leaf tree names, so its contents can be carried onto the new one. */
function commitAt(treeish: string): string {
  const resolved = gitRun("rev-parse", `${treeish}^{commit}`);
  mustSucceed(resolved, `resolve '${treeish}'`);
  return resolved.stdout.trim();
}

/**
 * Publish drafts onto a branch, creating it as an orphan the first time.
 *
 * ## Why plumbing, and why this does not check anything out
 *
 * A run's checkout is the work tree the pull request is about. A branch switch in
 * it — `git switch --orphan`, or a second worktree rooted at the same place — is a
 * way to lose uncommitted work that has nothing to do with this call. So the commit
 * is built out of objects instead: `hash-object -w` for each draft,
 * `update-index --index-info -z` into a temporary index for the tree,
 * `commit-tree` for the commit, and one `push` of a raw refspec. Nothing touches
 * HEAD, the shared index, or the working tree — the second index has its own path
 * and `GIT_INDEX_FILE` is set for those commands alone.
 *
 * ## Creating versus appending
 *
 * The branch exists → its remote tip is the parent, and the push is a fast-forward,
 * so the drafts accumulate as history rather than replacing each other. It does not
 * exist → the commit has no parent and the push creates a root commit on a branch
 * unrelated to `main`, which is what keeps documents out of the tree people review.
 *
 * Publishing onto the remote's default branch is refused outright. An orphan branch
 * is safe precisely because it is not the reviewed one; a tool that could write to
 * `main` would be a way around every rule that guards it.
 */
export async function publishDraft(a: z.infer<typeof PUBLISH_DRAFT_SCHEMA>): Promise<string> {
  // Only to spell the URLs the result carries: `git` finds its own remote.
  // `GITHUB_REPOSITORY` is what the runner sets; the fallback reads the checkout's
  // remote for a hand-run server.
  const repo = resolveRepo();
  // The branch is the repository's own setting (`getDocsBranch`), not an argument:
  // naming a branch from the outside is what let a publish land on somebody's work
  // branch (#254). The tool's guards below hold it away from the default branch and
  // from the branch this run is delivering, so a settings mistake surfaces as a
  // refusal rather than as a document in a tree people review.
  const branch = getDocsBranch();

  // git's own rule, asked rather than restated: it refuses `HEAD`, a name with a space,
  // a trailing `.lock` and the rest, and its message says which.
  const format = gitRun("check-ref-format", "--branch", branch);
  // Not `mustSucceed`: git's answer is about the name, not about a step that failed.
  if (format.code !== 0) {
    throw new Error(`'${branch}' is not a branch name git accepts: ${format.stderr || format.stdout}`);
  }

  const defaultBranch = readRemoteDefaultBranch();
  if (!defaultBranch.known) {
    throw new Error(`could not read origin, so the default branch could not be checked: ${defaultBranch.why}`);
  }
  if (branch === defaultBranch.branch) {
    throw new Error(
      `'${branch}' is the default branch of origin. A draft published there would go straight into the tree people ` +
        `review, which is the one thing an orphan branch exists to avoid — and nothing here opens a pull request. ` +
        `Set \`tools.servers.attachments.settings.branch\` in this repository's config.yaml to an orphan branch, not the default branch.`,
    );
  }

  // And the branch this run is checked out on, for the same reason one step closer: a
  // document pushed onto the work branch is a document in the pull request being
  // reviewed, which is the outcome an orphan branch was chosen to avoid. A detached
  // HEAD answers nothing here, which is right — it is not a work branch.
  const current = checkedOutBranch();
  if (current && current === branch) {
    throw new Error(
      `'${branch}' is the branch this run has checked out, so publishing there would put the drafts into the work ` +
        `this run is delivering. Set \`tools.servers.attachments.settings.branch\` in this repository's config.yaml to the orphan branch the documents belong on.`,
    );
  }

  const drafts = resolveDraftFiles(a.files);

  const tmp = mkdtempSync(join(tmpdir(), "atomaton-publish-"));
  try {
    const index = join(tmp, "index");

    // Omit `--no-filters` and git would apply `.gitattributes` and `core.autocrlf`
    // to the blob, so a document published from a Windows-configured checkout would
    // arrive with its bytes rewritten. The document is the artifact here, not a
    // source file, so the bytes on disk are the bytes on the branch. Measured: a
    // `\r\n` file under `core.autocrlf=true` hashes to a different object with and
    // without this flag, and only one of the two round-trips byte for byte.
    const blobs: { blob: string; target: string }[] = [];
    for (const draft of drafts) {
      const hashed = gitRun("hash-object", "-w", "--no-filters", "--", draft.source);
      mustSucceed(hashed, `write ${draft.source} into the object store`);
      blobs.push({ blob: hashed.stdout.trim(), target: draft.target });
    }

    const parent = remoteTip(branch);
    let base: string | undefined;
    if (parent) {
      const fetched = gitRun("fetch", "--no-tags", "--no-write-fetch-head", "origin", `refs/heads/${branch}`);
      mustSucceed(fetched, `fetch '${branch}' from origin`);
      base = commitAt(parent);
      const read = gitInIndex(index, ["read-tree", base]);
      mustSucceed(read, `read the tip of '${branch}'`);
    } else {
      const read = gitInIndex(index, ["read-tree", "--empty"]);
      mustSucceed(read, "start an empty tree");
    }

    const staged = gitInIndexStdin(index, ["update-index", "-z", "--index-info"], indexInfoFor(blobs));
    mustSucceed(staged, "stage the drafts");
    const tree = gitInIndex(index, ["write-tree"]);
    mustSucceed(tree, "write the tree");

    // Every target is read back out of the tree that is about to be pushed, because
    // `git update-index` reports some unwritable paths with a warning on stderr and
    // exit code 0. A push that dropped a file would otherwise be reported as success,
    // with a URL for a document that is not on the branch.
    //
    // One `cat-file -e` per target rather than a listing of the tree: the question is
    // "is this exact path in there", and a NUL-separated listing read back through
    // `gitRun` — which trims its stdout and hands it back as one string — is a
    // re-encoding of the answer rather than the answer.
    const missing = drafts.filter((draft) => gitRun("cat-file", "-e", `${tree.stdout}:${draft.target}`).code !== 0);
    if (missing.length > 0) {
      throw new Error(
        `git did not accept ${missing.map((draft) => `'${draft.target}'`).join(", ")} into the tree, so nothing ` +
          `was pushed. A target must be a relative path with no '..' and nothing under .git.`,
      );
    }

    const commitArgs = [
      ...commitIdentity(),
      "commit-tree",
      tree.stdout,
      ...(base ? ["-p", base] : []),
      "-m",
      a.message,
    ];
    const commit = gitRun(...commitArgs);
    mustSucceed(commit, "create the commit");
    const commitSha = commit.stdout.trim();

    const pushed = gitRun("push", "origin", `${commitSha}:refs/heads/${branch}`);
    // Not `mustSucceed`: only the fallback is "could not", and the race has its own
    // sentence — a caller told "could not push" would retry into the same refusal.
    //
    // The race is git's fast-forward evidence alone — `non-fast-forward`, `fetch first` —
    // and not every line that says "rejected": GitHub's own refusals for what a push
    // touches (`refusing to allow … without 'workflows' permission`, recorded at #799)
    // travel on `! [remote rejected]` lines too, so the bare word reported #878's caller
    // three times a race on a branch whose tip had not moved, and threw away the words
    // that named the path and the permission. Either answer is refused loudly; the push
    // output is quoted in both, so the refusal names itself.
    if (pushed.code !== 0) {
      const output = `${pushed.stderr || pushed.stdout}`;
      const raced = /non-fast-forward|fetch first/i.test(output);
      throw new Error(
        raced
          ? `something else pushed to '${branch}' between the read and the write, so this commit was refused ` +
              `rather than dropping theirs — git said: "${output}". Run it again; the drafts are still on disk.`
          : `could not push '${branch}': ${output}`,
      );
    }

    log(`publish ${branch} ${commitSha.slice(0, 12)} ${drafts.length} file(s)`);
    return JSON.stringify(
      {
        branch,
        commit_sha: commitSha,
        created: base === undefined,
        files: drafts.map((draft) => ({
          target: draft.target,
          blob_url: blobUrlFor(repo, branch, draft.target),
          ...(inlineImageFor(repo, branch, draft.target) ?? {}),
        })),
      },
      null,
      2,
    );
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

export const PUBLISH_DRAFT_DESCRIPTION =
  "Publish documents onto an orphan branch and report the branch, the commit and a blob URL per file. An IMAGE " +
  `(${INLINE_IMAGE_EXTENSIONS.join(", ")}) also gets ` +
  "`raw_url` and `markdown`: a comment renders " +
  "`![alt](raw_url)` in place, so the picture shows the way a native attachment does — where the blob URL is a link " +
  "labelled with itself. Paste that markdown, not the blob one. A VIDEO gets neither: a raw URL is an image reference " +
  "and GitHub turns a URL into a player only for its own attachment host, so publish a video and link its blob URL. " +
  "A raw URL is not as stable as a native attachment: the same path always resolves to what the branch holds now, so " +
  "replacing the file changes what an old comment shows and rewriting the branch breaks the link. " +
  "The branch is this repository's own setting — `tools.servers.attachments.settings.branch` in config.yaml, " +
  "default `business-docs` — and is deliberately not an argument: naming a branch from the outside is what let a " +
  "publish land on somebody's work branch. " +
  "The branch is created as a root commit the first time and appended to by fast-forward afterwards, so a document's " +
  "history accumulates and a diff can be read. Nothing is checked out: the commit is built from objects and pushed as " +
  "a refspec, so the run's work tree, HEAD and index are untouched. Publishing onto the remote's default branch is " +
  "refused — an orphan branch is safe because it is not the reviewed one.";
