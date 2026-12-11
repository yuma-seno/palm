/**
 * repo-slug.ts — the one place a repository slug (`owner/name`) is resolved from.
 *
 * Two MCP servers asked the same question with two different spellings.
 * `mcp/github.ts` read `GITHUB_REPOSITORY` at module load, fell back to the checkout's
 * `origin`, and accepted two URL shapes. `mcp/attachments.ts` asked again per publish,
 * with `/github\.com[/:](.+\/.+?)(?:\.git)?$/`, which also accepts any host whose name
 * merely ends in `github.com` — `http://example.github.com/x/y` included.
 *
 * The narrow spelling is the one that survived, because the wide one would widen what
 * `mcp/github.ts` resolves and that server exits at startup on an unresolved slug: a
 * run that was never told which repository it acts on would become tools running
 * against whatever host the pattern happened to accept. What the narrow one costs is
 * named where it bites — an `ssh://git@github.com/...` remote no longer resolves in
 * `mcp/attachments.ts`, which throws its refusal instead of publishing.
 *
 * Neither answer to "nothing resolved" belongs here. This module reports what the
 * environment and the checkout say, or `undefined`, and each caller keeps the failure
 * behaviour it had: silence in `mcp/github.ts`, a refusal in `mcp/attachments.ts`.
 */
import { gitRun } from "./gh.ts";

/** The two remote shapes a normal `origin` has: an https clone, and an ssh clone. */
const GITHUB_REMOTE_PREFIXES = ["https://github.com/", "git@github.com:"] as const;

/** `owner/name` from a github.com clone URL, or `undefined` for any other URL. */
export function repoSlugFromRemoteUrl(url: string): string | undefined {
  const trimmed = url.trim();
  const prefix = GITHUB_REMOTE_PREFIXES.find((candidate) => trimmed.startsWith(candidate));
  if (prefix === undefined) return undefined;
  const path = trimmed.slice(prefix.length);
  const slug = path.endsWith(".git") ? path.slice(0, -4) : path;
  return slug || undefined;
}

/**
 * `owner/name` from `GITHUB_REPOSITORY` (trimmed), else from the checkout's `origin`
 * remote, else `undefined`.
 *
 * The environment is read when the caller calls, which is the timing both callers
 * already had: once at module load in `mcp/github.ts`, once per publish in
 * `mcp/attachments.ts`.
 */
export function resolveRepoSlug(): string | undefined {
  const fromEnv = (process.env.GITHUB_REPOSITORY ?? "").trim();
  if (fromEnv) return fromEnv;
  try {
    const { code, stdout } = gitRun("remote", "get-url", "origin");
    if (code === 0 && stdout) return repoSlugFromRemoteUrl(stdout);
  } catch {
    // A missing `git` is the same answer as a remote that is not GitHub's: nothing
    // here named a repository.
  }
  return undefined;
}
