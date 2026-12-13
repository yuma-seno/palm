# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-13.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 1,105 | 1.4% | 134 | 5,040 | 13 | 9.4 |
| Last 30 days | 1,105 | 1.4% | 134 | 5,040 | 13 | 9.4 |
| Last year | 1,105 | 1.4% | 134 | 5,040 | 13 | 9.4 |
| All time | 1,105 | 1.4% | 134 | 5,040 | 13 | 9.4 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 1,089 |
| `stopped` | 9 |
| `failed` | 7 |

## Last 7 days

368 sessions.

**Ran to an end without a report:** 124 of 362 sessions whose last run the core recorded as `completed` — 34.3%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**974,784,032 tokens** over 432 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,216,130 | 4,988,728 | 11,574,110 | 68,943,594 | 974,784,032 |
| messages per session | 118 | 248 | 419 | 715 | 49,323 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 129 | 35.1% |
| `engineer` | 124 | 33.7% |
| `atomaton` | 87 | 23.6% |
| `designer` | 25 | 6.8% |
| `architect` | 3 | 0.8% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 9,893 | 353 | 184 | 3.6% |
| `read` | 5,976 | 52 | 0 | 0.9% |
| `edit` | 1,788 | 31 | 0 | 1.7% |
| `grep` | 1,723 | 16 | 0 | 0.9% |
| `fetch` | 598 | 99 | 0 | 16.6% |
| `write` | 451 | 9 | 0 | 2% |
| `get_check_runs` | 398 | 11 | 0 | 2.8% |
| `get_pr` | 332 | 1 | 0 | 0.3% |
| `get_issue` | 328 | 2 | 0 | 0.6% |
| `get_issue_comments` | 325 | 2 | 0 | 0.6% |
| `check_merge_readiness` | 313 | 0 | 0 | 0% |
| `commit_and_push` | 287 | 19 | 0 | 6.6% |
| `list` | 271 | 4 | 0 | 1.5% |
| `load_skill` | 243 | 0 | 0 | 0% |
| `get_pr_diff` | 218 | 0 | 0 | 0% |
| `get_branch` | 215 | 2 | 0 | 0.9% |
| `create_pr` | 197 | 29 | 0 | 14.7% |
| `get_pr_reviews` | 153 | 0 | 0 | 0% |
| `glob` | 134 | 0 | 0 | 0% |
| `request_close_issue` | 132 | 0 | 0 | 0% |
| `merge_pr` | 130 | 2 | 0 | 1.5% |
| `update_pr` | 107 | 2 | 0 | 1.9% |
| `list_pr_review_comments` | 90 | 1 | 0 | 1.1% |
| `create_sub_issue` | 83 | 4 | 0 | 4.8% |
| `publish_draft` | 77 | 0 | 0 | 0% |
| `launch_sub_agent` | 54 | 1 | 0 | 1.9% |
| `search_issues` | 51 | 0 | 0 | 0% |
| `list_prs` | 43 | 0 | 0 | 0% |
| `merge_base_into_branch` | 35 | 1 | 0 | 2.9% |
| `search_code` | 23 | 0 | 0 | 0% |
| `delegate` | 21 | 1 | 0 | 4.8% |
| `create_root_issue` | 19 | 0 | 0 | 0% |
| `sync_branch` | 19 | 4 | 0 | 21.1% |
| `search_remote_code` | 13 | 4 | 0 | 30.8% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `list_issues` | 7 | 0 | 0 | 0% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `delegate_large` | 5 | 0 | 0 | 0% |
| `delegate_readonly_large` | 4 | 2 | 0 | 50% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 6,656 | 67.3% |
| `edit` | 1,583 | 16% |
| `search` | 875 | 8.8% |
| `open` | 496 | 5% |
| `verify` | 283 | 2.9% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 206 | 84.8% |
| `vector-design` | 10 | 4.1% |
| `environment` | 9 | 3.7% |
| `web-search` | 8 | 3.3% |
| `visual-design` | 5 | 2.1% |
| `pipeline-setup` | 3 | 1.2% |
| `invariant-shape` | 2 | 0.8% |

## Last 30 days

368 sessions.

**Ran to an end without a report:** 124 of 362 sessions whose last run the core recorded as `completed` — 34.3%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**974,784,032 tokens** over 432 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,216,130 | 4,988,728 | 11,574,110 | 68,943,594 | 974,784,032 |
| messages per session | 118 | 248 | 419 | 715 | 49,323 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 129 | 35.1% |
| `engineer` | 124 | 33.7% |
| `atomaton` | 87 | 23.6% |
| `designer` | 25 | 6.8% |
| `architect` | 3 | 0.8% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 9,893 | 353 | 184 | 3.6% |
| `read` | 5,976 | 52 | 0 | 0.9% |
| `edit` | 1,788 | 31 | 0 | 1.7% |
| `grep` | 1,723 | 16 | 0 | 0.9% |
| `fetch` | 598 | 99 | 0 | 16.6% |
| `write` | 451 | 9 | 0 | 2% |
| `get_check_runs` | 398 | 11 | 0 | 2.8% |
| `get_pr` | 332 | 1 | 0 | 0.3% |
| `get_issue` | 328 | 2 | 0 | 0.6% |
| `get_issue_comments` | 325 | 2 | 0 | 0.6% |
| `check_merge_readiness` | 313 | 0 | 0 | 0% |
| `commit_and_push` | 287 | 19 | 0 | 6.6% |
| `list` | 271 | 4 | 0 | 1.5% |
| `load_skill` | 243 | 0 | 0 | 0% |
| `get_pr_diff` | 218 | 0 | 0 | 0% |
| `get_branch` | 215 | 2 | 0 | 0.9% |
| `create_pr` | 197 | 29 | 0 | 14.7% |
| `get_pr_reviews` | 153 | 0 | 0 | 0% |
| `glob` | 134 | 0 | 0 | 0% |
| `request_close_issue` | 132 | 0 | 0 | 0% |
| `merge_pr` | 130 | 2 | 0 | 1.5% |
| `update_pr` | 107 | 2 | 0 | 1.9% |
| `list_pr_review_comments` | 90 | 1 | 0 | 1.1% |
| `create_sub_issue` | 83 | 4 | 0 | 4.8% |
| `publish_draft` | 77 | 0 | 0 | 0% |
| `launch_sub_agent` | 54 | 1 | 0 | 1.9% |
| `search_issues` | 51 | 0 | 0 | 0% |
| `list_prs` | 43 | 0 | 0 | 0% |
| `merge_base_into_branch` | 35 | 1 | 0 | 2.9% |
| `search_code` | 23 | 0 | 0 | 0% |
| `delegate` | 21 | 1 | 0 | 4.8% |
| `create_root_issue` | 19 | 0 | 0 | 0% |
| `sync_branch` | 19 | 4 | 0 | 21.1% |
| `search_remote_code` | 13 | 4 | 0 | 30.8% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `list_issues` | 7 | 0 | 0 | 0% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `delegate_large` | 5 | 0 | 0 | 0% |
| `delegate_readonly_large` | 4 | 2 | 0 | 50% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 6,656 | 67.3% |
| `edit` | 1,583 | 16% |
| `search` | 875 | 8.8% |
| `open` | 496 | 5% |
| `verify` | 283 | 2.9% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 206 | 84.8% |
| `vector-design` | 10 | 4.1% |
| `environment` | 9 | 3.7% |
| `web-search` | 8 | 3.3% |
| `visual-design` | 5 | 2.1% |
| `pipeline-setup` | 3 | 1.2% |
| `invariant-shape` | 2 | 0.8% |

## Last year

368 sessions.

**Ran to an end without a report:** 124 of 362 sessions whose last run the core recorded as `completed` — 34.3%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**974,784,032 tokens** over 432 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,216,130 | 4,988,728 | 11,574,110 | 68,943,594 | 974,784,032 |
| messages per session | 118 | 248 | 419 | 715 | 49,323 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 129 | 35.1% |
| `engineer` | 124 | 33.7% |
| `atomaton` | 87 | 23.6% |
| `designer` | 25 | 6.8% |
| `architect` | 3 | 0.8% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 9,893 | 353 | 184 | 3.6% |
| `read` | 5,976 | 52 | 0 | 0.9% |
| `edit` | 1,788 | 31 | 0 | 1.7% |
| `grep` | 1,723 | 16 | 0 | 0.9% |
| `fetch` | 598 | 99 | 0 | 16.6% |
| `write` | 451 | 9 | 0 | 2% |
| `get_check_runs` | 398 | 11 | 0 | 2.8% |
| `get_pr` | 332 | 1 | 0 | 0.3% |
| `get_issue` | 328 | 2 | 0 | 0.6% |
| `get_issue_comments` | 325 | 2 | 0 | 0.6% |
| `check_merge_readiness` | 313 | 0 | 0 | 0% |
| `commit_and_push` | 287 | 19 | 0 | 6.6% |
| `list` | 271 | 4 | 0 | 1.5% |
| `load_skill` | 243 | 0 | 0 | 0% |
| `get_pr_diff` | 218 | 0 | 0 | 0% |
| `get_branch` | 215 | 2 | 0 | 0.9% |
| `create_pr` | 197 | 29 | 0 | 14.7% |
| `get_pr_reviews` | 153 | 0 | 0 | 0% |
| `glob` | 134 | 0 | 0 | 0% |
| `request_close_issue` | 132 | 0 | 0 | 0% |
| `merge_pr` | 130 | 2 | 0 | 1.5% |
| `update_pr` | 107 | 2 | 0 | 1.9% |
| `list_pr_review_comments` | 90 | 1 | 0 | 1.1% |
| `create_sub_issue` | 83 | 4 | 0 | 4.8% |
| `publish_draft` | 77 | 0 | 0 | 0% |
| `launch_sub_agent` | 54 | 1 | 0 | 1.9% |
| `search_issues` | 51 | 0 | 0 | 0% |
| `list_prs` | 43 | 0 | 0 | 0% |
| `merge_base_into_branch` | 35 | 1 | 0 | 2.9% |
| `search_code` | 23 | 0 | 0 | 0% |
| `delegate` | 21 | 1 | 0 | 4.8% |
| `create_root_issue` | 19 | 0 | 0 | 0% |
| `sync_branch` | 19 | 4 | 0 | 21.1% |
| `search_remote_code` | 13 | 4 | 0 | 30.8% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `list_issues` | 7 | 0 | 0 | 0% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `delegate_large` | 5 | 0 | 0 | 0% |
| `delegate_readonly_large` | 4 | 2 | 0 | 50% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 6,656 | 67.3% |
| `edit` | 1,583 | 16% |
| `search` | 875 | 8.8% |
| `open` | 496 | 5% |
| `verify` | 283 | 2.9% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 206 | 84.8% |
| `vector-design` | 10 | 4.1% |
| `environment` | 9 | 3.7% |
| `web-search` | 8 | 3.3% |
| `visual-design` | 5 | 2.1% |
| `pipeline-setup` | 3 | 1.2% |
| `invariant-shape` | 2 | 0.8% |

## All time

398 sessions.

**Ran to an end without a report:** 124 of 362 sessions whose last run the core recorded as `completed` — 34.3%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 30 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**974,784,032 tokens** over 432 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,216,130 | 4,988,728 | 11,574,110 | 68,943,594 | 974,784,032 |
| messages per session | 111 | 243 | 419 | 715 | 49,489 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 151 | 37.9% |
| `reviewer` | 131 | 32.9% |
| `atomaton` | 87 | 21.9% |
| `designer` | 26 | 6.5% |
| `architect` | 3 | 0.8% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 9,893 | 353 | 184 | 3.6% |
| `read` | 5,976 | 52 | 0 | 0.9% |
| `edit` | 1,788 | 31 | 0 | 1.7% |
| `grep` | 1,723 | 16 | 0 | 0.9% |
| `fetch` | 598 | 99 | 0 | 16.6% |
| `write` | 451 | 9 | 0 | 2% |
| `get_check_runs` | 398 | 11 | 0 | 2.8% |
| `get_pr` | 332 | 1 | 0 | 0.3% |
| `get_issue` | 328 | 2 | 0 | 0.6% |
| `get_issue_comments` | 325 | 2 | 0 | 0.6% |
| `check_merge_readiness` | 313 | 0 | 0 | 0% |
| `commit_and_push` | 287 | 19 | 0 | 6.6% |
| `list` | 271 | 4 | 0 | 1.5% |
| `load_skill` | 243 | 0 | 0 | 0% |
| `get_pr_diff` | 218 | 0 | 0 | 0% |
| `get_branch` | 215 | 2 | 0 | 0.9% |
| `create_pr` | 197 | 29 | 0 | 14.7% |
| `get_pr_reviews` | 153 | 0 | 0 | 0% |
| `glob` | 134 | 0 | 0 | 0% |
| `request_close_issue` | 132 | 0 | 0 | 0% |
| `merge_pr` | 130 | 2 | 0 | 1.5% |
| `update_pr` | 107 | 2 | 0 | 1.9% |
| `list_pr_review_comments` | 90 | 1 | 0 | 1.1% |
| `create_sub_issue` | 83 | 4 | 0 | 4.8% |
| `publish_draft` | 77 | 0 | 0 | 0% |
| `launch_sub_agent` | 54 | 1 | 0 | 1.9% |
| `search_issues` | 51 | 0 | 0 | 0% |
| `list_prs` | 43 | 0 | 0 | 0% |
| `merge_base_into_branch` | 35 | 1 | 0 | 2.9% |
| `search_code` | 23 | 0 | 0 | 0% |
| `delegate` | 21 | 1 | 0 | 4.8% |
| `create_root_issue` | 19 | 0 | 0 | 0% |
| `sync_branch` | 19 | 4 | 0 | 21.1% |
| `search_remote_code` | 13 | 4 | 0 | 30.8% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `list_issues` | 7 | 0 | 0 | 0% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `delegate_large` | 5 | 0 | 0 | 0% |
| `delegate_readonly_large` | 4 | 2 | 0 | 50% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 6,656 | 67.3% |
| `edit` | 1,583 | 16% |
| `search` | 875 | 8.8% |
| `open` | 496 | 5% |
| `verify` | 283 | 2.9% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 206 | 84.8% |
| `vector-design` | 10 | 4.1% |
| `environment` | 9 | 3.7% |
| `web-search` | 8 | 3.3% |
| `visual-design` | 5 | 2.1% |
| `pipeline-setup` | 3 | 1.2% |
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
