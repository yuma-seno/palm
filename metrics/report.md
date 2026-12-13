# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-13.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 1,077 | 1.5% | 134 | 5,040 | 13 | 9.4 |
| Last 30 days | 1,077 | 1.5% | 134 | 5,040 | 13 | 9.4 |
| Last year | 1,077 | 1.5% | 134 | 5,040 | 13 | 9.4 |
| All time | 1,077 | 1.5% | 134 | 5,040 | 13 | 9.4 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 1,061 |
| `stopped` | 9 |
| `failed` | 7 |

## Last 7 days

361 sessions.

**Ran to an end without a report:** 122 of 355 sessions whose last run the core recorded as `completed` — 34.4%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**947,519,327 tokens** over 423 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.3% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,211,702 | 4,988,728 | 11,574,110 | 68,943,594 | 947,519,327 |
| messages per session | 116 | 243 | 419 | 715 | 48,004 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 125 | 34.6% |
| `engineer` | 121 | 33.5% |
| `atomaton` | 87 | 24.1% |
| `designer` | 25 | 6.9% |
| `architect` | 3 | 0.8% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 9,557 | 349 | 184 | 3.7% |
| `read` | 5,835 | 52 | 0 | 0.9% |
| `edit` | 1,784 | 31 | 0 | 1.7% |
| `grep` | 1,668 | 16 | 0 | 1% |
| `fetch` | 577 | 97 | 0 | 16.8% |
| `write` | 451 | 9 | 0 | 2% |
| `get_check_runs` | 383 | 11 | 0 | 2.9% |
| `get_pr` | 326 | 1 | 0 | 0.3% |
| `get_issue` | 324 | 2 | 0 | 0.6% |
| `get_issue_comments` | 314 | 2 | 0 | 0.6% |
| `check_merge_readiness` | 305 | 0 | 0 | 0% |
| `commit_and_push` | 280 | 19 | 0 | 6.8% |
| `list` | 271 | 4 | 0 | 1.5% |
| `load_skill` | 238 | 0 | 0 | 0% |
| `get_pr_diff` | 211 | 0 | 0 | 0% |
| `get_branch` | 210 | 2 | 0 | 1% |
| `create_pr` | 193 | 29 | 0 | 15% |
| `get_pr_reviews` | 151 | 0 | 0 | 0% |
| `glob` | 134 | 0 | 0 | 0% |
| `request_close_issue` | 129 | 0 | 0 | 0% |
| `merge_pr` | 127 | 2 | 0 | 1.6% |
| `update_pr` | 103 | 2 | 0 | 1.9% |
| `list_pr_review_comments` | 89 | 1 | 0 | 1.1% |
| `create_sub_issue` | 83 | 4 | 0 | 4.8% |
| `publish_draft` | 77 | 0 | 0 | 0% |
| `launch_sub_agent` | 54 | 1 | 0 | 1.9% |
| `search_issues` | 51 | 0 | 0 | 0% |
| `list_prs` | 42 | 0 | 0 | 0% |
| `merge_base_into_branch` | 34 | 1 | 0 | 2.9% |
| `search_code` | 23 | 0 | 0 | 0% |
| `delegate` | 21 | 1 | 0 | 4.8% |
| `create_root_issue` | 19 | 0 | 0 | 0% |
| `sync_branch` | 19 | 4 | 0 | 21.1% |
| `search_remote_code` | 12 | 4 | 0 | 33.3% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `list_issues` | 7 | 0 | 0 | 0% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `delegate_large` | 5 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 6,398 | 66.9% |
| `edit` | 1,513 | 15.8% |
| `search` | 874 | 9.1% |
| `open` | 495 | 5.2% |
| `verify` | 277 | 2.9% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 201 | 84.5% |
| `vector-design` | 10 | 4.2% |
| `environment` | 9 | 3.8% |
| `web-search` | 8 | 3.4% |
| `visual-design` | 5 | 2.1% |
| `pipeline-setup` | 3 | 1.3% |
| `invariant-shape` | 2 | 0.8% |

## Last 30 days

361 sessions.

**Ran to an end without a report:** 122 of 355 sessions whose last run the core recorded as `completed` — 34.4%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**947,519,327 tokens** over 423 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.3% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,211,702 | 4,988,728 | 11,574,110 | 68,943,594 | 947,519,327 |
| messages per session | 116 | 243 | 419 | 715 | 48,004 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 125 | 34.6% |
| `engineer` | 121 | 33.5% |
| `atomaton` | 87 | 24.1% |
| `designer` | 25 | 6.9% |
| `architect` | 3 | 0.8% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 9,557 | 349 | 184 | 3.7% |
| `read` | 5,835 | 52 | 0 | 0.9% |
| `edit` | 1,784 | 31 | 0 | 1.7% |
| `grep` | 1,668 | 16 | 0 | 1% |
| `fetch` | 577 | 97 | 0 | 16.8% |
| `write` | 451 | 9 | 0 | 2% |
| `get_check_runs` | 383 | 11 | 0 | 2.9% |
| `get_pr` | 326 | 1 | 0 | 0.3% |
| `get_issue` | 324 | 2 | 0 | 0.6% |
| `get_issue_comments` | 314 | 2 | 0 | 0.6% |
| `check_merge_readiness` | 305 | 0 | 0 | 0% |
| `commit_and_push` | 280 | 19 | 0 | 6.8% |
| `list` | 271 | 4 | 0 | 1.5% |
| `load_skill` | 238 | 0 | 0 | 0% |
| `get_pr_diff` | 211 | 0 | 0 | 0% |
| `get_branch` | 210 | 2 | 0 | 1% |
| `create_pr` | 193 | 29 | 0 | 15% |
| `get_pr_reviews` | 151 | 0 | 0 | 0% |
| `glob` | 134 | 0 | 0 | 0% |
| `request_close_issue` | 129 | 0 | 0 | 0% |
| `merge_pr` | 127 | 2 | 0 | 1.6% |
| `update_pr` | 103 | 2 | 0 | 1.9% |
| `list_pr_review_comments` | 89 | 1 | 0 | 1.1% |
| `create_sub_issue` | 83 | 4 | 0 | 4.8% |
| `publish_draft` | 77 | 0 | 0 | 0% |
| `launch_sub_agent` | 54 | 1 | 0 | 1.9% |
| `search_issues` | 51 | 0 | 0 | 0% |
| `list_prs` | 42 | 0 | 0 | 0% |
| `merge_base_into_branch` | 34 | 1 | 0 | 2.9% |
| `search_code` | 23 | 0 | 0 | 0% |
| `delegate` | 21 | 1 | 0 | 4.8% |
| `create_root_issue` | 19 | 0 | 0 | 0% |
| `sync_branch` | 19 | 4 | 0 | 21.1% |
| `search_remote_code` | 12 | 4 | 0 | 33.3% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `list_issues` | 7 | 0 | 0 | 0% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `delegate_large` | 5 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 6,398 | 66.9% |
| `edit` | 1,513 | 15.8% |
| `search` | 874 | 9.1% |
| `open` | 495 | 5.2% |
| `verify` | 277 | 2.9% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 201 | 84.5% |
| `vector-design` | 10 | 4.2% |
| `environment` | 9 | 3.8% |
| `web-search` | 8 | 3.4% |
| `visual-design` | 5 | 2.1% |
| `pipeline-setup` | 3 | 1.3% |
| `invariant-shape` | 2 | 0.8% |

## Last year

361 sessions.

**Ran to an end without a report:** 122 of 355 sessions whose last run the core recorded as `completed` — 34.4%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**947,519,327 tokens** over 423 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.3% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,211,702 | 4,988,728 | 11,574,110 | 68,943,594 | 947,519,327 |
| messages per session | 116 | 243 | 419 | 715 | 48,004 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 125 | 34.6% |
| `engineer` | 121 | 33.5% |
| `atomaton` | 87 | 24.1% |
| `designer` | 25 | 6.9% |
| `architect` | 3 | 0.8% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 9,557 | 349 | 184 | 3.7% |
| `read` | 5,835 | 52 | 0 | 0.9% |
| `edit` | 1,784 | 31 | 0 | 1.7% |
| `grep` | 1,668 | 16 | 0 | 1% |
| `fetch` | 577 | 97 | 0 | 16.8% |
| `write` | 451 | 9 | 0 | 2% |
| `get_check_runs` | 383 | 11 | 0 | 2.9% |
| `get_pr` | 326 | 1 | 0 | 0.3% |
| `get_issue` | 324 | 2 | 0 | 0.6% |
| `get_issue_comments` | 314 | 2 | 0 | 0.6% |
| `check_merge_readiness` | 305 | 0 | 0 | 0% |
| `commit_and_push` | 280 | 19 | 0 | 6.8% |
| `list` | 271 | 4 | 0 | 1.5% |
| `load_skill` | 238 | 0 | 0 | 0% |
| `get_pr_diff` | 211 | 0 | 0 | 0% |
| `get_branch` | 210 | 2 | 0 | 1% |
| `create_pr` | 193 | 29 | 0 | 15% |
| `get_pr_reviews` | 151 | 0 | 0 | 0% |
| `glob` | 134 | 0 | 0 | 0% |
| `request_close_issue` | 129 | 0 | 0 | 0% |
| `merge_pr` | 127 | 2 | 0 | 1.6% |
| `update_pr` | 103 | 2 | 0 | 1.9% |
| `list_pr_review_comments` | 89 | 1 | 0 | 1.1% |
| `create_sub_issue` | 83 | 4 | 0 | 4.8% |
| `publish_draft` | 77 | 0 | 0 | 0% |
| `launch_sub_agent` | 54 | 1 | 0 | 1.9% |
| `search_issues` | 51 | 0 | 0 | 0% |
| `list_prs` | 42 | 0 | 0 | 0% |
| `merge_base_into_branch` | 34 | 1 | 0 | 2.9% |
| `search_code` | 23 | 0 | 0 | 0% |
| `delegate` | 21 | 1 | 0 | 4.8% |
| `create_root_issue` | 19 | 0 | 0 | 0% |
| `sync_branch` | 19 | 4 | 0 | 21.1% |
| `search_remote_code` | 12 | 4 | 0 | 33.3% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `list_issues` | 7 | 0 | 0 | 0% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `delegate_large` | 5 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 6,398 | 66.9% |
| `edit` | 1,513 | 15.8% |
| `search` | 874 | 9.1% |
| `open` | 495 | 5.2% |
| `verify` | 277 | 2.9% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 201 | 84.5% |
| `vector-design` | 10 | 4.2% |
| `environment` | 9 | 3.8% |
| `web-search` | 8 | 3.4% |
| `visual-design` | 5 | 2.1% |
| `pipeline-setup` | 3 | 1.3% |
| `invariant-shape` | 2 | 0.8% |

## All time

391 sessions.

**Ran to an end without a report:** 122 of 355 sessions whose last run the core recorded as `completed` — 34.4%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 30 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**947,519,327 tokens** over 423 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.3% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,211,702 | 4,988,728 | 11,574,110 | 68,943,594 | 947,519,327 |
| messages per session | 109 | 241 | 419 | 715 | 48,170 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 148 | 37.9% |
| `reviewer` | 127 | 32.5% |
| `atomaton` | 87 | 22.3% |
| `designer` | 26 | 6.6% |
| `architect` | 3 | 0.8% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 9,557 | 349 | 184 | 3.7% |
| `read` | 5,835 | 52 | 0 | 0.9% |
| `edit` | 1,784 | 31 | 0 | 1.7% |
| `grep` | 1,668 | 16 | 0 | 1% |
| `fetch` | 577 | 97 | 0 | 16.8% |
| `write` | 451 | 9 | 0 | 2% |
| `get_check_runs` | 383 | 11 | 0 | 2.9% |
| `get_pr` | 326 | 1 | 0 | 0.3% |
| `get_issue` | 324 | 2 | 0 | 0.6% |
| `get_issue_comments` | 314 | 2 | 0 | 0.6% |
| `check_merge_readiness` | 305 | 0 | 0 | 0% |
| `commit_and_push` | 280 | 19 | 0 | 6.8% |
| `list` | 271 | 4 | 0 | 1.5% |
| `load_skill` | 238 | 0 | 0 | 0% |
| `get_pr_diff` | 211 | 0 | 0 | 0% |
| `get_branch` | 210 | 2 | 0 | 1% |
| `create_pr` | 193 | 29 | 0 | 15% |
| `get_pr_reviews` | 151 | 0 | 0 | 0% |
| `glob` | 134 | 0 | 0 | 0% |
| `request_close_issue` | 129 | 0 | 0 | 0% |
| `merge_pr` | 127 | 2 | 0 | 1.6% |
| `update_pr` | 103 | 2 | 0 | 1.9% |
| `list_pr_review_comments` | 89 | 1 | 0 | 1.1% |
| `create_sub_issue` | 83 | 4 | 0 | 4.8% |
| `publish_draft` | 77 | 0 | 0 | 0% |
| `launch_sub_agent` | 54 | 1 | 0 | 1.9% |
| `search_issues` | 51 | 0 | 0 | 0% |
| `list_prs` | 42 | 0 | 0 | 0% |
| `merge_base_into_branch` | 34 | 1 | 0 | 2.9% |
| `search_code` | 23 | 0 | 0 | 0% |
| `delegate` | 21 | 1 | 0 | 4.8% |
| `create_root_issue` | 19 | 0 | 0 | 0% |
| `sync_branch` | 19 | 4 | 0 | 21.1% |
| `search_remote_code` | 12 | 4 | 0 | 33.3% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `list_issues` | 7 | 0 | 0 | 0% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `delegate_large` | 5 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 6,398 | 66.9% |
| `edit` | 1,513 | 15.8% |
| `search` | 874 | 9.1% |
| `open` | 495 | 5.2% |
| `verify` | 277 | 2.9% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 201 | 84.5% |
| `vector-design` | 10 | 4.2% |
| `environment` | 9 | 3.8% |
| `web-search` | 8 | 3.4% |
| `visual-design` | 5 | 2.1% |
| `pipeline-setup` | 3 | 1.3% |
| `invariant-shape` | 2 | 0.8% |

## Degraded answers

A tool can answer and report that it answered badly — a search that came back unranked, a log that went nowhere. The call succeeded, so it is neither a failure nor a refusal, and it is easy for one of these to run for months with nobody reading it. **Read `last seen` before `reports`**: an old count is a fixed fault. That date is when the session file was last written, which is the run that touched it last and not necessarily the run that reported the problem — so it errs recent.

| last seen | server | reports | sessions | problem |
| --- | --- | ---: | ---: | --- |
| 2026-12-13 | `search` | 1 | 1 | reranking failed (EACCES); these results are first-stage ordered, not reranked |

## Never used

Over all time, because something used once a year is still used. Each of these sits in the prompt of every run and returns nothing.

Every declared server has been called at least once.

Skills never loaded:

- `agent-prompt-surface`
- `customer-doc`
- `gh-actions-surface`
- `on-demand-audit`
- `secrets-in-a-check`
