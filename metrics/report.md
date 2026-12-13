# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-13.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 977 | 1.4% | 134 | 5,040 | 13 | 9.3 |
| Last 30 days | 977 | 1.4% | 134 | 5,040 | 13 | 9.3 |
| Last year | 977 | 1.4% | 134 | 5,040 | 13 | 9.3 |
| All time | 977 | 1.4% | 134 | 5,040 | 13 | 9.3 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 963 |
| `failed` | 7 |
| `stopped` | 7 |

## Last 7 days

331 sessions.

**Ran to an end without a report:** 110 of 326 sessions whose last run the core recorded as `completed` — 33.7%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**872,849,532 tokens** over 384 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.4% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,200,475 | 4,993,180 | 12,535,401 | 68,943,594 | 872,849,532 |
| messages per session | 113 | 246 | 419 | 715 | 43,966 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 116 | 35% |
| `engineer` | 110 | 33.2% |
| `atomaton` | 79 | 23.9% |
| `designer` | 23 | 6.9% |
| `architect` | 3 | 0.9% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 8,618 | 329 | 169 | 3.8% |
| `read` | 5,371 | 51 | 0 | 0.9% |
| `edit` | 1,681 | 29 | 0 | 1.7% |
| `grep` | 1,535 | 13 | 0 | 0.8% |
| `fetch` | 554 | 93 | 0 | 16.8% |
| `write` | 438 | 8 | 0 | 1.8% |
| `get_check_runs` | 349 | 11 | 0 | 3.2% |
| `get_issue` | 311 | 2 | 0 | 0.6% |
| `get_pr` | 310 | 1 | 0 | 0.3% |
| `get_issue_comments` | 287 | 2 | 0 | 0.7% |
| `check_merge_readiness` | 283 | 0 | 0 | 0% |
| `list` | 259 | 4 | 0 | 1.5% |
| `commit_and_push` | 251 | 19 | 0 | 7.6% |
| `load_skill` | 222 | 0 | 0 | 0% |
| `get_branch` | 203 | 2 | 0 | 1% |
| `get_pr_diff` | 198 | 0 | 0 | 0% |
| `create_pr` | 176 | 25 | 0 | 14.2% |
| `get_pr_reviews` | 141 | 0 | 0 | 0% |
| `glob` | 127 | 0 | 0 | 0% |
| `merge_pr` | 120 | 2 | 0 | 1.7% |
| `request_close_issue` | 118 | 0 | 0 | 0% |
| `update_pr` | 90 | 2 | 0 | 2.2% |
| `list_pr_review_comments` | 84 | 1 | 0 | 1.2% |
| `create_sub_issue` | 80 | 4 | 0 | 5% |
| `publish_draft` | 70 | 0 | 0 | 0% |
| `launch_sub_agent` | 52 | 1 | 0 | 1.9% |
| `search_issues` | 47 | 0 | 0 | 0% |
| `list_prs` | 42 | 0 | 0 | 0% |
| `merge_base_into_branch` | 34 | 1 | 0 | 2.9% |
| `delegate` | 19 | 1 | 0 | 5.3% |
| `sync_branch` | 19 | 4 | 0 | 21.1% |
| `search_code` | 18 | 0 | 0 | 0% |
| `create_root_issue` | 16 | 0 | 0 | 0% |
| `search_remote_code` | 12 | 4 | 0 | 33.3% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `list_issues` | 7 | 0 | 0 | 0% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `delegate_large` | 4 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 5,763 | 66.9% |
| `edit` | 1,380 | 16% |
| `search` | 803 | 9.3% |
| `open` | 425 | 4.9% |
| `verify` | 247 | 2.9% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 186 | 83.8% |
| `environment` | 9 | 4.1% |
| `vector-design` | 9 | 4.1% |
| `web-search` | 8 | 3.6% |
| `visual-design` | 5 | 2.3% |
| `pipeline-setup` | 3 | 1.4% |
| `invariant-shape` | 2 | 0.9% |

## Last 30 days

331 sessions.

**Ran to an end without a report:** 110 of 326 sessions whose last run the core recorded as `completed` — 33.7%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**872,849,532 tokens** over 384 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.4% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,200,475 | 4,993,180 | 12,535,401 | 68,943,594 | 872,849,532 |
| messages per session | 113 | 246 | 419 | 715 | 43,966 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 116 | 35% |
| `engineer` | 110 | 33.2% |
| `atomaton` | 79 | 23.9% |
| `designer` | 23 | 6.9% |
| `architect` | 3 | 0.9% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 8,618 | 329 | 169 | 3.8% |
| `read` | 5,371 | 51 | 0 | 0.9% |
| `edit` | 1,681 | 29 | 0 | 1.7% |
| `grep` | 1,535 | 13 | 0 | 0.8% |
| `fetch` | 554 | 93 | 0 | 16.8% |
| `write` | 438 | 8 | 0 | 1.8% |
| `get_check_runs` | 349 | 11 | 0 | 3.2% |
| `get_issue` | 311 | 2 | 0 | 0.6% |
| `get_pr` | 310 | 1 | 0 | 0.3% |
| `get_issue_comments` | 287 | 2 | 0 | 0.7% |
| `check_merge_readiness` | 283 | 0 | 0 | 0% |
| `list` | 259 | 4 | 0 | 1.5% |
| `commit_and_push` | 251 | 19 | 0 | 7.6% |
| `load_skill` | 222 | 0 | 0 | 0% |
| `get_branch` | 203 | 2 | 0 | 1% |
| `get_pr_diff` | 198 | 0 | 0 | 0% |
| `create_pr` | 176 | 25 | 0 | 14.2% |
| `get_pr_reviews` | 141 | 0 | 0 | 0% |
| `glob` | 127 | 0 | 0 | 0% |
| `merge_pr` | 120 | 2 | 0 | 1.7% |
| `request_close_issue` | 118 | 0 | 0 | 0% |
| `update_pr` | 90 | 2 | 0 | 2.2% |
| `list_pr_review_comments` | 84 | 1 | 0 | 1.2% |
| `create_sub_issue` | 80 | 4 | 0 | 5% |
| `publish_draft` | 70 | 0 | 0 | 0% |
| `launch_sub_agent` | 52 | 1 | 0 | 1.9% |
| `search_issues` | 47 | 0 | 0 | 0% |
| `list_prs` | 42 | 0 | 0 | 0% |
| `merge_base_into_branch` | 34 | 1 | 0 | 2.9% |
| `delegate` | 19 | 1 | 0 | 5.3% |
| `sync_branch` | 19 | 4 | 0 | 21.1% |
| `search_code` | 18 | 0 | 0 | 0% |
| `create_root_issue` | 16 | 0 | 0 | 0% |
| `search_remote_code` | 12 | 4 | 0 | 33.3% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `list_issues` | 7 | 0 | 0 | 0% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `delegate_large` | 4 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 5,763 | 66.9% |
| `edit` | 1,380 | 16% |
| `search` | 803 | 9.3% |
| `open` | 425 | 4.9% |
| `verify` | 247 | 2.9% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 186 | 83.8% |
| `environment` | 9 | 4.1% |
| `vector-design` | 9 | 4.1% |
| `web-search` | 8 | 3.6% |
| `visual-design` | 5 | 2.3% |
| `pipeline-setup` | 3 | 1.4% |
| `invariant-shape` | 2 | 0.9% |

## Last year

331 sessions.

**Ran to an end without a report:** 110 of 326 sessions whose last run the core recorded as `completed` — 33.7%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**872,849,532 tokens** over 384 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.4% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,200,475 | 4,993,180 | 12,535,401 | 68,943,594 | 872,849,532 |
| messages per session | 113 | 246 | 419 | 715 | 43,966 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 116 | 35% |
| `engineer` | 110 | 33.2% |
| `atomaton` | 79 | 23.9% |
| `designer` | 23 | 6.9% |
| `architect` | 3 | 0.9% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 8,618 | 329 | 169 | 3.8% |
| `read` | 5,371 | 51 | 0 | 0.9% |
| `edit` | 1,681 | 29 | 0 | 1.7% |
| `grep` | 1,535 | 13 | 0 | 0.8% |
| `fetch` | 554 | 93 | 0 | 16.8% |
| `write` | 438 | 8 | 0 | 1.8% |
| `get_check_runs` | 349 | 11 | 0 | 3.2% |
| `get_issue` | 311 | 2 | 0 | 0.6% |
| `get_pr` | 310 | 1 | 0 | 0.3% |
| `get_issue_comments` | 287 | 2 | 0 | 0.7% |
| `check_merge_readiness` | 283 | 0 | 0 | 0% |
| `list` | 259 | 4 | 0 | 1.5% |
| `commit_and_push` | 251 | 19 | 0 | 7.6% |
| `load_skill` | 222 | 0 | 0 | 0% |
| `get_branch` | 203 | 2 | 0 | 1% |
| `get_pr_diff` | 198 | 0 | 0 | 0% |
| `create_pr` | 176 | 25 | 0 | 14.2% |
| `get_pr_reviews` | 141 | 0 | 0 | 0% |
| `glob` | 127 | 0 | 0 | 0% |
| `merge_pr` | 120 | 2 | 0 | 1.7% |
| `request_close_issue` | 118 | 0 | 0 | 0% |
| `update_pr` | 90 | 2 | 0 | 2.2% |
| `list_pr_review_comments` | 84 | 1 | 0 | 1.2% |
| `create_sub_issue` | 80 | 4 | 0 | 5% |
| `publish_draft` | 70 | 0 | 0 | 0% |
| `launch_sub_agent` | 52 | 1 | 0 | 1.9% |
| `search_issues` | 47 | 0 | 0 | 0% |
| `list_prs` | 42 | 0 | 0 | 0% |
| `merge_base_into_branch` | 34 | 1 | 0 | 2.9% |
| `delegate` | 19 | 1 | 0 | 5.3% |
| `sync_branch` | 19 | 4 | 0 | 21.1% |
| `search_code` | 18 | 0 | 0 | 0% |
| `create_root_issue` | 16 | 0 | 0 | 0% |
| `search_remote_code` | 12 | 4 | 0 | 33.3% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `list_issues` | 7 | 0 | 0 | 0% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `delegate_large` | 4 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 5,763 | 66.9% |
| `edit` | 1,380 | 16% |
| `search` | 803 | 9.3% |
| `open` | 425 | 4.9% |
| `verify` | 247 | 2.9% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 186 | 83.8% |
| `environment` | 9 | 4.1% |
| `vector-design` | 9 | 4.1% |
| `web-search` | 8 | 3.6% |
| `visual-design` | 5 | 2.3% |
| `pipeline-setup` | 3 | 1.4% |
| `invariant-shape` | 2 | 0.9% |

## All time

354 sessions.

**Ran to an end without a report:** 110 of 326 sessions whose last run the core recorded as `completed` — 33.7%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 23 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**872,849,532 tokens** over 384 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.4% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,200,475 | 4,993,180 | 12,535,401 | 68,943,594 | 872,849,532 |
| messages per session | 107 | 241 | 419 | 715 | 44,107 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 130 | 36.7% |
| `reviewer` | 118 | 33.3% |
| `atomaton` | 79 | 22.3% |
| `designer` | 24 | 6.8% |
| `architect` | 3 | 0.8% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 8,618 | 329 | 169 | 3.8% |
| `read` | 5,371 | 51 | 0 | 0.9% |
| `edit` | 1,681 | 29 | 0 | 1.7% |
| `grep` | 1,535 | 13 | 0 | 0.8% |
| `fetch` | 554 | 93 | 0 | 16.8% |
| `write` | 438 | 8 | 0 | 1.8% |
| `get_check_runs` | 349 | 11 | 0 | 3.2% |
| `get_issue` | 311 | 2 | 0 | 0.6% |
| `get_pr` | 310 | 1 | 0 | 0.3% |
| `get_issue_comments` | 287 | 2 | 0 | 0.7% |
| `check_merge_readiness` | 283 | 0 | 0 | 0% |
| `list` | 259 | 4 | 0 | 1.5% |
| `commit_and_push` | 251 | 19 | 0 | 7.6% |
| `load_skill` | 222 | 0 | 0 | 0% |
| `get_branch` | 203 | 2 | 0 | 1% |
| `get_pr_diff` | 198 | 0 | 0 | 0% |
| `create_pr` | 176 | 25 | 0 | 14.2% |
| `get_pr_reviews` | 141 | 0 | 0 | 0% |
| `glob` | 127 | 0 | 0 | 0% |
| `merge_pr` | 120 | 2 | 0 | 1.7% |
| `request_close_issue` | 118 | 0 | 0 | 0% |
| `update_pr` | 90 | 2 | 0 | 2.2% |
| `list_pr_review_comments` | 84 | 1 | 0 | 1.2% |
| `create_sub_issue` | 80 | 4 | 0 | 5% |
| `publish_draft` | 70 | 0 | 0 | 0% |
| `launch_sub_agent` | 52 | 1 | 0 | 1.9% |
| `search_issues` | 47 | 0 | 0 | 0% |
| `list_prs` | 42 | 0 | 0 | 0% |
| `merge_base_into_branch` | 34 | 1 | 0 | 2.9% |
| `delegate` | 19 | 1 | 0 | 5.3% |
| `sync_branch` | 19 | 4 | 0 | 21.1% |
| `search_code` | 18 | 0 | 0 | 0% |
| `create_root_issue` | 16 | 0 | 0 | 0% |
| `search_remote_code` | 12 | 4 | 0 | 33.3% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `list_issues` | 7 | 0 | 0 | 0% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `delegate_large` | 4 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 5,763 | 66.9% |
| `edit` | 1,380 | 16% |
| `search` | 803 | 9.3% |
| `open` | 425 | 4.9% |
| `verify` | 247 | 2.9% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 186 | 83.8% |
| `environment` | 9 | 4.1% |
| `vector-design` | 9 | 4.1% |
| `web-search` | 8 | 3.6% |
| `visual-design` | 5 | 2.3% |
| `pipeline-setup` | 3 | 1.4% |
| `invariant-shape` | 2 | 0.9% |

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
