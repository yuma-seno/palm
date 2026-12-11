# What an agent's pull request meets

Opening one starts nothing by itself — [GitHub raises no event for its own
token](../work/how-it-works/github-raises-no-event-for-its-own-token.md) — so
`create_pr` dispatches `atomaton-validate-pr.yml` as its last act. That workflow
runs the configured CI on the branch, writes the result as a check run, and then
acts on the result. The machinery starts an agent only where a call is waiting
for one: when the pull request carries a `/<agent>` line, or a comment named one,
that agent runs — on a green result and on a red one alike. Red posts what failed
first, so the run it starts has the failing run and the checks, and where nobody
asked for that agent nothing is dispatched at all.

Three states start nothing and post nothing on the verdict: the turn handed back
to a person, a run already holding the pull request, and a chain already carrying
the call. In each of them the thread's next word is somebody else's — the run that
holds it, or the person's own. Nothing tells a person that validation finished
without starting an agent: that notice repeated what the run which pushed had
already said, and on a release pull request it pinged a person after every run
that was about to merge itself.

A fourth starts nobody and is not silent: a green verdict on a pull request that
named nobody (`reviewer: ""`) hands the turn to a person and moves the turn
labels, so the pull request is visibly theirs — see
[below](#when-nobody-is-named-to-look-at-it).

## When nobody is named to look at it

Asking is a choice the caller makes, and naming nobody is one of the answers.
`create_pr` requires `reviewer`, as one value: an existing agent's name — that
agent runs once CI passes — or `""`, which names nobody and hands the pull request
to a person. The argument has no default, so every call says who takes the pull
request next; there is no way to leave its holder unnamed.

That state used to go quiet. CI runs, the check goes green, and the work waits for
someone who was never told:

- the machinery says so on the pull request, addressed to whoever the run
  resolves as the person to notify:

  > This pull request was opened by `engineer` with no reviewer named and nobody
  > mentioned, so nothing is scheduled to look at it. CI still runs and its result
  > stands. Comment `/reviewer` to have it reviewed, or take it from here.

- and when CI *passes*, the validation moves the turn labels:
  `atomaton/in-progress` comes off and `atomaton/waiting-for-person` goes on. The
  label is the same fact where a board or a filter reads it, and it is written
  only on green: a hand-over also checks the head commit is left mergeable, and a
  red verdict would make that check dispatch another validation for the failing
  head, whose verdict lands on the same step again.

A notice alone is easy to scroll past. A pull request waiting for review, with
every filter in the repository showing it as belonging to nobody, is what made
the label the missing half.

## When the check on the deliverable fails

Before your CI is asked to run at all, the pull request is checked for whether the
`.github/atomaton/` it would merge can still start a run —
[what a pull request is checked against](boundaries.md#what-a-pull-request-is-checked-against).

When that fails, the required check goes red and the problems are listed in a
comment on the pull request. Past that it is red like any other verdict: the call
the thread is waiting with gets the fix, and where there is no such call the
comment names the agent that opened the pull request, so asking for the fix is
one comment. Nothing about it blocks an agent from working: a run reads its
machinery from [the default branch](../pipeline/how-it-works.md) rather than from
the pull request, so a run asked to fix the breakage is unaffected by it.

## When a person closes it without merging

A close that merged nothing used to start nothing at all: every job in the
workflow listening for a pull request's close was gated on `merged == true`
(`atomaton-pr-closed.yml`, before it carried that name), so a rejected pull
request left its branch behind, its issue open, and nobody told.

The close is now told to a person on the linked issue, and the machinery starts
nothing and closes nothing on this path. Whether the close means "rejected" or
"shipped some other way" is not readable from the event, so deciding it is the
person's, not the machine's. The mention names the agent tagged
`atomaton:origin-agent` in the pull request's body — the one whose branch is
still there to resume — so carrying on is one comment: ask that agent on the
issue, or close the issue if the close settled it.

Three closes say nothing. The linked issue is already closed — the person
closing the pull request is saying the issue is finished. A pull request with no
`atomaton:origin-agent` tag — a person's own — gets no notice: there is no agent
to name for work no run of the machinery's opened. And a pull request whose head
branch is not the repository's own — a fork — writes nothing at all, however its
body is written: the gate that used to bound starting an agent on a close still
bounds the notice that names one, because an agent only works where a
repository member asked for it.

A rejected branch is not deleted. It is where the agent resumes when the person
asks for the work to carry on, and a second pull request can be opened from it.
