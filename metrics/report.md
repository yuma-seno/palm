# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-12.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 676 | 1.5% | 137 | 5,040 | 12 | 9.8 |
| Last 30 days | 676 | 1.5% | 137 | 5,040 | 12 | 9.8 |
| Last year | 676 | 1.5% | 137 | 5,040 | 12 | 9.8 |
| All time | 676 | 1.5% | 137 | 5,040 | 12 | 9.8 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 666 |
| `stopped` | 6 |
| `failed` | 4 |

## Last 7 days

216 sessions.

**Ran to an end without a report:** 72 of 211 sessions whose last run the core recorded as `completed` — 34.1%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**582,175,574 tokens** over 240 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,316,695 | 4,988,728 | 14,247,195 | 68,943,594 | 582,175,574 |
| messages per session | 111 | 241 | 437 | 715 | 28,507 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 74 | 34.3% |
| `engineer` | 73 | 33.8% |
| `atomaton` | 52 | 24.1% |
| `designer` | 14 | 6.5% |
| `architect` | 3 | 1.4% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 5,344 | 206 | 124 | 3.9% |
| `read` | 3,461 | 34 | 0 | 1% |
| `edit` | 1,161 | 19 | 0 | 1.6% |
| `grep` | 864 | 7 | 0 | 0.8% |
| `fetch` | 457 | 83 | 0 | 18.2% |
| `write` | 348 | 5 | 0 | 1.4% |
| `get_check_runs` | 227 | 11 | 0 | 4.8% |
| `get_issue` | 219 | 2 | 0 | 0.9% |
| `get_issue_comments` | 210 | 2 | 0 | 1% |
| `get_pr` | 204 | 1 | 0 | 0.5% |
| `list` | 202 | 2 | 0 | 1% |
| `check_merge_readiness` | 172 | 0 | 0 | 0% |
| `commit_and_push` | 167 | 16 | 0 | 9.6% |
| `load_skill` | 158 | 0 | 0 | 0% |
| `get_branch` | 131 | 0 | 0 | 0% |
| `get_pr_diff` | 123 | 0 | 0 | 0% |
| `create_pr` | 119 | 21 | 0 | 17.6% |
| `get_pr_reviews` | 94 | 0 | 0 | 0% |
| `glob` | 86 | 0 | 0 | 0% |
| `merge_pr` | 73 | 2 | 0 | 2.7% |
| `request_close_issue` | 72 | 0 | 0 | 0% |
| `create_sub_issue` | 63 | 4 | 0 | 6.3% |
| `update_pr` | 58 | 1 | 0 | 1.7% |
| `list_pr_review_comments` | 57 | 1 | 0 | 1.8% |
| `publish_draft` | 45 | 0 | 0 | 0% |
| `launch_sub_agent` | 42 | 0 | 0 | 0% |
| `search_issues` | 36 | 0 | 0 | 0% |
| `list_prs` | 28 | 0 | 0 | 0% |
| `delegate` | 14 | 0 | 0 | 0% |
| `sync_branch` | 14 | 4 | 0 | 28.6% |
| `create_root_issue` | 13 | 0 | 0 | 0% |
| `merge_base_into_branch` | 12 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `search_code` | 11 | 0 | 0 | 0% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `list_issues` | 4 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `search_remote_code` | 4 | 1 | 0 | 25% |
| `delegate_large` | 3 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 3,588 | 67.1% |
| `edit` | 858 | 16.1% |
| `search` | 501 | 9.4% |
| `open` | 240 | 4.5% |
| `verify` | 157 | 2.9% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 129 | 81.6% |
| `environment` | 7 | 4.4% |
| `vector-design` | 7 | 4.4% |
| `web-search` | 6 | 3.8% |
| `visual-design` | 5 | 3.2% |
| `pipeline-setup` | 3 | 1.9% |
| `invariant-shape` | 1 | 0.6% |

## Last 30 days

216 sessions.

**Ran to an end without a report:** 72 of 211 sessions whose last run the core recorded as `completed` — 34.1%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**582,175,574 tokens** over 240 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,316,695 | 4,988,728 | 14,247,195 | 68,943,594 | 582,175,574 |
| messages per session | 111 | 241 | 437 | 715 | 28,507 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 74 | 34.3% |
| `engineer` | 73 | 33.8% |
| `atomaton` | 52 | 24.1% |
| `designer` | 14 | 6.5% |
| `architect` | 3 | 1.4% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 5,344 | 206 | 124 | 3.9% |
| `read` | 3,461 | 34 | 0 | 1% |
| `edit` | 1,161 | 19 | 0 | 1.6% |
| `grep` | 864 | 7 | 0 | 0.8% |
| `fetch` | 457 | 83 | 0 | 18.2% |
| `write` | 348 | 5 | 0 | 1.4% |
| `get_check_runs` | 227 | 11 | 0 | 4.8% |
| `get_issue` | 219 | 2 | 0 | 0.9% |
| `get_issue_comments` | 210 | 2 | 0 | 1% |
| `get_pr` | 204 | 1 | 0 | 0.5% |
| `list` | 202 | 2 | 0 | 1% |
| `check_merge_readiness` | 172 | 0 | 0 | 0% |
| `commit_and_push` | 167 | 16 | 0 | 9.6% |
| `load_skill` | 158 | 0 | 0 | 0% |
| `get_branch` | 131 | 0 | 0 | 0% |
| `get_pr_diff` | 123 | 0 | 0 | 0% |
| `create_pr` | 119 | 21 | 0 | 17.6% |
| `get_pr_reviews` | 94 | 0 | 0 | 0% |
| `glob` | 86 | 0 | 0 | 0% |
| `merge_pr` | 73 | 2 | 0 | 2.7% |
| `request_close_issue` | 72 | 0 | 0 | 0% |
| `create_sub_issue` | 63 | 4 | 0 | 6.3% |
| `update_pr` | 58 | 1 | 0 | 1.7% |
| `list_pr_review_comments` | 57 | 1 | 0 | 1.8% |
| `publish_draft` | 45 | 0 | 0 | 0% |
| `launch_sub_agent` | 42 | 0 | 0 | 0% |
| `search_issues` | 36 | 0 | 0 | 0% |
| `list_prs` | 28 | 0 | 0 | 0% |
| `delegate` | 14 | 0 | 0 | 0% |
| `sync_branch` | 14 | 4 | 0 | 28.6% |
| `create_root_issue` | 13 | 0 | 0 | 0% |
| `merge_base_into_branch` | 12 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `search_code` | 11 | 0 | 0 | 0% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `list_issues` | 4 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `search_remote_code` | 4 | 1 | 0 | 25% |
| `delegate_large` | 3 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 3,588 | 67.1% |
| `edit` | 858 | 16.1% |
| `search` | 501 | 9.4% |
| `open` | 240 | 4.5% |
| `verify` | 157 | 2.9% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 129 | 81.6% |
| `environment` | 7 | 4.4% |
| `vector-design` | 7 | 4.4% |
| `web-search` | 6 | 3.8% |
| `visual-design` | 5 | 3.2% |
| `pipeline-setup` | 3 | 1.9% |
| `invariant-shape` | 1 | 0.6% |

## Last year

216 sessions.

**Ran to an end without a report:** 72 of 211 sessions whose last run the core recorded as `completed` — 34.1%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**582,175,574 tokens** over 240 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,316,695 | 4,988,728 | 14,247,195 | 68,943,594 | 582,175,574 |
| messages per session | 111 | 241 | 437 | 715 | 28,507 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 74 | 34.3% |
| `engineer` | 73 | 33.8% |
| `atomaton` | 52 | 24.1% |
| `designer` | 14 | 6.5% |
| `architect` | 3 | 1.4% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 5,344 | 206 | 124 | 3.9% |
| `read` | 3,461 | 34 | 0 | 1% |
| `edit` | 1,161 | 19 | 0 | 1.6% |
| `grep` | 864 | 7 | 0 | 0.8% |
| `fetch` | 457 | 83 | 0 | 18.2% |
| `write` | 348 | 5 | 0 | 1.4% |
| `get_check_runs` | 227 | 11 | 0 | 4.8% |
| `get_issue` | 219 | 2 | 0 | 0.9% |
| `get_issue_comments` | 210 | 2 | 0 | 1% |
| `get_pr` | 204 | 1 | 0 | 0.5% |
| `list` | 202 | 2 | 0 | 1% |
| `check_merge_readiness` | 172 | 0 | 0 | 0% |
| `commit_and_push` | 167 | 16 | 0 | 9.6% |
| `load_skill` | 158 | 0 | 0 | 0% |
| `get_branch` | 131 | 0 | 0 | 0% |
| `get_pr_diff` | 123 | 0 | 0 | 0% |
| `create_pr` | 119 | 21 | 0 | 17.6% |
| `get_pr_reviews` | 94 | 0 | 0 | 0% |
| `glob` | 86 | 0 | 0 | 0% |
| `merge_pr` | 73 | 2 | 0 | 2.7% |
| `request_close_issue` | 72 | 0 | 0 | 0% |
| `create_sub_issue` | 63 | 4 | 0 | 6.3% |
| `update_pr` | 58 | 1 | 0 | 1.7% |
| `list_pr_review_comments` | 57 | 1 | 0 | 1.8% |
| `publish_draft` | 45 | 0 | 0 | 0% |
| `launch_sub_agent` | 42 | 0 | 0 | 0% |
| `search_issues` | 36 | 0 | 0 | 0% |
| `list_prs` | 28 | 0 | 0 | 0% |
| `delegate` | 14 | 0 | 0 | 0% |
| `sync_branch` | 14 | 4 | 0 | 28.6% |
| `create_root_issue` | 13 | 0 | 0 | 0% |
| `merge_base_into_branch` | 12 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `search_code` | 11 | 0 | 0 | 0% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `list_issues` | 4 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `search_remote_code` | 4 | 1 | 0 | 25% |
| `delegate_large` | 3 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 3,588 | 67.1% |
| `edit` | 858 | 16.1% |
| `search` | 501 | 9.4% |
| `open` | 240 | 4.5% |
| `verify` | 157 | 2.9% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 129 | 81.6% |
| `environment` | 7 | 4.4% |
| `vector-design` | 7 | 4.4% |
| `web-search` | 6 | 3.8% |
| `visual-design` | 5 | 3.2% |
| `pipeline-setup` | 3 | 1.9% |
| `invariant-shape` | 1 | 0.6% |

## All time

226 sessions.

**Ran to an end without a report:** 72 of 211 sessions whose last run the core recorded as `completed` — 34.1%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 10 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**582,175,574 tokens** over 240 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,316,695 | 4,988,728 | 14,247,195 | 68,943,594 | 582,175,574 |
| messages per session | 108 | 241 | 437 | 715 | 28,578 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 82 | 36.3% |
| `reviewer` | 75 | 33.2% |
| `atomaton` | 52 | 23% |
| `designer` | 14 | 6.2% |
| `architect` | 3 | 1.3% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 5,344 | 206 | 124 | 3.9% |
| `read` | 3,461 | 34 | 0 | 1% |
| `edit` | 1,161 | 19 | 0 | 1.6% |
| `grep` | 864 | 7 | 0 | 0.8% |
| `fetch` | 457 | 83 | 0 | 18.2% |
| `write` | 348 | 5 | 0 | 1.4% |
| `get_check_runs` | 227 | 11 | 0 | 4.8% |
| `get_issue` | 219 | 2 | 0 | 0.9% |
| `get_issue_comments` | 210 | 2 | 0 | 1% |
| `get_pr` | 204 | 1 | 0 | 0.5% |
| `list` | 202 | 2 | 0 | 1% |
| `check_merge_readiness` | 172 | 0 | 0 | 0% |
| `commit_and_push` | 167 | 16 | 0 | 9.6% |
| `load_skill` | 158 | 0 | 0 | 0% |
| `get_branch` | 131 | 0 | 0 | 0% |
| `get_pr_diff` | 123 | 0 | 0 | 0% |
| `create_pr` | 119 | 21 | 0 | 17.6% |
| `get_pr_reviews` | 94 | 0 | 0 | 0% |
| `glob` | 86 | 0 | 0 | 0% |
| `merge_pr` | 73 | 2 | 0 | 2.7% |
| `request_close_issue` | 72 | 0 | 0 | 0% |
| `create_sub_issue` | 63 | 4 | 0 | 6.3% |
| `update_pr` | 58 | 1 | 0 | 1.7% |
| `list_pr_review_comments` | 57 | 1 | 0 | 1.8% |
| `publish_draft` | 45 | 0 | 0 | 0% |
| `launch_sub_agent` | 42 | 0 | 0 | 0% |
| `search_issues` | 36 | 0 | 0 | 0% |
| `list_prs` | 28 | 0 | 0 | 0% |
| `delegate` | 14 | 0 | 0 | 0% |
| `sync_branch` | 14 | 4 | 0 | 28.6% |
| `create_root_issue` | 13 | 0 | 0 | 0% |
| `merge_base_into_branch` | 12 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `search_code` | 11 | 0 | 0 | 0% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `list_issues` | 4 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `search_remote_code` | 4 | 1 | 0 | 25% |
| `delegate_large` | 3 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 3,588 | 67.1% |
| `edit` | 858 | 16.1% |
| `search` | 501 | 9.4% |
| `open` | 240 | 4.5% |
| `verify` | 157 | 2.9% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 129 | 81.6% |
| `environment` | 7 | 4.4% |
| `vector-design` | 7 | 4.4% |
| `web-search` | 6 | 3.8% |
| `visual-design` | 5 | 3.2% |
| `pipeline-setup` | 3 | 1.9% |
| `invariant-shape` | 1 | 0.6% |

## Degraded answers

A tool can answer and report that it answered badly — a search that came back unranked, a log that went nowhere. The call succeeded, so it is neither a failure nor a refusal, and it is easy for one of these to run for months with nobody reading it. **Read `last seen` before `reports`**: an old count is a fixed fault. That date is when the session file was last written, which is the run that touched it last and not necessarily the run that reported the problem — so it errs recent.

| last seen | server | reports | sessions | problem |
| --- | --- | ---: | ---: | --- |
| 2026-12-12 | `search` | 1 | 1 | reranking failed (EACCES); these results are first-stage ordered, not reranked |

## Never used

Over all time, because something used once a year is still used. Each of these sits in the prompt of every run and returns nothing.

Every declared server has been called at least once.

Skills never loaded:

- `agent-prompt-surface`
- `customer-doc`
- `gh-actions-surface`
- `on-demand-audit`
- `secrets-in-a-check`
