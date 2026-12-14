# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-14.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 1,203 | 1.5% | 134 | 5,040 | 13 | 9.4 |
| Last 30 days | 1,203 | 1.5% | 134 | 5,040 | 13 | 9.4 |
| Last year | 1,203 | 1.5% | 134 | 5,040 | 13 | 9.4 |
| All time | 1,203 | 1.5% | 134 | 5,040 | 13 | 9.4 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 1,185 |
| `stopped` | 11 |
| `failed` | 7 |

## Last 7 days

413 sessions.

**Ran to an end without a report:** 137 of 405 sessions whose last run the core recorded as `completed` — 33.8%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**1,019,650,125 tokens** over 472 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,152,690 | 4,756,775 | 11,574,110 | 68,943,594 | 1,019,650,125 |
| messages per session | 113 | 241 | 354 | 715 | 53,742 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 143 | 34.6% |
| `engineer` | 141 | 34.1% |
| `atomaton` | 101 | 24.5% |
| `designer` | 25 | 6.1% |
| `architect` | 3 | 0.7% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 10,810 | 371 | 191 | 3.4% |
| `read` | 6,537 | 60 | 0 | 0.9% |
| `edit` | 1,974 | 32 | 0 | 1.6% |
| `grep` | 1,888 | 18 | 0 | 1% |
| `fetch` | 618 | 100 | 0 | 16.2% |
| `write` | 472 | 9 | 0 | 1.9% |
| `get_check_runs` | 433 | 12 | 0 | 2.8% |
| `get_pr` | 364 | 1 | 0 | 0.3% |
| `get_issue_comments` | 357 | 2 | 0 | 0.6% |
| `get_issue` | 356 | 2 | 0 | 0.6% |
| `check_merge_readiness` | 341 | 0 | 0 | 0% |
| `commit_and_push` | 314 | 19 | 0 | 6.1% |
| `list` | 303 | 4 | 0 | 1.3% |
| `load_skill` | 265 | 0 | 0 | 0% |
| `get_pr_diff` | 235 | 0 | 0 | 0% |
| `get_branch` | 229 | 2 | 0 | 0.9% |
| `create_pr` | 217 | 31 | 0 | 14.3% |
| `get_pr_reviews` | 169 | 0 | 0 | 0% |
| `glob` | 154 | 0 | 0 | 0% |
| `request_close_issue` | 149 | 0 | 0 | 0% |
| `merge_pr` | 143 | 2 | 0 | 1.4% |
| `update_pr` | 118 | 2 | 0 | 1.7% |
| `list_pr_review_comments` | 100 | 1 | 0 | 1% |
| `create_sub_issue` | 89 | 4 | 0 | 4.5% |
| `publish_draft` | 77 | 0 | 0 | 0% |
| `launch_sub_agent` | 59 | 1 | 0 | 1.7% |
| `search_issues` | 56 | 0 | 0 | 0% |
| `list_prs` | 46 | 0 | 0 | 0% |
| `merge_base_into_branch` | 35 | 1 | 0 | 2.9% |
| `search_code` | 31 | 0 | 0 | 0% |
| `delegate` | 25 | 1 | 0 | 4% |
| `create_root_issue` | 20 | 0 | 0 | 0% |
| `sync_branch` | 19 | 4 | 0 | 21.1% |
| `search_remote_code` | 14 | 5 | 0 | 35.7% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `delegate_readonly` | 8 | 0 | 0 | 0% |
| `list_issues` | 8 | 0 | 0 | 0% |
| `delegate_large` | 7 | 1 | 0 | 14.3% |
| `delegate_readonly_large` | 6 | 2 | 0 | 33.3% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,341 | 67.9% |
| `edit` | 1,656 | 15.3% |
| `search` | 935 | 8.6% |
| `open` | 575 | 5.3% |
| `verify` | 303 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 226 | 85.3% |
| `vector-design` | 10 | 3.8% |
| `environment` | 9 | 3.4% |
| `web-search` | 9 | 3.4% |
| `visual-design` | 5 | 1.9% |
| `invariant-shape` | 3 | 1.1% |
| `pipeline-setup` | 3 | 1.1% |

## Last 30 days

413 sessions.

**Ran to an end without a report:** 137 of 405 sessions whose last run the core recorded as `completed` — 33.8%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**1,019,650,125 tokens** over 472 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,152,690 | 4,756,775 | 11,574,110 | 68,943,594 | 1,019,650,125 |
| messages per session | 113 | 241 | 354 | 715 | 53,742 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 143 | 34.6% |
| `engineer` | 141 | 34.1% |
| `atomaton` | 101 | 24.5% |
| `designer` | 25 | 6.1% |
| `architect` | 3 | 0.7% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 10,810 | 371 | 191 | 3.4% |
| `read` | 6,537 | 60 | 0 | 0.9% |
| `edit` | 1,974 | 32 | 0 | 1.6% |
| `grep` | 1,888 | 18 | 0 | 1% |
| `fetch` | 618 | 100 | 0 | 16.2% |
| `write` | 472 | 9 | 0 | 1.9% |
| `get_check_runs` | 433 | 12 | 0 | 2.8% |
| `get_pr` | 364 | 1 | 0 | 0.3% |
| `get_issue_comments` | 357 | 2 | 0 | 0.6% |
| `get_issue` | 356 | 2 | 0 | 0.6% |
| `check_merge_readiness` | 341 | 0 | 0 | 0% |
| `commit_and_push` | 314 | 19 | 0 | 6.1% |
| `list` | 303 | 4 | 0 | 1.3% |
| `load_skill` | 265 | 0 | 0 | 0% |
| `get_pr_diff` | 235 | 0 | 0 | 0% |
| `get_branch` | 229 | 2 | 0 | 0.9% |
| `create_pr` | 217 | 31 | 0 | 14.3% |
| `get_pr_reviews` | 169 | 0 | 0 | 0% |
| `glob` | 154 | 0 | 0 | 0% |
| `request_close_issue` | 149 | 0 | 0 | 0% |
| `merge_pr` | 143 | 2 | 0 | 1.4% |
| `update_pr` | 118 | 2 | 0 | 1.7% |
| `list_pr_review_comments` | 100 | 1 | 0 | 1% |
| `create_sub_issue` | 89 | 4 | 0 | 4.5% |
| `publish_draft` | 77 | 0 | 0 | 0% |
| `launch_sub_agent` | 59 | 1 | 0 | 1.7% |
| `search_issues` | 56 | 0 | 0 | 0% |
| `list_prs` | 46 | 0 | 0 | 0% |
| `merge_base_into_branch` | 35 | 1 | 0 | 2.9% |
| `search_code` | 31 | 0 | 0 | 0% |
| `delegate` | 25 | 1 | 0 | 4% |
| `create_root_issue` | 20 | 0 | 0 | 0% |
| `sync_branch` | 19 | 4 | 0 | 21.1% |
| `search_remote_code` | 14 | 5 | 0 | 35.7% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `delegate_readonly` | 8 | 0 | 0 | 0% |
| `list_issues` | 8 | 0 | 0 | 0% |
| `delegate_large` | 7 | 1 | 0 | 14.3% |
| `delegate_readonly_large` | 6 | 2 | 0 | 33.3% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,341 | 67.9% |
| `edit` | 1,656 | 15.3% |
| `search` | 935 | 8.6% |
| `open` | 575 | 5.3% |
| `verify` | 303 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 226 | 85.3% |
| `vector-design` | 10 | 3.8% |
| `environment` | 9 | 3.4% |
| `web-search` | 9 | 3.4% |
| `visual-design` | 5 | 1.9% |
| `invariant-shape` | 3 | 1.1% |
| `pipeline-setup` | 3 | 1.1% |

## Last year

413 sessions.

**Ran to an end without a report:** 137 of 405 sessions whose last run the core recorded as `completed` — 33.8%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**1,019,650,125 tokens** over 472 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,152,690 | 4,756,775 | 11,574,110 | 68,943,594 | 1,019,650,125 |
| messages per session | 113 | 241 | 354 | 715 | 53,742 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 143 | 34.6% |
| `engineer` | 141 | 34.1% |
| `atomaton` | 101 | 24.5% |
| `designer` | 25 | 6.1% |
| `architect` | 3 | 0.7% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 10,810 | 371 | 191 | 3.4% |
| `read` | 6,537 | 60 | 0 | 0.9% |
| `edit` | 1,974 | 32 | 0 | 1.6% |
| `grep` | 1,888 | 18 | 0 | 1% |
| `fetch` | 618 | 100 | 0 | 16.2% |
| `write` | 472 | 9 | 0 | 1.9% |
| `get_check_runs` | 433 | 12 | 0 | 2.8% |
| `get_pr` | 364 | 1 | 0 | 0.3% |
| `get_issue_comments` | 357 | 2 | 0 | 0.6% |
| `get_issue` | 356 | 2 | 0 | 0.6% |
| `check_merge_readiness` | 341 | 0 | 0 | 0% |
| `commit_and_push` | 314 | 19 | 0 | 6.1% |
| `list` | 303 | 4 | 0 | 1.3% |
| `load_skill` | 265 | 0 | 0 | 0% |
| `get_pr_diff` | 235 | 0 | 0 | 0% |
| `get_branch` | 229 | 2 | 0 | 0.9% |
| `create_pr` | 217 | 31 | 0 | 14.3% |
| `get_pr_reviews` | 169 | 0 | 0 | 0% |
| `glob` | 154 | 0 | 0 | 0% |
| `request_close_issue` | 149 | 0 | 0 | 0% |
| `merge_pr` | 143 | 2 | 0 | 1.4% |
| `update_pr` | 118 | 2 | 0 | 1.7% |
| `list_pr_review_comments` | 100 | 1 | 0 | 1% |
| `create_sub_issue` | 89 | 4 | 0 | 4.5% |
| `publish_draft` | 77 | 0 | 0 | 0% |
| `launch_sub_agent` | 59 | 1 | 0 | 1.7% |
| `search_issues` | 56 | 0 | 0 | 0% |
| `list_prs` | 46 | 0 | 0 | 0% |
| `merge_base_into_branch` | 35 | 1 | 0 | 2.9% |
| `search_code` | 31 | 0 | 0 | 0% |
| `delegate` | 25 | 1 | 0 | 4% |
| `create_root_issue` | 20 | 0 | 0 | 0% |
| `sync_branch` | 19 | 4 | 0 | 21.1% |
| `search_remote_code` | 14 | 5 | 0 | 35.7% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `delegate_readonly` | 8 | 0 | 0 | 0% |
| `list_issues` | 8 | 0 | 0 | 0% |
| `delegate_large` | 7 | 1 | 0 | 14.3% |
| `delegate_readonly_large` | 6 | 2 | 0 | 33.3% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,341 | 67.9% |
| `edit` | 1,656 | 15.3% |
| `search` | 935 | 8.6% |
| `open` | 575 | 5.3% |
| `verify` | 303 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 226 | 85.3% |
| `vector-design` | 10 | 3.8% |
| `environment` | 9 | 3.4% |
| `web-search` | 9 | 3.4% |
| `visual-design` | 5 | 1.9% |
| `invariant-shape` | 3 | 1.1% |
| `pipeline-setup` | 3 | 1.1% |

## All time

443 sessions.

**Ran to an end without a report:** 137 of 405 sessions whose last run the core recorded as `completed` — 33.8%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 30 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**1,019,650,125 tokens** over 472 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,152,690 | 4,756,775 | 11,574,110 | 68,943,594 | 1,019,650,125 |
| messages per session | 106 | 240 | 354 | 715 | 53,908 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 168 | 37.9% |
| `reviewer` | 145 | 32.7% |
| `atomaton` | 101 | 22.8% |
| `designer` | 26 | 5.9% |
| `architect` | 3 | 0.7% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 10,810 | 371 | 191 | 3.4% |
| `read` | 6,537 | 60 | 0 | 0.9% |
| `edit` | 1,974 | 32 | 0 | 1.6% |
| `grep` | 1,888 | 18 | 0 | 1% |
| `fetch` | 618 | 100 | 0 | 16.2% |
| `write` | 472 | 9 | 0 | 1.9% |
| `get_check_runs` | 433 | 12 | 0 | 2.8% |
| `get_pr` | 364 | 1 | 0 | 0.3% |
| `get_issue_comments` | 357 | 2 | 0 | 0.6% |
| `get_issue` | 356 | 2 | 0 | 0.6% |
| `check_merge_readiness` | 341 | 0 | 0 | 0% |
| `commit_and_push` | 314 | 19 | 0 | 6.1% |
| `list` | 303 | 4 | 0 | 1.3% |
| `load_skill` | 265 | 0 | 0 | 0% |
| `get_pr_diff` | 235 | 0 | 0 | 0% |
| `get_branch` | 229 | 2 | 0 | 0.9% |
| `create_pr` | 217 | 31 | 0 | 14.3% |
| `get_pr_reviews` | 169 | 0 | 0 | 0% |
| `glob` | 154 | 0 | 0 | 0% |
| `request_close_issue` | 149 | 0 | 0 | 0% |
| `merge_pr` | 143 | 2 | 0 | 1.4% |
| `update_pr` | 118 | 2 | 0 | 1.7% |
| `list_pr_review_comments` | 100 | 1 | 0 | 1% |
| `create_sub_issue` | 89 | 4 | 0 | 4.5% |
| `publish_draft` | 77 | 0 | 0 | 0% |
| `launch_sub_agent` | 59 | 1 | 0 | 1.7% |
| `search_issues` | 56 | 0 | 0 | 0% |
| `list_prs` | 46 | 0 | 0 | 0% |
| `merge_base_into_branch` | 35 | 1 | 0 | 2.9% |
| `search_code` | 31 | 0 | 0 | 0% |
| `delegate` | 25 | 1 | 0 | 4% |
| `create_root_issue` | 20 | 0 | 0 | 0% |
| `sync_branch` | 19 | 4 | 0 | 21.1% |
| `search_remote_code` | 14 | 5 | 0 | 35.7% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `delegate_readonly` | 8 | 0 | 0 | 0% |
| `list_issues` | 8 | 0 | 0 | 0% |
| `delegate_large` | 7 | 1 | 0 | 14.3% |
| `delegate_readonly_large` | 6 | 2 | 0 | 33.3% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,341 | 67.9% |
| `edit` | 1,656 | 15.3% |
| `search` | 935 | 8.6% |
| `open` | 575 | 5.3% |
| `verify` | 303 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 226 | 85.3% |
| `vector-design` | 10 | 3.8% |
| `environment` | 9 | 3.4% |
| `web-search` | 9 | 3.4% |
| `visual-design` | 5 | 1.9% |
| `invariant-shape` | 3 | 1.1% |
| `pipeline-setup` | 3 | 1.1% |

## Degraded answers

A tool can answer and report that it answered badly — a search that came back unranked, a log that went nowhere. The call succeeded, so it is neither a failure nor a refusal, and it is easy for one of these to run for months with nobody reading it. **Read `last seen` before `reports`**: an old count is a fixed fault. That date is when the session file was last written, which is the run that touched it last and not necessarily the run that reported the problem — so it errs recent.

| last seen | server | reports | sessions | problem |
| --- | --- | ---: | ---: | --- |
| 2026-12-14 | `search` | 1 | 1 | reranking failed (EACCES); these results are first-stage ordered, not reranked |

## Never used

Over all time, because something used once a year is still used. Each of these sits in the prompt of every run and returns nothing.

Every declared server has been called at least once.

Skills never loaded:

- `agent-prompt-surface`
- `customer-doc`
- `gh-actions-surface`
- `on-demand-audit`
- `reference-repos`
- `secrets-in-a-check`
