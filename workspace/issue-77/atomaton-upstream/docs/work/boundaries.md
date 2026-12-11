# What bounds a run, and who may start one

## Who may start one

**An agent only starts when a repository member triggered it.** Outside
contributors can open issues, comment and raise pull requests freely; none of it
dispatches an agent, so no untrusted instruction reaches one and no model budget
is spent. Every routing workflow fires on a human action and checks the actor's
association — `OWNER`, `MEMBER` or `COLLABORATOR` — and agents reach the runner
through `workflow_dispatch` instead, which no outside contributor can invoke. That
covers the whole untrusted surface.

The workflows themselves hold `GITHUB_TOKEN` and the write scopes they declare,
which is what they mutate issues, pull requests and workflow dispatches with.
`atomaton-pr-closed.yml` is the one that listens rather than being dispatched, and
it listens with `pull_request_target`, which executes in the base repository's
context. It acts on both of a pull request's outcomes — a merge, and a close
without one — and the close is gated on the pull request's head branch living in
the repository the workflow runs in, because a merge is the one outcome an
outside contributor cannot produce and a close is not: without that gate, two
forged tags in a fork's pull request body would start an agent. Review that
trust model before extending it further.

What an agent's *tools* can and cannot reach is a different boundary —
[what a tool can and cannot be protected from](../tools/boundaries.md#what-a-tool-can-and-cannot-be-protected-from).

## What bounds a run

Not configurable, on purpose. The runner gives an agent whatever is left of the
four-hour job it runs inside, minus five minutes for what follows it — saving the
session, posting the result, dispatching whatever comes next. A run that stops on
that budget saves its session and can be continued with `/<agent>`; a run killed by
the job's timeout reaches none of those steps and its work is gone. There is no
ceiling on turns, and a new run gets a fresh budget.

That figure is the runner's own `timeout-minutes` (`JOB_TIMEOUT_MINUTES` in the
runner's source, 240), and it is a ceiling rather than a target — a run that finishes
in ten minutes ends in ten. This paragraph said sixty for a while, which is a quarter
of the budget an agent is actually given.

A number in `config.yaml` could not have said that. It would have been a guess about
how long the checkout, the container build and the environment setup take on the
day, and a guess that was too large would be silently ignored by the job timeout.

## What bounds a chain of runs

One counter stops a chain of runs: `chain.after_runs_without_change`, when
consecutive runs stop changing anything. Its default is in [the work
reference](reference.md); it is not repeated here, so this page cannot go stale
against it. Validation adds no bound of its own: it dispatches whichever call the
thread is waiting with, red or green, and the run that starts hands off like any
other — so its runs meet the same limit.

**A chain is not capped by its length.** Handing work from agent to agent is how
work gets done, and a count of runs is a poor proxy in both directions: one piece of
work here spent 2,299k tokens and finished, while a loop going nowhere can spend 30k
and finish nothing. Cutting on how much happened stops the large legitimate job and
lets the small useless one run. What is measured instead is whether each run
changed anything.

**There is no token or cost ceiling**: the bound is on runs that repeat without
changing anything, not on what they spend.

When the limit is hit, the run still finishes and still reports. Only the handoff is
withheld, and a comment says why it stopped and which agent would have run next.
Posting `/<agent>` resumes it.

The count is derived from the comments, so nothing is stored: each result comment
records what its run did.

**Anything else in the thread ends the count** — a person's comment, a notice from
the machinery, or a run that did change something. That is deliberate, and it makes
this under-fire rather than over-fire: a run that ends by opening a pull request
posts no result comment of its own, so its progress is invisible to this count and
the runs either side of it must not read as consecutive.
