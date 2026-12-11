# What starts a run

**Somebody asks.** That is the whole rule, and it is the only one.

| who asks | how |
| --- | --- |
| a person | comment `/engineer` (or any agent name) on an issue or pull request |
| an agent | names the next agent as its handoff, or `reviewer=` when it opens a pull request |

Nothing starts from a GitHub event on its own. Opening a pull request starts nobody;
pushing to one starts nobody; leaving a review starts nobody.

The person has to be a repository member, which is the boundary the whole untrusted
surface rests on — [who may start one](../boundaries.md#who-may-start-one).

## How to ask

An agent command must occupy its own line. In a new issue it must also be the
first visible line of the body: blank lines and HTML comments above it are
skipped, ordinary prose is not, because a command below a paragraph is not a
command at the top. Put instructions on the lines after it:

```text
/atomaton
Build a plan to split this task into sub-issues.
```

**`atomaton` is the one to start with.** It is the agent a person reaches first,
and it decides what the request is — a question to answer, one leaf to do, or
work to split into sub-issues and dispatch. Naming `engineer` or `reviewer`
directly is for when you already know the work is one leaf or one review; the agents
hand work to each other in the same words, so most runs are started by an agent rather
than by a person.

**A security audit is the one request where starting with `atomaton` matters.** It
cuts the audit into areas and dispatches each one, and that is what brings the
findings back: the run that audited an area closes it, and the close is what wakes
`atomaton` to file the findings and write the reconciled report. Naming `auditor`
yourself is fine for re-running one area, and it skips that step — the report arrives
as that issue's closing comment, and filing and reconciliation are then yours.

Text after an agent name on the command line is rejected rather than guessed at,
because the name is used as a filename and as a shell word. A comment says so on
the issue; a new issue's body reports it as a warning on the workflow run and
starts nothing.

The only supported modifier is `recover`, and only in a comment — a new issue's
first line takes a bare name and nothing else. What it archives and what it
rebuilds is
[start an agent again from a clean session](../tasks/start-an-agent-again-from-a-clean-session.md).

An agent asks in the same words. A handoff is a standalone `/agent-name` line in
the agent's own output with the request on the lines after it, and the first such
line is the one adopted. The name must have a definition in `agent-definitions/`,
or it is ignored and nothing is dispatched. What stops a chain of runs that is going
nowhere is
[what bounds a chain of runs](../boundaries.md#what-bounds-a-chain-of-runs).

## The workflows behind it

These listen for a person's action:

- `atomaton-entry.yml` for `issues.opened`
- `atomaton-manual-comment.yml` for `issue_comment.created`
- `atomaton-pr-closed.yml` for what a pull request's close means — a
  merge aggregates the parent, a close without one is told to a person on the
  issue, with the agent that can resume the work named, the repository's
  own pull requests only
- `atomaton-sub-issue-closed.yml` for the manual sub-issue close fallback

This one is dispatched rather than triggered:

- `atomaton-validate-pr.yml` runs the configured CI against an agent's pull
  request and publishes the result as a check run. `create_pr` starts it, and
  what happens to the result is
  [what an agent's pull request meets](../../pull-requests/how-it-works.md)

And `atomaton-runner.yml` is the shared executor: a reusable workflow the routing
workflows call, rather than four copies of the same job.

Two listen for nothing at all, and both exist for a state no event announces.

`atomaton-new-release.yml` compares `.github/atomaton-release.json` against the latest
release, hourly, and opens (or updates) a single issue when they differ — the only way a
repository that has been quiet for a while learns that a newer release exists. What it
does with the answer is [move to a newer release](../../runtime/tasks/move-to-a-newer-release.md).

`atomaton-patrol.yml` reads the open nodes' threads every half hour and looks for a turn
nobody is taking up — an agent was asked for and started nothing — then dispatches it
again, a few times, and tells a person if it still does not take. A parent that is waiting
on a child — a sub-issue it launched, or the pull request it opened — is not one of those:
its turn is held by that child, and the pass collects the child's own request on the child
rather than starting the parent a second time.
[`patrol.mode`](../reference.md#patrolmode) is what turns it off.

Why so much of this is dispatched rather than listened for is
[GitHub raises no event for its own token](github-raises-no-event-for-its-own-token.md).

## The shape of one run

```mermaid
flowchart TD
    A[GitHub event or slash command] --> B[Routing workflow]
    B --> C[atomaton-runner reusable workflow]
    C --> D[Restore session from atomaton-data]
    D --> E[Run Atoma agent]
    E --> F[Post result and save session]
    F --> G{Directive or tool-triggered dispatch?}
    G -->|Yes| C
    G -->|No| H[Release in-progress guard]
```

What is restored and saved at either end is
[what a run leaves behind](../../records/how-it-works.md); the guard the last step
releases is [what keeps two runs off one issue](what-keeps-two-runs-off-one-issue.md).

**The node a run sits on and the conversation it joins are two different things.**
One run sits on exactly one node — an issue or a pull request — and the runner puts
that node's number in the agent's `NUMBER` and its kind in `TYPE`. The conversation
the run resumes is keyed to a *canonical* node instead, which `fetch-events` writes
to the workflow as `session_type` / `session_number`. The two are the same on an
issue run, and they differ in exactly one case: a pull request run joins its parent
issue's conversation, so the review run and the issue's own runs share one session.
A sub-issue's run joins itself. The tools read the node
(`adapters/runner/run-node.ts`), the session plumbing reads the conversation, and
the one environment name that used to carry both is what made a pull request run
default its numbers to the parent issue.
