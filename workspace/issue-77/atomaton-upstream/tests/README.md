# Tests

Two rules decide whether a test here earns its place, and both are about what it holds
rather than how much it covers.

## Do: hold a behaviour

A test that fails when the thing it names stops working is one a change cannot pass over.
`"its mode is the one that withholds the tools that write"` is that: `files_readonly` is
the same program `files` runs started `--mode readonly`, so that flag is the whole of what
stops a read-only agent from writing, and the test fails the moment the entry stops
passing it.

Such a test survives changes that break nothing — adding a read tool to that program needs
no edit here — and fails on the change that does. Write that shape.

## Don't: hold the current state

A list of what exists today fails on the next addition, so it is edited whenever the
thing it describes grows — and each edit re-blesses whatever the tree has become, so the
list stops being evidence of anything. A pinned list of skill names, or a `tool_allowlist`
compared name by name against a second typed copy of itself, is that list: it says
nothing about whether the loader can read the skill or whether the allowlist is applied
at all, and it costs an edit to add either.

Where a set matters, hold the rule the set is there to keep — a skill's `name` is the
directory it sits in, a read-only server withholds the tools that write — and let
membership come from the tree. Where the current contents really are the promise, what
must name them is the index a reader uses (`src/content/README.md` for the skills), so a
test that fails does so on the artefact that was wrong rather than on a list in a test
file.
