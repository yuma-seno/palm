# Glossary

The words the pages and the threads share, one line each. Each means what the code
means by it: a page that uses one of them for something else is wrong, and this list
is where to check.

## The unit of work

- **node** — one issue or one pull request: the thing a turn advances.
- **turn** — one agent advancing one node. The unit the thread's endings describe.
- **run** — one execution of an agent on one node, started for one ask and identified by a run id. A re-run keeps the run id; a fresh dispatch gets a new one.
- **ball**, or **holder** — whose turn it is: the machinery's, an agent's, or a person's. One of the three always holds it, and there is no fourth.

## Getting the turn, and passing it

- **ask** — the request a run is started for: a person's command, a marker the machinery posts before dispatching, or the body of a new issue.
- **claim** — the line a run writes at start naming the ask it took, by ask id and run id. It is how the thread says that an agent holds the ball.
- **handover** — the machinery putting an ask down and a run claiming it. Three states: `unclaimed` (the machinery holds the ball), `claimed` (an agent does), and `wrapped-up` (a person does, because the run that was to take it never did).
- **handoff** — naming the next agent in the ending, so that the same node moves to a run of that agent.
- **handed-off** — the ending that records a handoff: work continues on this node, in the named agent's run.
- **handback** — moving the turn to a person: the labels go to waiting-for-person and a notice says what stopped. The judgment behind it re-reads the thread first, so a handback decided on a read that has gone stale writes nothing.

## How a turn ended

- **ending** — the word on the turn-ending comment, plus the agent it named to go next, if it named one. Every ending answers the ask the turn claimed, and [how a run ends](work/how-it-works/how-a-run-ends.md) is the whole of it.
- **failed** — the run itself did not complete, so nothing below it is known.
- **looped** — the repetition breaker cut the model off. Named apart from `failed` because it is the one a person can act on: the turn can be asked again.
- **stopped** — a person asked the run to stop, and it did.
- **spent** — it reached the limit set on this run.
- **chain-over** — the chain of runs reached its own limit, so the handoff the run named was refused rather than taken.
- **handed-off** — the next agent was named, and it runs on this node (see above).
- **parked** — work is still open under this node, a sub-issue or a pull request, so the node is held rather than handed back.
- **awaiting-checks** — the merge this turn was asked to make is held by required checks that have not landed, so the turn ended without a verdict and the verdict calls the agent again.
- **no-report** — it ran to an ordinary end and left no words: a last turn of tool calls and no closing message.
- **finished** — it is done, it said so, and nothing follows.
