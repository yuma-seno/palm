# What an agent can reach

Every run starts with a set of tool servers, and `tools` in `config.yaml` is
**additive**: the set is Atomaton's own, and what you write there is added to it.

The shipped servers are not in your config. They ship as data, in
`.github/atomaton-runtime/tools/defaults.yaml`, in the same schema as
`tools.servers`, and that file is there to be **read** — overriding a shipped
server means being able to see the entry you are overriding: its `command`, its
`args`, what its `env` actually routes. It is not yours to edit, because it is
under the runtime root and an upgrade replaces it. `.github/atomaton/README.md`
says why they sit there rather than in the file you own.

An agent receives the servers its own `mcp_servers` names and no others, so a
server nobody names is never started and costs nothing. That is why there is no
way to remove one: there is nothing to gain by it, and
[naming one that does not exist stops the run](when-it-breaks.md#a-name-that-is-not-a-server)
before a single tool starts.

## Why these rather than off-the-shelf servers

`files` replaces `@modelcontextprotocol/server-filesystem`, which had no line
range and no content search. Measured over two runs of these agents, 202 tool
calls: 37 of the 63 shell calls were `sed -n A,Bp` and `grep -rn`, rebuilding
both by hand. The reviewer, which has no shell, could not — it read one
1,700-line file four times with `head` and `tail`, which never reach the middle,
and 43% of everything it read came back truncated.

That is also the reason `read` reports the offset to continue from: the four
reads happened because nothing said that the number being changed did not decide
how much came back.

## One server, two entries

Two of the shipped servers are the same program as another one with tools
withheld: `files_readonly` is `files` without the two that write, and
`atomaton_env` is `atomaton` without `launch_sub_agent`.

Where the withholding happens differs, and the difference is worth knowing
because it decides what you can rely on. `files_readonly` passes `--mode readonly`
to the same script, and in that mode the program does not offer `edit` or `write`
at all and refuses them if they are called anyway — so what it cannot do is the
program's own answer, and the entry only has to say which mode it is.
`atomaton_env` withholds its one tool with an **allowlist**, which is a statement
about what the registry advertises rather than about the program.

The second case is why the pattern exists at all. `reload_environment` is for
whoever is doing the work — the engineer, which is the agent that finds a
dependency missing — and `request_close_issue` is how that same agent concludes
its own issue once its pull request has merged. `launch_sub_agent` is the
atomaton's: dispatching sub-issues is decomposition, and an engineer that could
dispatch could grow the work it was given without anyone deciding that. So the
server cannot simply be handed over.

The cost of either is a second process of the same script and a longer tool name
the agent reads. Both are visible, which is the point — the alternative is one
server whose tools mean different things depending on who called them.

The same shapes are available to you: an entry under `tools.servers` naming a
shipped server and a narrower `hooks` block
[replaces that server's](reference.md#toolsservers), and that is where an
allowlist composes. On `files_readonly` that narrowing is added to the mode rather
than instead of it: the mode decides what a read-only server cannot do, and your
list decides what your repository keeps back.

`delegate` and `delegate_readonly` are the same pattern applied to a different
question. They are one program started with a different definition and a different
tools file, and what differs is what the SUB-RUN may reach rather than what the
caller may call. The pair exists because a sub-run's servers must be a subset of
its caller's: the reviewer holds `files_readonly`, and a delegate that could write
would put a writing server one tool call away from an agent whose whole tool set
says it cannot change anything. That rule is checked when a delegate is called —
against the calling agent's own definition — so an edit that broke it is a refusal
rather than a sub-run with more reach than its caller. Their definitions and tools
files live under `.github/atomaton/delegates/`, not under the runtime root and not
in `agent-definitions/`, because `agent-definitions/` is the namespace a person
dispatches from and a delegate is started by a tool. See
[delegating a piece of work](how-it-works/delegating-a-piece-of-work.md).
