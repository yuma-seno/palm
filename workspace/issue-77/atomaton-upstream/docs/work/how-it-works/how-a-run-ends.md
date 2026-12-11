# How a run ends, and what a failure leaves behind

A run that gets to report ends with exactly one turn-ending comment on the issue or
pull request it worked on. That comment is how the thread learns the turn is over —
the guard reads the thread, not the Actions tab.

## The two ways the comment is written

**The agent's own last message.** A run that finishes by saying something has that
message posted as the turn-ending comment, footer attached.

**A session-ending tool.** `create_pr`, `launch_sub_agent`, `request_close_issue`
and `reload_environment` end the session while doing their work, and the comment
such a call left on the thread is the ending: the footer is appended onto it, so
the run still has exactly one.

The footer is the record of a run that reported — the run's link, its token count,
its metrics link — and it goes on those two comments and no others. The failure
notice below is a turn-ending comment without one: it links the run's log itself,
and a run that failed mid-turn has no token tally worth recording.

## What the comment calls

The comment is also the run's call: it says who holds the work next. A run ends by
calling **one thing, or nobody**:

- **one agent**, as a line holding nothing but `/` and the agent's name. The lines
  after it are the request;
- **or one person**, as a single `@login` of somebody the run was told it may call —
  a participant in the thread, a collaborator, or whoever the work belongs to;
- **or nobody**, and the comment then mentions the person the work belongs to, so
  that a turn coming back to a person is not silent.

People and agents are peers here: both take the turn, and one of them takes it.
Two calls is not a hand-off with a courtesy copy — it is two people who each
believe the work is theirs, and it is refused. The run is asked once more, in its
own session, and a message that still calls two things is posted with its mentions
left as text: nothing in it is started, nobody in it is notified, and the machinery
makes the one call it still can by mentioning the person the work belongs to. The
comment then carries a warning saying so, so the text is not read as a hand-off
that happened.

A run that was cut short never made a call either — its last message is a fragment
of the work — so every mention in a salvaged fragment is escaped as well, and the
machinery's mention is what reaches a person.

## A run that stops on a sentence

A message with no tool call ends the run. That is normally a report, but sometimes it
is the sentence that introduced the next step — "Running the full suite." — and the
run is recorded `completed` with nothing pushed. The punctuation is not the signal:
the first shape found ended on a colon, and the next two ended on a full stop.

So a run with all four of these facts is asked once more, in its own session:

- it ended `completed` of its own accord — not stopped by a person, cut off by the
  clock, or failed;
- its last turn called no tool. A tool that ends the session leaves its call as the
  last assistant message, and that call was the run's ending;
- it changed nothing: no commit, pull request or merge on the node;
- its closing message called nobody, so the work has not already been handed on.

The note says that the run ended on a message that called no tool, asks for the call
the sentence announced, and gives the way out a legitimate "nothing needs changing"
run takes: say so and give the grounds. This is the same single re-ask the one-call
rule uses, so a run never takes two extra turns. A run that investigated and found
nothing to change pays one more turn; the work a premature stop loses costs more.

## A failure that gets reported is also an ending

When the agent itself fails, the failure is converted into the comment it owed the
thread. The failure notice IS the turn-ending comment: it says the session was
saved, names the two ways forward — continue with `/agent`, or start clean with
`/agent recover` — and links the run's log. The node is back with a person, so the
next comment on the thread resumes normally.

**One step posts it, whatever the run did.** There used to be two writers, and which
one ran depended on whether the step the agent ran in succeeded: a run whose step
succeeded and whose core filed `failed` reached the result comment, and a run whose
step exited non-zero reached a separate "Report failure" step, because nothing later
in the run would have. One event with two writers, each reachable only through a
signal the other could not see — and the cost was a run that fell between them: the
step succeeded, the core filed `failed`, and the thread got nothing at all. No
comment, no `atomaton:ended`, and a person with no way to learn anything but by
opening the run and reading its log.

So the result-comment step now runs for both outcomes, and reads the step's own
outcome. A step that failed with no ending recorded *is* a failed run, and the same
notice the core's `failed` produced is what it posts: what did not finish, that the
session is saved, the two ways forward, and the tail of the run's log — under the
`atomaton:ended` tag every ending carries, so the thread's guard comes off and the
next comment resumes normally.

Two shapes still post nothing. A run that found no events took no turn to report, and
one that ends green there correctly says nothing. And a run whose agent step was
*skipped* after a claim is a machinery death before the agent started — the one the run
watch below exists for, because the report from inside the run could not happen.

A run that never claimed used to be a third, on the reasoning that a run which took no
turn owes the thread nothing. It owes no *result* — but one that FAILED on the way to
the claim owes the thread the failure, and it used to leave nothing but a red run in
the Actions tab and a stale `atomaton/in-progress` label saying a successor was
working. That is the section below. A CANCELLED run was the fourth, on the
reasoning that a person stopping a run on purpose needs no report — but the claim it
took at start does need closing, so a cancelled run now posts one comment of its own:
an `ended=stopped` ending answering the ask it claimed, saying that nothing was
decided and how to resume. Without it the claim stands and nothing was ever coming to
answer it; with it, a person's cancel is a handback, not a wedge.

The colour follows what the comment says, because the thing that reports is a step
inside the run:

- **The agent's own failure, reported — green.** The notice is the run's report;
  a red run beside it would only repeat that news in Notifications, where it
  drowns the runs whose red is their only signal.
- **The machinery's failure — red, ending or not.** A machinery failure inside the
  run itself (the tools file it could not write, a `sudo` it was refused, an
  ending it could not read) still posts the notice, so the thread is healed — but
  the run goes red, because red is the machinery's signal and the thread is healed
  beside it, not instead of it.
- **A failure that could not be reported — red, and no ending.** The machinery
  died before the reporter could run (the checkout, the tool installs, the session
  save), or `gh` refused the comment. Red is then the only signal the run leaves,
  and the workflow log says what the thread does not.

Whose a failure was is read off one flag, which the agent's step writes only when
`atoma` itself exits with a failure and nothing else writes. A flag that is absent
reads as the machinery's, so losing it turns every failure red again — the
conservative direction, since the notice posts either way.

## A run that died before it claimed the turn

Setup is the window before the claim: the checkout, the CLI install, the project's
environment, fetching the events. A run that dies in it has taken no turn, so every
writer above skips — they are all gated on the claim — and what is left is a red run
nobody sees and a label nobody checks.

The label is the part that misleads. The run that handed this one its work ended
`handoff` and deliberately left `atomaton/in-progress` on, because a successor was
coming. No successor arrives, so the label keeps saying that a run is working, for as
long as nobody looks. The incident that put this here was seven hours of that: a
transient HTTP 618 from a release download, four minutes after the same URL answered.

What did not happen is the **handover**. The machinery puts an ask on the thread — the
command it dispatched for, or the marker it posted itself — and a handover completes
only when a run claims it; until then the machinery holds the ball. A run that stops
first puts the ball back with a person, and that is a fact of its own rather than an
ending, because no turn ended. The three states are named in the domain's own
`handover.ts` — `unclaimed`, `claimed`, `wrapped-up` — together with which of the
machinery, an agent or a person holds the ball in each. There is no fourth: a
settlement cannot say nobody has it.

So a job that stopped with its claim step not succeeding settles that handover from
inside, before the job comes down:

- **one record**, `atomaton:handover=wrapped-up ask=<ask> run=<run>`, addressed to a
  person, naming the run and the log where the failing step is named, saying that no
  agent ran so nothing was decided, and giving the two ways forward. It is *not* an
  `atomaton:ended`: the ending is the vocabulary of a turn, and this run took none.
  Both ids are compared, never read — the run id is what keeps a re-run of the failed
  job from posting the settlement twice, and the ask id is what keeps two writers from
  settling one handover. `ask=0` means the run had no ask it could name: a run started
  by a node's body mints one only at the claim, which is the step that never ran, and
  an id is not invented to fill the gap. It mentions the person the work belongs to,
  resolved from the thread when the run died before the notify step could.
- **the labels**, through the same call every release makes: `atomaton/in-progress`
  off, `atomaton/waiting-for-person` on. A node that closed meanwhile gets neither.

The record is written only where the thread agrees it is owed, and the read comes
before the write because the record is a claim *about* the thread. A claim on the ask
means the handover completed and the ball is that run's — the race the claim path backs
off in — and an ending answering the ask means a run took it and reported after all. A
record naming the same ask, or the same run, means the settlement is already there. A
thread that cannot be read settles nothing and says so in the run's log: a record
posted on an unreadable thread would declare a live handover dead.

The gate is the run's death and the claim, and neither half alone is enough. The claim's
outcome is what keeps a run that lost the claim race from stripping a label another run
is holding, and what keeps a run that DID take the turn out of this pair — that one has
its own ending and its own release. "The run's death" is a failure **or a cancellation**:
`failure()` is false for a job GitHub cancelled, so a cancelled job that never claimed
reached none of these writers and its label kept saying a successor was working. What a
cancellation closes for a run that DID claim is its own ending (above); this pair is
only for the run that never got that far.

**The other half of that pair is outside the run.** The inside writer is a step, so it
speaks only for a job that gets to run it. Three deaths leave exactly the state above
with no step to say so: a job killed before that `always()` step could run (a cancel that
takes the runner away first), a job whose runner vanished — no step of it runs at all —
and, the shape an entry run itself is, a run that died before the runner was ever
CALLED, so that no inside writer was deployed in it at all. `Atomaton Run Watch` settles
that handover from outside, with the inside writer's own record: the same two functions,
the same `atomaton:handover=wrapped-up ask=<ask> run=<run>` tag, so a person reading the
thread cannot tell which side of the run wrote it.

It settles only what it can name, and three comparisons decide that, each already
answered by the thread or by the watched run's own completion:

- **the run died** — `failure`, `cancelled`, `timed_out`, `startup_failure` or `stale`.
  A run that ends green having claimed nothing is the no-op: its context step found no
  new event, so the claim, the agent and the ending were all skipped by design, and it
  took no turn for anyone to settle. A conclusion this machinery has never seen reads
  the same way.
- **the ask was placed before this run started** — before `run_started_at` — and it is a
  person's command, not one of the machinery's own `atomaton:dispatch` markers. A marker
  is the ask the machinery started the runner DIRECTLY for: the run for it is not the
  entry run completing here, and it may still be queued, so settling it would hand the
  node to a person while an agent was picking it up. A request placed after the run
  began is a later turn's, for the same reason.
- **nothing has settled it already** — no ending and no record carrying this run's id, no
  claim on the ask, no ending answering it. That is the read the inside writer makes, over
  the same contract (`domain/work/handover.ts`), so the two writers cannot both post one
  death: a second watch, or a re-run of the same one, reads the record's run id and stays
  silent.

Two deaths stay outside its reach, and they are the inside writer's ground alone. A run
started by a node's body mints its ask only at the claim, so one that dies before
claiming leaves nothing on the thread an ask id could name. And a runner run the machinery
dispatched fires no `workflow_run` at all — GitHub starts no run for an event its own
token caused — so a dispatched run that dies before claiming is invisible outside
however it died.

The watch re-dispatches nothing. A transient failure — the one that filed this was a
download that succeeded four minutes earlier — is answered by the handback every failed
run already gets, and the mention reaches a person in seconds; a retry would need a loop
guard that outlives the run. The one death that leaves no settlement for the handback to
carry is the dispatched run that died before claiming, and there the ask is still
standing, so a retry can exist: it is the patrol's, bounded to the ask nothing settled,
and it is below.

## When a run leaves no ending at all

A run that died before it could report leaves the thread's last turn event saying the
ball is still with an agent. The guard reads that the same way it reads a live run —
[what keeps two runs off one issue](what-keeps-two-runs-off-one-issue.md) — so it
keeps removing what a person writes next, and it suppresses the dispatch as well:
no run arrives to heal the thread. Comments that keep vanishing with no run behind
them are this shape.

**The run watch is the outside check for exactly this.** When a run completes,
`Atomaton Run Watch` reads the node's thread and asks one question of the turn's
own identity: does the thread hold a claim by this run — `atomaton:took`, written
when the run started — and no ending by this run — `atomaton:ended`, which every
report carries, or `atomaton:handover=wrapped-up`, the record of a handover that never
completed? A run that reported has the ending, and the watch stays silent. A run that
claimed and never reported gets a notice: the turn-ending header that closes the ask
the run claimed, the fact that nothing was decided, the run's link, and the two ways
forward. The notice is itself that ending — it carries the ask's id and the watch's own
run id — so the ask reads as answered after it, and no later watch posts the same
notice twice: once per ask is the whole of what the residue of a dead run owes. The
watch also removes the `atomaton/in-progress` label the dead run left, by the same turn
rule the runner itself applies. It cannot double-post against the run's own report: the
watched run's completion fires only after its own steps are done, so a report that
landed at all landed first.

The run that claimed NOTHING is the watch's second question — the section above,
reached from outside: where no claim was written and the run died, the ask it was
started for is still on the thread, and the handover is settled with the inside
writer's own record. A run that claimed nothing because it had nothing to do — the
`new_event_count == 0` no-op, green with every agent step skipped — is not that shape and
is left alone, which is what the conclusion comparison in the section above is for.

The handover record counts as this run having spoken, and that is what keeps one death
from being settled twice. A run that stopped before it claimed — the section above —
may already have left its settlement on the thread from inside; the watch reads that
record by the same run id it reads an ending by, and stays silent. Two vocabularies for
one fact is how the thread came to agree with a lie, so the watch's question is "has this
run said its piece", not "which tag did it use".

The watch fires only on the entry workflows and the runner's own recorded
completions, and a runner run dispatched by the machinery fires none of them —
GitHub starts no workflow run for an event its own token triggered. That hole used
to belong to a **sweep**: a scheduled pass that read every node wearing the
in-progress label every fifteen minutes and released the locks whose run had
finished. The sweep is gone, and no pass called a sweep came back in its place; what
took over its lock release is the thread healing on read:

- a cancelled run closes its own claim from inside (above), and one cancelled
  before it claimed settles the handover instead — from inside when a step of the
  job still runs, and from the run watch when the job was cancelled or its runner
  vanished (above);
- a run that outlives its budget is ended by atoma itself, and its ending is the
  ordinary inside report;
- a run whose runner vanished without either is recovered the moment somebody
  asks: the guard keeps a person's comment under a dead claim, the claim path
  ignores a dead older claim, and the dispatch hold
  ([what keeps two runs off one issue](what-keeps-two-runs-off-one-issue.md))
  treats a lock whose run has finished as free — so the person's next command
  starts a run, and that run's own ending closes the thread.

What the sweep did that nothing replaces is the notice for the last case above — a
run that claimed and then vanished. Such a run leaves no comment saying so; recovery
reads as the person's command simply working. That trade is deliberate: the sweep cost
a scheduled job reading every labelled node in the repository forever, and its label
enumeration was the one place the machinery read a label instead of the thread.

**The patrol is a different job, and it is not the sweep under a new name.** A
scheduled pass — `Atomaton Patrol`, every half hour — reads the open nodes' threads
and looks for the state the healing above cannot reach from outside: an ask nothing
can still take up. No claim, no answer, no settlement, and no queued or running run,
once the ask is older than the dispatch hold's own grace, is a dispatch that never
took — the marker posted before the API call failed, a hand-off whose dispatch step
did not run, a person's command whose validation died. The patrol dispatches the
agent that ask names again, records the attempt as `atomaton:patrol=redispatched`,
and after three attempts tells a person and moves the labels to waiting-for-person.
Two differences from the sweep matter when you are reading a thread: it never
touches a turn an agent or a person holds — a dead claim is the claim path's and
the watch's, above, not the patrol's — and what it sends again is a request, not a
run. The switch is [`patrol.mode`](../reference.md#patrolmode), and
[what starts a run](what-starts-a-run.md) is the page that describes the pass.

The claim is what makes the watch's question answerable at all. Before it
existed, the thread said that SOMETHING was asked for but not who had taken it up,
and the watch estimated the answer from timestamps and event shapes — and
estimated wrong twice, both times notifying a run that was still working. Now the
runner writes one line at start — which run took up which ask — and every
comparison is ids: the run watch's two gates, the guard's "is a comment arriving
mid-turn", and a dispatch that waited minutes for CI all read the same pair of
comments. A run that claimed no ask owes no ending of its own, but the ask it was
started for can still be left unclaimed — and when that run DIED instead of doing what
it was for, that unclaimed ask is the handover the section above settles. What the ids
cannot name, nothing settles: a run started by a node's body, whose ask is minted at the
claim it never wrote, and a comment that asked for nothing at all. Opening an issue and
commenting seconds later cannot make the issue's entry run claim the command: the
comment was placed after that run started, so it is a later turn's request, and the
watch reads it as one.

The watch reads which node a run worked on out of the run's title. The runner
writes `run-name: "agent on #N"`; the two entry workflows write `#N` alone,
because `run-name` is evaluated before any job runs and the agent is a route's
decision — the notice reads the agent off the thread. One exception: a
manual-comment run for a comment on a **pull request** keeps the workflow's own
name, because `issue_comment` fires on pull requests too and a PR command
dispatches validation rather than calling the runner — that run takes no turn,
and a `#N` title there would draw a false notice while validation and the
runner were still to come. The PR chain is watched through the runner run that
validation eventually starts, whose title carries the agent. Titles matching
neither shape — runs from before this existed — are left alone.

## Getting the work going again

There is no one restore that fits every death, because GitHub's **Re-run** does not
start the agent on a run that had already claimed its turn.

A re-run keeps the run's id. The claim the dead attempt wrote names that id, and the
claim path reads a claim whose run has not finished as a live holder: the new attempt
stands down, no agent step runs, and the ending the thread is missing is written by
the run watch once the run completes. That is deliberate — the claim is the only
record that this run took the ask and never reported, and removing it on the way in
would delete the state the watch exists to heal. What Re-run does resume is a run that
died before it claimed: no claim names the ask, so the re-run claims it and the agent
runs from the saved session.

| How the run died | "Re-run" from the run's page | What actually resumes the work |
| --- | --- | --- |
| Before the claim — the checkout, the installs, fetching the events | Works: nothing had claimed the ask, so the re-run claims it | Re-run it. A comment does not resume this one yet — see below — and the patrol re-dispatches an ask nothing settled once it is past the grace |
| After the claim — a timeout, a cancel that took the runner away, a runner that vanished | Does not: the claim names this run, so the new attempt backs off | Comment the agent's name. The dead claim's run has finished, so it does not block the next request, and the watch writes the ending this run owes |

**Why a comment does not resume a pre-claim death.** An ask that no claim, no answer
and no settlement covers is the machinery's, not a person's: the guard removes a
person's comment under it and suppresses the dispatch, until the ask is past the
grace — fifty minutes — when it reads as stranded and a comment starts a run like any
other. A death that did leave a settlement, which is the ordinary pre-claim failure
reported from inside the run or from the watch, has already put the ball with a
person, and a comment there starts a run at once. The patrol re-dispatches the same
ask once the grace has passed, without anybody asking.

A dispatch by hand is a new run id, and a new run id is what the dead claim's
exception exists for: the claim of a run that has finished is taken over on a marker,
or skipped as an older separate claim. Point it at the ask the dead run claimed — the
`ask` comment id:

```bash
gh workflow run atomaton-runner.yml -f number=N -f agent=X -f type=issue -f ask=<ask comment id>
```

Either way the job runs again from the saved session and writes the ending it owed,
and once the ending is on the thread, comments go through again. The watch is what
makes the thread survivable in the meantime; only a new run makes the work continue.
Three deaths nothing can cover, because nothing outside GitHub can: GitHub itself
down (nobody can write anything), a run queued forever (its completion never fires),
and a deleted node (nowhere to post). There the red run is the only signal, and a
dispatch that starts a new run is the recovery.
