# What an agent definition is

One Markdown file per agent under `.github/atomaton/agent-definitions/`, with the
settings in its frontmatter and the role prompt below it. `<name>` is what
`/<name>` dispatches.

**The definitions that ship are a template, not a fixed set.** Six arrive —
`atomaton`, `engineer`, `reviewer`, `architect`, `auditor` and `designer` — and
they are a starting point rather than the set of agents a repository may have.
Adding one is a new file here; removing one is deleting it. Nothing counts them,
and nothing names them outside the files themselves: a run is started by a name
read from the thread, so an agent exists exactly when a definition for it does.

**They are not peers.** `atomaton` is the one a person reaches first: a request
arrives there before it is a task, and it decides what the request is — a question
to answer, one leaf to do, or work to split into sub-issues. `engineer` and
`reviewer` are the agents it and each other hand work to, and a person rarely
names them directly. `architect` is handed a decision that cannot be made where the
question was asked, `auditor` is handed one area of the repository to audit when
somebody asks for an audit, and `designer` is handed one visual deliverable — a
mascot, a logo, an icon, a palette — which it publishes for the thread to look
at rather than returns as a diff. Which of the six a given run is, and what it may do, is
its own definition rather than a setting here.

This is Atoma's own contract rather than this project's, which is why a setting
that describes one agent is here and not in `config.yaml`: a definition stays
portable because it describes an agent, not a delivery pipeline.

`.github/atomaton/prompt-template.md` is what every agent is told, whichever one
it is — it is passed to Atoma with `--template` on every runner invocation, and
each role prompt is placed inside it. Skills live under
`.github/atomaton/skills/**/SKILL.md`; `.github/atomaton/README.md` says which of
those directories the template ships and which are yours outright.

## Why the shipped provider is a recommendation

Every shipped agent declares an OrcaRouter provider — `orcarouter-responses` for
`engineer`, `reviewer`, `auditor` and `designer`; `orcarouter`, the chat-completions
dialect, for `atomaton` and `architect`, whose models the router does not serve
on `/responses` — and **that default is a recommendation, not an arbitrary
pick. The reason is adoption cost.** One key reaches every vendor in the
catalogue, so changing model later is an edit to one line rather than another
account, another billing relationship and another secret. It serves both
dialects, so `provider` can move between the pair without the vendor moving with
it. And it passes provider list price through unchanged — including the peak and
off-peak tiers some vendors publish — so the hop is not a markup.

[Get a key from OrcaRouter](https://www.orcarouter.ai/ref/ref_7f3361ad7f7613cd8cf1).

What the hop does cost is one more service that can be down, and one that sees
the traffic. Naming a vendor directly is the trade in the other direction, and
[every row in the table](reference.md#provider) is reachable that way.

## Why `vision` is off by default

The two mistakes cost differently. Sending a picture to a text-only model is an
API error that loses the run; withholding one from a model that could have read
it costs a single tool result, and says why.

Three of the six shipped agents hold the default: `atomaton`, `architect` and
`auditor` run with `vision: false`; `engineer`, `reviewer` and `designer` set
`vision: true` — the reviewer is the one meant to look at screens, and a visual
defect is caught there, while the designer cannot judge a mark it cannot see. The
engineer did not until its model
could: the flag was off while it ran a text-only model, and a picture that
arrives when nothing sends one costs nothing to allow. Checking whether a model
can, before you set it, is in
[have a screenshot reach an agent as a picture](tasks/have-a-screenshot-reach-an-agent-as-a-picture.md).
