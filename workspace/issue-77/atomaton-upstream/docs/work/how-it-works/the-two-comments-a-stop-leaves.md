# Two comments, and why they are not the same one twice

Stopping a run — by `!stop` or by closing the issue — leaves two comments seconds
apart, and they are written by different things that know different halves.

The first is a **receipt**, from the workflow your action triggered. It knows that
you acted, that a run holds the issue, and that a stop has been asked for. It does
not know whether the run stops, whether its session survives, or that `!resume` will
work, so it does not say any of those.

The second is the **record**, from the run itself. It knows it stopped, how far it
got, and that the session is saved — and it is the one that mentions you, because
that is the moment the turn comes back.

## When only one of them is worth posting

GitHub notifies you of every comment on a thread you watch. So when the record will
mention you — you are the person who asked for the work — the receipt reaches you a
few seconds earlier saying the same thing about the act you just performed. In that
case the comment posted instead carries only the stop request: the marker the running
job polls for, and the one line `Atomaton: stop requested.` under it. That line is not
news to read — it is the marker said aloud, because GitHub draws the markers as
nothing, and a comment holding only them looks like a comment somebody posted and left
blank. The marker is the only way anything outside a job reaches the run, and without
it the run never stops.

Two cases keep the receipt exactly as it was. The first is a stop by somebody other
than the person the record will mention: they are waiting on news of work they asked
for and did not do, and the receipt is what tells them. The second is a node with
nothing running on it or under it: no record is coming, so the receipt is the only
word anybody gets — and a surviving receipt, with `atomaton/in-progress` still on the
issue, is the sign that a run died without reporting.

An agent closing the issue it is working on is a different thing and is left alone.
That is how a run finishes.
