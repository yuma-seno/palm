# What keeps two runs off one issue

One issue or pull request holds one run. The runner takes a workflow concurrency
group per `<type>-<number>`, so a second dispatch for the same node waits rather
than starting beside the first, and the `atomaton/in-progress` label goes on before
the agent starts so that the state is visible without reading the Actions tab —
[the labels Atomaton applies](the-labels-atomaton-applies.md).

The turn itself carries identity, written on the thread in two comments. At start
the runner posts one line — `atomaton:took=<ask> run=<run>` — saying which run
took up which request; when it stops it posts the ending, whose tag names the same
ask back (`ended=... answers=<ask> run=<run>`). The pair is what every reader
compares against: the run watch's "did this run report", the guard's "is a comment
arriving mid-turn", and a dispatch that waited minutes for CI all read the same
ids instead of estimating who took the turn from timestamps and event shapes.
A run started by a new issue's body has no comment to claim — the body is the
ask — so it mints one at claim time: it posts the dispatch marker its own agent
would have had and claims that, so the pair on its thread reads the same way.

A handover that never completed is written on the thread too, and in its own
vocabulary rather than the turn's: `atomaton:handover=wrapped-up ask=<ask> run=<run>` —
[what the record says, and why it is not an ending](how-a-run-ends.md#a-run-that-died-before-it-claimed-the-turn).
A run that stops before it claims has taken no turn, so there is no ending to write —
the record says what did happen instead: no run took the ask, and the ball is a
person's. Every reader that decides whose the ball is reads it, one place each: the
guard keeps what a person writes after it, a dispatch sees no request left outstanding,
the stop poll sees no run to stop, and the run watch counts it as this run having
settled, so one death is settled once. Without it the newest word on the thread stayed
the request nobody had taken up, and every one of those readers kept treating a run as
coming — which is why the guard went on deleting what people wrote on a node where
nothing was running.

A hand-off is a promise, and the thread holds it open: after
`ended=handoff answers=<ask> run=<run>` every reader treats the node as "a run
working or coming". When the dispatch of that successor is refused, the refusal
withdraws the promise on the thread and the label comes off with it, so the node
stops looking busy to every later reader. Which record it writes depends on where
the refusal happened: a target that closed and a marker the thread would not confirm
never reached the call that starts a run, so they answer the ask with
`ended=refused`; a call GitHub itself rejects is a handover that never completed, so
it is written in the same `atomaton:handover=wrapped-up` vocabulary as the record
above. Without that write the node would look busy forever, on work that was never
started.

The label comes off when the work hands back to a person. Which endings count as
handing back is a rule of the machinery rather than a condition written into a
workflow, so every path out of a run releases the guard the same way.

The hand-back is written on the thread: a run that gets to report ends by posting
one turn-ending comment, a failed one included —
[how a run ends, and what a failure leaves behind](how-a-run-ends.md). A run that
dies before it can report leaves its claim unanswered, and the next section of
that page is what that looks like from the thread.

**A comment made while a run is going is deleted.** It would otherwise reach the
agent mid-turn as though it had been part of the conversation all along, so the
machinery removes it and tells whoever wrote it to say it again once the run ends.
"With a run going" reads the claim: between a person's request and the runner
starting, nothing has claimed the turn yet, so a comment made in that window is
kept — and reaches the run that does start. The removed text is not lost with the
comment: the notice reads it back before the
delete and folds it in inside a `<details>` block, tagged
`atomaton:quotes=<comment-id>` as a quotation. The thread reads a quotation as
somebody else's words rather than as the machinery speaking, so a command line in
the preserved text cannot name an agent or end the turn — the deletion stays the
deletion, and what was written stays readable.

`!stop` is the one exemption, and it has to be: its whole meaning is "act on the
run happening right now", so guarding it would make it unusable exactly when it is
needed — [stop a run and pick it up again](../tasks/stop-a-run-and-pick-it-up-again.md).
