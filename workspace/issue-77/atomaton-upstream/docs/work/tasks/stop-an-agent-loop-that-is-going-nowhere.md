# Stop an agent loop that is going nowhere

One bound, on the shape that is going nowhere:

```yaml
chain:
  after_runs_without_change: 2      # runs that pushed, opened and merged nothing
```

A run that pushed no commit, opened no pull request and merged none is recorded as
having changed nothing, and two of those in a row stop the chain. A long piece of
work is never cut short by it, however many runs it takes. What you are shown when
the limit fires, and how to resume afterwards, is in
[what bounds a chain of runs](../boundaries.md#what-bounds-a-chain-of-runs).
