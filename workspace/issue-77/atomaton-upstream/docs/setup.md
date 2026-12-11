# Setup

Everything you do to get from an empty repository to a first agent run, in the
order to do it. Getting the deliverable into the tree is the step before these,
in [the README](../README.md).

1. **Enable GitHub Actions in the target repository.** Nothing dispatches an
   agent until it is on.

2. **Let `pull_request_target` through the Actions event policy.** The
   deliverable starts a pull request's work through two workflows that listen
   on `pull_request_target` — `atomaton-pr-entry.yml` (a pull request opens)
   and `atomaton-pr-closed.yml` (it closes). GitHub has blocked that event in
   a public repository by default since 2026-12-02, so without a policy
   neither ever starts. Open **Settings > Actions policies** and create a new
   policy: set **Enforcement** to **Active**, restrict the allowed events to
   `pull_request_target`, and limit the target workflows to
   `.github/workflows/atomaton-pr-entry.yml` and
   `.github/workflows/atomaton-pr-closed.yml`. Those two files, never all
   workflows: `pull_request_target` executes in the base repository's context,
   and a policy scoped to `.github/workflows/` hands that same grant to every
   other workflow in the tree. They are the only two `pull_request_target`
   listeners the deliverable ships, and a `pull_request_target` workflow of
   your own needs its line beside them or it stops the same way. [Who may
   start a run](work/boundaries.md#who-may-start-one) is the trust model the
   two files answer to.

3. **Allow Actions to create pull requests.** Open **Settings > Actions >
   General > Workflow permissions** and enable **Allow GitHub Actions to create
   and approve pull requests**. Without it the engineer agent cannot open one,
   and [the `permissions` the generated workflows declare are not evidence this
   is done](github/boundaries.md#a-workflow-cannot-grant-itself-what-the-repository-withholds).
   The same page is where you set **Read and write permissions** — a repository
   left on read-only refuses the pull request however the workflow's own
   `permissions` block reads.

4. **Add the repository secret `ORCAROUTER_API_KEY`.** **Settings > Secrets and
   variables > Actions > New repository secret**, under that name. It is the one
   credential the shipped configuration needs: every shipped agent definition
   reads an `orcarouter*` provider. [Get a key from
   OrcaRouter](https://www.orcarouter.ai/ref/ref_7f3361ad7f7613cd8cf1). [Why that
   provider](agents/overview.md#why-the-shipped-provider-is-a-recommendation),
   and [how to run on another
   one](agents/tasks/move-to-a-different-provider.md).

5. **Put your install and build commands in `environment.setup_commands`,** in
   `.github/atomaton/config.yaml`:

   ```yaml
   environment:
     setup_commands:
       - "bun install --frozen-lockfile"
   ```

   [What else the key does, and why your install belongs here rather than at the
   front of your
   check](environment/reference.md#environmentsetup_commands).

6. **Apply the branch ruleset** — [make a branch ruleset work with
   agents](github/tasks/make-a-branch-ruleset-work-with-agents.md), which is the
   file to import and the two settings that have to be right for agents. This
   step is not conditional on already having rules: it is how you get them.

7. **Set the merge methods, and turn on branch cleanup.** Under **Settings >
   General > Pull Requests**: allow merge commits, and switch off squash and
   rebase. A merge commit is the only method that puts the reviewed commit in the
   base — see [merge with a merge commit](github/tasks/merge-with-a-merge-commit.md)
   for what the other two cost. Also enable **Automatically delete head
   branches**: a repository that merges a pull request per issue accumulates one
   branch per issue, and nothing else removes them.

8. **Record the version you adopted.** `latest` is the convenient path; name a
   version instead when you want to know what you took and diff it later.
   Getting to the next one is vendoring rather than installing — [move to a
   newer release](runtime/tasks/move-to-a-newer-release.md).

9. **Open the first issue.** Its first visible line is a bare agent name, and
   the request goes on the lines below. **Start with `atomaton`** — it is the
   agent a person reaches first, and it decides whether what you described is a
   question to answer, one leaf to do, or work to split into sub-issues. The
   agents that ship — `atomaton`, `engineer`, `reviewer`, `architect`,
   `auditor` and `designer` — are a template rather than a fixed set: [what an
   agent definition
   is](agents/overview.md), and how to add one of your own. [How to ask, and what happens
   next](work/how-it-works/what-starts-a-run.md#how-to-ask).

A repository that already has a `ci.yml`, a `release.yml` and a ruleset requiring the
check it produces leaves this path at steps 6 and 7 — those two settings are replaced
rather than added, and the old pipeline goes in an order that keeps `main` mergeable:
[take over an existing CI/CD](pipeline/tasks/take-over-an-existing-ci-cd.md).
