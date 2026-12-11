# The life of a run

**A run is one turn by one agent on one node.** Six stages carry it from somebody's
ask to whatever holds the work next. This page is the order of the six, what one hands
the next, and which page answers the questions inside each. It is not the detail of
any of them.

```text
an ask → a restored conversation → work → one comment → a saved session → a dispatch
```

The last stage is an ask, so the six are a loop: a chain of runs is this page read
again from the top.

## 1. An ask is routed

The run starts because something named an agent: the first line of a new issue, a
comment on an issue or a pull request, or another agent's handoff. Turning that name
into a dispatch of the shared runner is the whole job of the routing workflows; what
they do not start from is a GitHub event with nobody's ask behind it.

**The vocabulary of this stage** is the slash command, the handoff, the repository
member who is allowed to ask, and the dispatch that reaches the runner.
[What starts a run](how-it-works/what-starts-a-run.md) is the entry to it, and
[who may start one](boundaries.md#who-may-start-one) is the boundary under it.

## 2. The conversation is restored

Before the agent's first turn, the runner restores the conversation the run continues
— from the records branch rather than out of your repository — so that a run arrives
inside an argument that has been going on rather than in front of a blank page.

**The vocabulary of this stage** is the session, restore, and the canonical node. The
session itself is [what a run leaves behind](../records/how-it-works.md);
[the shape of one run](how-it-works/what-starts-a-run.md#the-shape-of-one-run) is why
the node a run sits on and the conversation it resumes can be two different objects.

## 3. The agent works

The work is the agent's and has no page here. What the machinery fixes around it does:
where a commit goes and what its branch is cut from, how long the run may go on, and
who else may touch the node while it is going.

**The vocabulary of this stage** is the work branch, the node's base, the job's
budget, and the turn claim.
[The branch a run commits to](how-it-works/the-branch-a-run-commits-to.md),
[what bounds a run](boundaries.md#what-bounds-a-run), and
[what keeps two runs off one issue](how-it-works/what-keeps-two-runs-off-one-issue.md)
answer those three.

## 4. It ends on one comment

The turn is over when a comment says so, because the next reader of the thread reads
the thread and not the run's exit status. A run that ends without one leaves the node
looking busy, and that case has a page rather than a silence.

**The vocabulary of this stage** is the turn-ending comment, the footer, the ending
tag, and the re-ask.
[How a run ends, and what a failure leaves behind](how-it-works/how-a-run-ends.md) —
including [when a run leaves no ending at all](how-it-works/how-a-run-ends.md#when-a-run-leaves-no-ending-at-all).

## 5. The session is saved

On the way out, whatever ended stage 4, the conversation and the notes go back to the
records branch. This is the stage that makes stage 2 of the next run a continuation
rather than a restart, and it is the reason a failure is not the same thing as a loss.

**The vocabulary of this stage** is the records branch and the workspace.
[What a run leaves behind](../records/how-it-works.md) is the same page stage 2
opens, read from the other end, and
[what a record does not keep](../records/boundaries.md) is the limit of it.

## 6. The comment dispatches what comes next

The call the comment carries is the machinery's next instruction: one agent, one
person, or nobody. A handoff re-enters at stage 1 with the successor as the asker; a
close wakes the parent instead; and a chain that keeps going without arriving anywhere
is stopped by a bound of its own rather than by somebody noticing.

**The vocabulary of this stage** is the call, the handoff, the close, and the two
chain counters.
[What the comment calls](how-it-works/how-a-run-ends.md#what-the-comment-calls),
[work is a tree of issues](how-it-works/work-is-a-tree-of-issues.md),
[how a parent learns its children are done](how-it-works/the-labels-atomaton-applies.md#how-a-parent-learns-its-children-are-done),
and [what bounds a chain of runs](boundaries.md#what-bounds-a-chain-of-runs).

## Where this page hands off

A run that opens a pull request leaves stage 6 as a review and a merge, which is
[the subject of `pull-requests/`](../pull-requests/how-it-works.md). When one of the
six does not happen at all, the symptom is
[when a run does not start, or does not stop](when-it-breaks.md). And the settings
behind every branch and counter named above are entries in
[the work reference](reference.md).
