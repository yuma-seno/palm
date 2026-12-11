# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-11.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 285 | 1.1% | 103 | 1,752 | 8 | 10.8 |
| Last 30 days | 285 | 1.1% | 103 | 1,752 | 8 | 10.8 |
| Last year | 285 | 1.1% | 103 | 1,752 | 8 | 10.8 |
| All time | 285 | 1.1% | 103 | 1,752 | 8 | 10.8 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 282 |
| `stopped` | 2 |
| `failed` | 1 |

## Last 7 days

89 sessions.

**Ran to an end without a report:** 28 of 86 sessions whose last run the core recorded as `completed` — 32.6%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**207,238,680 tokens** over 103 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.9% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,005,227 | 3,261,835 | 14,247,195 | 39,466,498 | 207,238,680 |
| messages per session | 111 | 241 | 630 | 630 | 11,309 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 32 | 36% |
| `reviewer` | 29 | 32.6% |
| `atomaton` | 26 | 29.2% |
| `architect` | 1 | 1.1% |
| `designer` | 1 | 1.1% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 2,052 | 82 | 56 | 4% |
| `read` | 1,242 | 15 | 0 | 1.2% |
| `edit` | 467 | 10 | 0 | 2.1% |
| `grep` | 288 | 2 | 0 | 0.7% |
| `write` | 236 | 2 | 0 | 0.8% |
| `fetch` | 210 | 31 | 0 | 14.8% |
| `get_issue` | 101 | 0 | 0 | 0% |
| `get_check_runs` | 100 | 5 | 0 | 5% |
| `list` | 99 | 1 | 0 | 1% |
| `get_pr` | 92 | 0 | 0 | 0% |
| `get_issue_comments` | 90 | 0 | 0 | 0% |
| `check_merge_readiness` | 77 | 0 | 0 | 0% |
| `commit_and_push` | 71 | 5 | 0 | 7% |
| `load_skill` | 69 | 0 | 0 | 0% |
| `create_pr` | 60 | 16 | 0 | 26.7% |
| `get_branch` | 59 | 0 | 0 | 0% |
| `get_pr_diff` | 52 | 0 | 0 | 0% |
| `get_pr_reviews` | 45 | 0 | 0 | 0% |
| `glob` | 39 | 0 | 0 | 0% |
| `merge_pr` | 33 | 2 | 0 | 6.1% |
| `update_pr` | 31 | 1 | 0 | 3.2% |
| `list_pr_review_comments` | 30 | 0 | 0 | 0% |
| `request_close_issue` | 30 | 0 | 0 | 0% |
| `create_sub_issue` | 29 | 1 | 0 | 3.4% |
| `launch_sub_agent` | 17 | 0 | 0 | 0% |
| `list_prs` | 15 | 0 | 0 | 0% |
| `search_issues` | 13 | 0 | 0 | 0% |
| `delegate` | 9 | 0 | 0 | 0% |
| `publish_draft` | 9 | 0 | 0 | 0% |
| `merge_base_into_branch` | 8 | 0 | 0 | 0% |
| `attach_file` | 7 | 7 | 0 | 100% |
| `sync_branch` | 6 | 1 | 0 | 16.7% |
| `create_root_issue` | 4 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `search_code` | 2 | 0 | 0 | 0% |
| `delegate_readonly` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 1,351 | 65.8% |
| `edit` | 293 | 14.3% |
| `search` | 222 | 10.8% |
| `open` | 102 | 5% |
| `verify` | 84 | 4.1% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 55 | 79.7% |
| `environment` | 4 | 5.8% |
| `pipeline-setup` | 3 | 4.3% |
| `visual-design` | 3 | 4.3% |
| `web-search` | 2 | 2.9% |
| `invariant-shape` | 1 | 1.4% |
| `vector-design` | 1 | 1.4% |

## Last 30 days

89 sessions.

**Ran to an end without a report:** 28 of 86 sessions whose last run the core recorded as `completed` — 32.6%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**207,238,680 tokens** over 103 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.9% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,005,227 | 3,261,835 | 14,247,195 | 39,466,498 | 207,238,680 |
| messages per session | 111 | 241 | 630 | 630 | 11,309 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 32 | 36% |
| `reviewer` | 29 | 32.6% |
| `atomaton` | 26 | 29.2% |
| `architect` | 1 | 1.1% |
| `designer` | 1 | 1.1% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 2,052 | 82 | 56 | 4% |
| `read` | 1,242 | 15 | 0 | 1.2% |
| `edit` | 467 | 10 | 0 | 2.1% |
| `grep` | 288 | 2 | 0 | 0.7% |
| `write` | 236 | 2 | 0 | 0.8% |
| `fetch` | 210 | 31 | 0 | 14.8% |
| `get_issue` | 101 | 0 | 0 | 0% |
| `get_check_runs` | 100 | 5 | 0 | 5% |
| `list` | 99 | 1 | 0 | 1% |
| `get_pr` | 92 | 0 | 0 | 0% |
| `get_issue_comments` | 90 | 0 | 0 | 0% |
| `check_merge_readiness` | 77 | 0 | 0 | 0% |
| `commit_and_push` | 71 | 5 | 0 | 7% |
| `load_skill` | 69 | 0 | 0 | 0% |
| `create_pr` | 60 | 16 | 0 | 26.7% |
| `get_branch` | 59 | 0 | 0 | 0% |
| `get_pr_diff` | 52 | 0 | 0 | 0% |
| `get_pr_reviews` | 45 | 0 | 0 | 0% |
| `glob` | 39 | 0 | 0 | 0% |
| `merge_pr` | 33 | 2 | 0 | 6.1% |
| `update_pr` | 31 | 1 | 0 | 3.2% |
| `list_pr_review_comments` | 30 | 0 | 0 | 0% |
| `request_close_issue` | 30 | 0 | 0 | 0% |
| `create_sub_issue` | 29 | 1 | 0 | 3.4% |
| `launch_sub_agent` | 17 | 0 | 0 | 0% |
| `list_prs` | 15 | 0 | 0 | 0% |
| `search_issues` | 13 | 0 | 0 | 0% |
| `delegate` | 9 | 0 | 0 | 0% |
| `publish_draft` | 9 | 0 | 0 | 0% |
| `merge_base_into_branch` | 8 | 0 | 0 | 0% |
| `attach_file` | 7 | 7 | 0 | 100% |
| `sync_branch` | 6 | 1 | 0 | 16.7% |
| `create_root_issue` | 4 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `search_code` | 2 | 0 | 0 | 0% |
| `delegate_readonly` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 1,351 | 65.8% |
| `edit` | 293 | 14.3% |
| `search` | 222 | 10.8% |
| `open` | 102 | 5% |
| `verify` | 84 | 4.1% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 55 | 79.7% |
| `environment` | 4 | 5.8% |
| `pipeline-setup` | 3 | 4.3% |
| `visual-design` | 3 | 4.3% |
| `web-search` | 2 | 2.9% |
| `invariant-shape` | 1 | 1.4% |
| `vector-design` | 1 | 1.4% |

## Last year

89 sessions.

**Ran to an end without a report:** 28 of 86 sessions whose last run the core recorded as `completed` — 32.6%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**207,238,680 tokens** over 103 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.9% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,005,227 | 3,261,835 | 14,247,195 | 39,466,498 | 207,238,680 |
| messages per session | 111 | 241 | 630 | 630 | 11,309 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 32 | 36% |
| `reviewer` | 29 | 32.6% |
| `atomaton` | 26 | 29.2% |
| `architect` | 1 | 1.1% |
| `designer` | 1 | 1.1% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 2,052 | 82 | 56 | 4% |
| `read` | 1,242 | 15 | 0 | 1.2% |
| `edit` | 467 | 10 | 0 | 2.1% |
| `grep` | 288 | 2 | 0 | 0.7% |
| `write` | 236 | 2 | 0 | 0.8% |
| `fetch` | 210 | 31 | 0 | 14.8% |
| `get_issue` | 101 | 0 | 0 | 0% |
| `get_check_runs` | 100 | 5 | 0 | 5% |
| `list` | 99 | 1 | 0 | 1% |
| `get_pr` | 92 | 0 | 0 | 0% |
| `get_issue_comments` | 90 | 0 | 0 | 0% |
| `check_merge_readiness` | 77 | 0 | 0 | 0% |
| `commit_and_push` | 71 | 5 | 0 | 7% |
| `load_skill` | 69 | 0 | 0 | 0% |
| `create_pr` | 60 | 16 | 0 | 26.7% |
| `get_branch` | 59 | 0 | 0 | 0% |
| `get_pr_diff` | 52 | 0 | 0 | 0% |
| `get_pr_reviews` | 45 | 0 | 0 | 0% |
| `glob` | 39 | 0 | 0 | 0% |
| `merge_pr` | 33 | 2 | 0 | 6.1% |
| `update_pr` | 31 | 1 | 0 | 3.2% |
| `list_pr_review_comments` | 30 | 0 | 0 | 0% |
| `request_close_issue` | 30 | 0 | 0 | 0% |
| `create_sub_issue` | 29 | 1 | 0 | 3.4% |
| `launch_sub_agent` | 17 | 0 | 0 | 0% |
| `list_prs` | 15 | 0 | 0 | 0% |
| `search_issues` | 13 | 0 | 0 | 0% |
| `delegate` | 9 | 0 | 0 | 0% |
| `publish_draft` | 9 | 0 | 0 | 0% |
| `merge_base_into_branch` | 8 | 0 | 0 | 0% |
| `attach_file` | 7 | 7 | 0 | 100% |
| `sync_branch` | 6 | 1 | 0 | 16.7% |
| `create_root_issue` | 4 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `search_code` | 2 | 0 | 0 | 0% |
| `delegate_readonly` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 1,351 | 65.8% |
| `edit` | 293 | 14.3% |
| `search` | 222 | 10.8% |
| `open` | 102 | 5% |
| `verify` | 84 | 4.1% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 55 | 79.7% |
| `environment` | 4 | 5.8% |
| `pipeline-setup` | 3 | 4.3% |
| `visual-design` | 3 | 4.3% |
| `web-search` | 2 | 2.9% |
| `invariant-shape` | 1 | 1.4% |
| `vector-design` | 1 | 1.4% |

## All time

92 sessions.

**Ran to an end without a report:** 28 of 86 sessions whose last run the core recorded as `completed` — 32.6%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 3 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**207,238,680 tokens** over 103 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.9% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,005,227 | 3,261,835 | 14,247,195 | 39,466,498 | 207,238,680 |
| messages per session | 107 | 237 | 630 | 630 | 11,318 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 35 | 38% |
| `reviewer` | 29 | 31.5% |
| `atomaton` | 26 | 28.3% |
| `architect` | 1 | 1.1% |
| `designer` | 1 | 1.1% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 2,052 | 82 | 56 | 4% |
| `read` | 1,242 | 15 | 0 | 1.2% |
| `edit` | 467 | 10 | 0 | 2.1% |
| `grep` | 288 | 2 | 0 | 0.7% |
| `write` | 236 | 2 | 0 | 0.8% |
| `fetch` | 210 | 31 | 0 | 14.8% |
| `get_issue` | 101 | 0 | 0 | 0% |
| `get_check_runs` | 100 | 5 | 0 | 5% |
| `list` | 99 | 1 | 0 | 1% |
| `get_pr` | 92 | 0 | 0 | 0% |
| `get_issue_comments` | 90 | 0 | 0 | 0% |
| `check_merge_readiness` | 77 | 0 | 0 | 0% |
| `commit_and_push` | 71 | 5 | 0 | 7% |
| `load_skill` | 69 | 0 | 0 | 0% |
| `create_pr` | 60 | 16 | 0 | 26.7% |
| `get_branch` | 59 | 0 | 0 | 0% |
| `get_pr_diff` | 52 | 0 | 0 | 0% |
| `get_pr_reviews` | 45 | 0 | 0 | 0% |
| `glob` | 39 | 0 | 0 | 0% |
| `merge_pr` | 33 | 2 | 0 | 6.1% |
| `update_pr` | 31 | 1 | 0 | 3.2% |
| `list_pr_review_comments` | 30 | 0 | 0 | 0% |
| `request_close_issue` | 30 | 0 | 0 | 0% |
| `create_sub_issue` | 29 | 1 | 0 | 3.4% |
| `launch_sub_agent` | 17 | 0 | 0 | 0% |
| `list_prs` | 15 | 0 | 0 | 0% |
| `search_issues` | 13 | 0 | 0 | 0% |
| `delegate` | 9 | 0 | 0 | 0% |
| `publish_draft` | 9 | 0 | 0 | 0% |
| `merge_base_into_branch` | 8 | 0 | 0 | 0% |
| `attach_file` | 7 | 7 | 0 | 100% |
| `sync_branch` | 6 | 1 | 0 | 16.7% |
| `create_root_issue` | 4 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `search_code` | 2 | 0 | 0 | 0% |
| `delegate_readonly` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 1,351 | 65.8% |
| `edit` | 293 | 14.3% |
| `search` | 222 | 10.8% |
| `open` | 102 | 5% |
| `verify` | 84 | 4.1% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 55 | 79.7% |
| `environment` | 4 | 5.8% |
| `pipeline-setup` | 3 | 4.3% |
| `visual-design` | 3 | 4.3% |
| `web-search` | 2 | 2.9% |
| `invariant-shape` | 1 | 1.4% |
| `vector-design` | 1 | 1.4% |

## Degraded answers

A tool can answer and report that it answered badly — a search that came back unranked, a log that went nowhere. The call succeeded, so it is neither a failure nor a refusal, and it is easy for one of these to run for months with nobody reading it. **Read `last seen` before `reports`**: an old count is a fixed fault. That date is when the session file was last written, which is the run that touched it last and not necessarily the run that reported the problem — so it errs recent.

Nothing reported a problem alongside an answer.

## Never used

Over all time, because something used once a year is still used. Each of these sits in the prompt of every run and returns nothing.

Every declared server has been called at least once.

Skills never loaded:

- `agent-prompt-surface`
- `customer-doc`
- `gh-actions-surface`
- `on-demand-audit`
- `secrets-in-a-check`
