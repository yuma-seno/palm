# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-16.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 1,117 | 1.5% | 138 | 5,040 | 14 | 9.2 |
| Last 30 days | 1,242 | 1.5% | 134 | 5,040 | 13 | 9.4 |
| Last year | 1,242 | 1.5% | 134 | 5,040 | 13 | 9.4 |
| All time | 1,242 | 1.5% | 134 | 5,040 | 13 | 9.4 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 1,223 |
| `stopped` | 11 |
| `failed` | 8 |

## Last 7 days

410 sessions.

**Ran to an end without a report:** 133 of 404 sessions whose last run the core recorded as `completed` — 32.9%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**1,001,852,747 tokens** over 465 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.3% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,171,063 | 4,644,558 | 11,574,110 | 68,943,594 | 1,001,852,747 |
| messages per session | 111 | 241 | 354 | 715 | 52,886 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 143 | 34.9% |
| `engineer` | 141 | 34.4% |
| `atomaton` | 100 | 24.4% |
| `designer` | 24 | 5.9% |
| `architect` | 2 | 0.5% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 10,692 | 362 | 191 | 3.4% |
| `read` | 6,499 | 62 | 0 | 1% |
| `edit` | 1,947 | 27 | 0 | 1.4% |
| `grep` | 1,938 | 20 | 0 | 1% |
| `fetch` | 545 | 90 | 0 | 16.5% |
| `get_check_runs` | 428 | 11 | 0 | 2.6% |
| `write` | 366 | 8 | 0 | 2.2% |
| `get_pr` | 353 | 1 | 0 | 0.3% |
| `check_merge_readiness` | 338 | 0 | 0 | 0% |
| `get_issue_comments` | 335 | 2 | 0 | 0.6% |
| `get_issue` | 332 | 2 | 0 | 0.6% |
| `commit_and_push` | 313 | 19 | 0 | 6.1% |
| `list` | 297 | 4 | 0 | 1.3% |
| `load_skill` | 250 | 0 | 0 | 0% |
| `get_pr_diff` | 230 | 0 | 0 | 0% |
| `get_branch` | 226 | 2 | 0 | 0.9% |
| `create_pr` | 213 | 31 | 0 | 14.6% |
| `get_pr_reviews` | 165 | 0 | 0 | 0% |
| `glob` | 147 | 0 | 0 | 0% |
| `request_close_issue` | 146 | 0 | 0 | 0% |
| `merge_pr` | 139 | 2 | 0 | 1.4% |
| `update_pr` | 113 | 2 | 0 | 1.8% |
| `list_pr_review_comments` | 96 | 1 | 0 | 1% |
| `create_sub_issue` | 87 | 4 | 0 | 4.6% |
| `publish_draft` | 71 | 0 | 0 | 0% |
| `launch_sub_agent` | 57 | 1 | 0 | 1.8% |
| `search_issues` | 57 | 0 | 0 | 0% |
| `list_prs` | 43 | 0 | 0 | 0% |
| `merge_base_into_branch` | 35 | 3 | 0 | 8.6% |
| `search_code` | 31 | 0 | 0 | 0% |
| `delegate` | 25 | 1 | 0 | 4% |
| `sync_branch` | 19 | 5 | 0 | 26.3% |
| `create_root_issue` | 18 | 0 | 0 | 0% |
| `search_remote_code` | 16 | 6 | 0 | 37.5% |
| `attach_file` | 9 | 9 | 0 | 100% |
| `delegate_readonly` | 9 | 0 | 0 | 0% |
| `delegate_large` | 8 | 1 | 0 | 12.5% |
| `delegate_readonly_large` | 8 | 2 | 0 | 25% |
| `list_issues` | 6 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `search_public_issues` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,225 | 67.6% |
| `edit` | 1,647 | 15.4% |
| `search` | 938 | 8.8% |
| `open` | 574 | 5.4% |
| `verify` | 308 | 2.9% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 216 | 86.4% |
| `environment` | 10 | 4% |
| `vector-design` | 9 | 3.6% |
| `web-search` | 9 | 3.6% |
| `visual-design` | 4 | 1.6% |
| `invariant-shape` | 2 | 0.8% |

## Last 30 days

434 sessions.

**Ran to an end without a report:** 144 of 426 sessions whose last run the core recorded as `completed` — 33.8%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**1,059,473,205 tokens** over 494 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,181,986 | 4,756,775 | 11,574,110 | 68,943,594 | 1,059,473,205 |
| messages per session | 113 | 241 | 354 | 715 | 56,127 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 152 | 35% |
| `reviewer` | 149 | 34.3% |
| `atomaton` | 105 | 24.2% |
| `designer` | 25 | 5.8% |
| `architect` | 3 | 0.7% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 11,410 | 406 | 205 | 3.6% |
| `read` | 6,780 | 69 | 0 | 1% |
| `grep` | 2,002 | 20 | 0 | 1% |
| `edit` | 1,991 | 32 | 0 | 1.6% |
| `fetch` | 633 | 101 | 0 | 16% |
| `write` | 499 | 9 | 0 | 1.8% |
| `get_check_runs` | 449 | 12 | 0 | 2.7% |
| `get_pr` | 380 | 1 | 0 | 0.3% |
| `get_issue` | 370 | 2 | 0 | 0.5% |
| `get_issue_comments` | 365 | 2 | 0 | 0.5% |
| `check_merge_readiness` | 355 | 0 | 0 | 0% |
| `commit_and_push` | 334 | 21 | 0 | 6.3% |
| `list` | 321 | 4 | 0 | 1.2% |
| `load_skill` | 270 | 0 | 0 | 0% |
| `get_pr_diff` | 247 | 0 | 0 | 0% |
| `get_branch` | 242 | 2 | 0 | 0.8% |
| `create_pr` | 227 | 32 | 0 | 14.1% |
| `get_pr_reviews` | 175 | 0 | 0 | 0% |
| `glob` | 155 | 0 | 0 | 0% |
| `request_close_issue` | 153 | 0 | 0 | 0% |
| `merge_pr` | 146 | 2 | 0 | 1.4% |
| `update_pr` | 124 | 2 | 0 | 1.6% |
| `list_pr_review_comments` | 102 | 1 | 0 | 1% |
| `create_sub_issue` | 93 | 4 | 0 | 4.3% |
| `publish_draft` | 77 | 0 | 0 | 0% |
| `launch_sub_agent` | 60 | 1 | 0 | 1.7% |
| `search_issues` | 60 | 0 | 0 | 0% |
| `list_prs` | 47 | 0 | 0 | 0% |
| `merge_base_into_branch` | 38 | 3 | 0 | 7.9% |
| `search_code` | 31 | 0 | 0 | 0% |
| `delegate` | 26 | 1 | 0 | 3.8% |
| `sync_branch` | 22 | 6 | 0 | 27.3% |
| `create_root_issue` | 20 | 0 | 0 | 0% |
| `search_remote_code` | 16 | 6 | 0 | 37.5% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `delegate_readonly` | 10 | 0 | 0 | 0% |
| `delegate_large` | 8 | 1 | 0 | 12.5% |
| `delegate_readonly_large` | 8 | 2 | 0 | 25% |
| `list_issues` | 8 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `search_public_issues` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,753 | 67.9% |
| `edit` | 1,771 | 15.5% |
| `search` | 976 | 8.6% |
| `open` | 594 | 5.2% |
| `verify` | 316 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 230 | 85.2% |
| `environment` | 10 | 3.7% |
| `vector-design` | 10 | 3.7% |
| `web-search` | 9 | 3.3% |
| `visual-design` | 5 | 1.9% |
| `invariant-shape` | 3 | 1.1% |
| `pipeline-setup` | 3 | 1.1% |

## Last year

434 sessions.

**Ran to an end without a report:** 144 of 426 sessions whose last run the core recorded as `completed` — 33.8%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**1,059,473,205 tokens** over 494 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,181,986 | 4,756,775 | 11,574,110 | 68,943,594 | 1,059,473,205 |
| messages per session | 113 | 241 | 354 | 715 | 56,127 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 152 | 35% |
| `reviewer` | 149 | 34.3% |
| `atomaton` | 105 | 24.2% |
| `designer` | 25 | 5.8% |
| `architect` | 3 | 0.7% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 11,410 | 406 | 205 | 3.6% |
| `read` | 6,780 | 69 | 0 | 1% |
| `grep` | 2,002 | 20 | 0 | 1% |
| `edit` | 1,991 | 32 | 0 | 1.6% |
| `fetch` | 633 | 101 | 0 | 16% |
| `write` | 499 | 9 | 0 | 1.8% |
| `get_check_runs` | 449 | 12 | 0 | 2.7% |
| `get_pr` | 380 | 1 | 0 | 0.3% |
| `get_issue` | 370 | 2 | 0 | 0.5% |
| `get_issue_comments` | 365 | 2 | 0 | 0.5% |
| `check_merge_readiness` | 355 | 0 | 0 | 0% |
| `commit_and_push` | 334 | 21 | 0 | 6.3% |
| `list` | 321 | 4 | 0 | 1.2% |
| `load_skill` | 270 | 0 | 0 | 0% |
| `get_pr_diff` | 247 | 0 | 0 | 0% |
| `get_branch` | 242 | 2 | 0 | 0.8% |
| `create_pr` | 227 | 32 | 0 | 14.1% |
| `get_pr_reviews` | 175 | 0 | 0 | 0% |
| `glob` | 155 | 0 | 0 | 0% |
| `request_close_issue` | 153 | 0 | 0 | 0% |
| `merge_pr` | 146 | 2 | 0 | 1.4% |
| `update_pr` | 124 | 2 | 0 | 1.6% |
| `list_pr_review_comments` | 102 | 1 | 0 | 1% |
| `create_sub_issue` | 93 | 4 | 0 | 4.3% |
| `publish_draft` | 77 | 0 | 0 | 0% |
| `launch_sub_agent` | 60 | 1 | 0 | 1.7% |
| `search_issues` | 60 | 0 | 0 | 0% |
| `list_prs` | 47 | 0 | 0 | 0% |
| `merge_base_into_branch` | 38 | 3 | 0 | 7.9% |
| `search_code` | 31 | 0 | 0 | 0% |
| `delegate` | 26 | 1 | 0 | 3.8% |
| `sync_branch` | 22 | 6 | 0 | 27.3% |
| `create_root_issue` | 20 | 0 | 0 | 0% |
| `search_remote_code` | 16 | 6 | 0 | 37.5% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `delegate_readonly` | 10 | 0 | 0 | 0% |
| `delegate_large` | 8 | 1 | 0 | 12.5% |
| `delegate_readonly_large` | 8 | 2 | 0 | 25% |
| `list_issues` | 8 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `search_public_issues` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,753 | 67.9% |
| `edit` | 1,771 | 15.5% |
| `search` | 976 | 8.6% |
| `open` | 594 | 5.2% |
| `verify` | 316 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 230 | 85.2% |
| `environment` | 10 | 3.7% |
| `vector-design` | 10 | 3.7% |
| `web-search` | 9 | 3.3% |
| `visual-design` | 5 | 1.9% |
| `invariant-shape` | 3 | 1.1% |
| `pipeline-setup` | 3 | 1.1% |

## All time

468 sessions.

**Ran to an end without a report:** 144 of 426 sessions whose last run the core recorded as `completed` — 33.8%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 34 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**1,059,473,205 tokens** over 494 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,181,986 | 4,756,775 | 11,574,110 | 68,943,594 | 1,059,473,205 |
| messages per session | 106 | 237 | 354 | 715 | 56,305 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 183 | 39.1% |
| `reviewer` | 151 | 32.3% |
| `atomaton` | 105 | 22.4% |
| `designer` | 26 | 5.6% |
| `architect` | 3 | 0.6% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 11,410 | 406 | 205 | 3.6% |
| `read` | 6,780 | 69 | 0 | 1% |
| `grep` | 2,002 | 20 | 0 | 1% |
| `edit` | 1,991 | 32 | 0 | 1.6% |
| `fetch` | 633 | 101 | 0 | 16% |
| `write` | 499 | 9 | 0 | 1.8% |
| `get_check_runs` | 449 | 12 | 0 | 2.7% |
| `get_pr` | 380 | 1 | 0 | 0.3% |
| `get_issue` | 370 | 2 | 0 | 0.5% |
| `get_issue_comments` | 365 | 2 | 0 | 0.5% |
| `check_merge_readiness` | 355 | 0 | 0 | 0% |
| `commit_and_push` | 334 | 21 | 0 | 6.3% |
| `list` | 321 | 4 | 0 | 1.2% |
| `load_skill` | 270 | 0 | 0 | 0% |
| `get_pr_diff` | 247 | 0 | 0 | 0% |
| `get_branch` | 242 | 2 | 0 | 0.8% |
| `create_pr` | 227 | 32 | 0 | 14.1% |
| `get_pr_reviews` | 175 | 0 | 0 | 0% |
| `glob` | 155 | 0 | 0 | 0% |
| `request_close_issue` | 153 | 0 | 0 | 0% |
| `merge_pr` | 146 | 2 | 0 | 1.4% |
| `update_pr` | 124 | 2 | 0 | 1.6% |
| `list_pr_review_comments` | 102 | 1 | 0 | 1% |
| `create_sub_issue` | 93 | 4 | 0 | 4.3% |
| `publish_draft` | 77 | 0 | 0 | 0% |
| `launch_sub_agent` | 60 | 1 | 0 | 1.7% |
| `search_issues` | 60 | 0 | 0 | 0% |
| `list_prs` | 47 | 0 | 0 | 0% |
| `merge_base_into_branch` | 38 | 3 | 0 | 7.9% |
| `search_code` | 31 | 0 | 0 | 0% |
| `delegate` | 26 | 1 | 0 | 3.8% |
| `sync_branch` | 22 | 6 | 0 | 27.3% |
| `create_root_issue` | 20 | 0 | 0 | 0% |
| `search_remote_code` | 16 | 6 | 0 | 37.5% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `delegate_readonly` | 10 | 0 | 0 | 0% |
| `delegate_large` | 8 | 1 | 0 | 12.5% |
| `delegate_readonly_large` | 8 | 2 | 0 | 25% |
| `list_issues` | 8 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `search_public_issues` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 7,753 | 67.9% |
| `edit` | 1,771 | 15.5% |
| `search` | 976 | 8.6% |
| `open` | 594 | 5.2% |
| `verify` | 316 | 2.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 230 | 85.2% |
| `environment` | 10 | 3.7% |
| `vector-design` | 10 | 3.7% |
| `web-search` | 9 | 3.3% |
| `visual-design` | 5 | 1.9% |
| `invariant-shape` | 3 | 1.1% |
| `pipeline-setup` | 3 | 1.1% |

## Degraded answers

A tool can answer and report that it answered badly — a search that came back unranked, a log that went nowhere. The call succeeded, so it is neither a failure nor a refusal, and it is easy for one of these to run for months with nobody reading it. **Read `last seen` before `reports`**: an old count is a fixed fault. That date is when the session file was last written, which is the run that touched it last and not necessarily the run that reported the problem — so it errs recent.

| last seen | server | reports | sessions | problem |
| --- | --- | ---: | ---: | --- |
| 2026-12-16 | `search` | 1 | 1 | reranking failed (EACCES); these results are first-stage ordered, not reranked |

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
