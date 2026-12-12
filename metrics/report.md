# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-12.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 728 | 1.5% | 137 | 5,040 | 12 | 9.8 |
| Last 30 days | 728 | 1.5% | 137 | 5,040 | 12 | 9.8 |
| Last year | 728 | 1.5% | 137 | 5,040 | 12 | 9.8 |
| All time | 728 | 1.5% | 137 | 5,040 | 12 | 9.8 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 717 |
| `stopped` | 7 |
| `failed` | 4 |

## Last 7 days

237 sessions.

**Ran to an end without a report:** 78 of 232 sessions whose last run the core recorded as `completed` — 33.6%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**625,568,650 tokens** over 262 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,216,576 | 4,988,728 | 14,247,195 | 68,943,594 | 625,568,650 |
| messages per session | 110 | 241 | 449 | 715 | 30,531 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 84 | 35.4% |
| `engineer` | 77 | 32.5% |
| `atomaton` | 56 | 23.6% |
| `designer` | 17 | 7.2% |
| `architect` | 3 | 1.3% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 5,695 | 229 | 130 | 4% |
| `read` | 3,714 | 39 | 0 | 1.1% |
| `edit` | 1,186 | 20 | 0 | 1.7% |
| `grep` | 961 | 7 | 0 | 0.7% |
| `fetch` | 477 | 88 | 0 | 18.4% |
| `write` | 360 | 6 | 0 | 1.7% |
| `get_check_runs` | 246 | 11 | 0 | 4.5% |
| `get_issue` | 238 | 2 | 0 | 0.8% |
| `get_issue_comments` | 226 | 2 | 0 | 0.9% |
| `get_pr` | 225 | 1 | 0 | 0.4% |
| `list` | 211 | 2 | 0 | 0.9% |
| `check_merge_readiness` | 185 | 0 | 0 | 0% |
| `commit_and_push` | 176 | 16 | 0 | 9.1% |
| `load_skill` | 172 | 0 | 0 | 0% |
| `get_branch` | 144 | 0 | 0 | 0% |
| `get_pr_diff` | 131 | 0 | 0 | 0% |
| `create_pr` | 127 | 22 | 0 | 17.3% |
| `get_pr_reviews` | 102 | 0 | 0 | 0% |
| `glob` | 95 | 0 | 0 | 0% |
| `merge_pr` | 82 | 2 | 0 | 2.4% |
| `request_close_issue` | 82 | 0 | 0 | 0% |
| `create_sub_issue` | 65 | 4 | 0 | 6.2% |
| `list_pr_review_comments` | 64 | 1 | 0 | 1.6% |
| `update_pr` | 59 | 1 | 0 | 1.7% |
| `publish_draft` | 52 | 0 | 0 | 0% |
| `launch_sub_agent` | 44 | 0 | 0 | 0% |
| `search_issues` | 35 | 0 | 0 | 0% |
| `list_prs` | 29 | 0 | 0 | 0% |
| `sync_branch` | 16 | 4 | 0 | 25% |
| `merge_base_into_branch` | 15 | 0 | 0 | 0% |
| `delegate` | 14 | 0 | 0 | 0% |
| `create_root_issue` | 13 | 0 | 0 | 0% |
| `search_code` | 13 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `search_remote_code` | 9 | 1 | 0 | 11.1% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `list_issues` | 4 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `delegate_large` | 3 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 3,830 | 67.3% |
| `edit` | 908 | 15.9% |
| `search` | 537 | 9.4% |
| `open` | 256 | 4.5% |
| `verify` | 164 | 2.9% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 142 | 82.6% |
| `environment` | 8 | 4.7% |
| `vector-design` | 7 | 4.1% |
| `web-search` | 6 | 3.5% |
| `visual-design` | 5 | 2.9% |
| `pipeline-setup` | 3 | 1.7% |
| `invariant-shape` | 1 | 0.6% |

## Last 30 days

237 sessions.

**Ran to an end without a report:** 78 of 232 sessions whose last run the core recorded as `completed` — 33.6%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**625,568,650 tokens** over 262 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,216,576 | 4,988,728 | 14,247,195 | 68,943,594 | 625,568,650 |
| messages per session | 110 | 241 | 449 | 715 | 30,531 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 84 | 35.4% |
| `engineer` | 77 | 32.5% |
| `atomaton` | 56 | 23.6% |
| `designer` | 17 | 7.2% |
| `architect` | 3 | 1.3% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 5,695 | 229 | 130 | 4% |
| `read` | 3,714 | 39 | 0 | 1.1% |
| `edit` | 1,186 | 20 | 0 | 1.7% |
| `grep` | 961 | 7 | 0 | 0.7% |
| `fetch` | 477 | 88 | 0 | 18.4% |
| `write` | 360 | 6 | 0 | 1.7% |
| `get_check_runs` | 246 | 11 | 0 | 4.5% |
| `get_issue` | 238 | 2 | 0 | 0.8% |
| `get_issue_comments` | 226 | 2 | 0 | 0.9% |
| `get_pr` | 225 | 1 | 0 | 0.4% |
| `list` | 211 | 2 | 0 | 0.9% |
| `check_merge_readiness` | 185 | 0 | 0 | 0% |
| `commit_and_push` | 176 | 16 | 0 | 9.1% |
| `load_skill` | 172 | 0 | 0 | 0% |
| `get_branch` | 144 | 0 | 0 | 0% |
| `get_pr_diff` | 131 | 0 | 0 | 0% |
| `create_pr` | 127 | 22 | 0 | 17.3% |
| `get_pr_reviews` | 102 | 0 | 0 | 0% |
| `glob` | 95 | 0 | 0 | 0% |
| `merge_pr` | 82 | 2 | 0 | 2.4% |
| `request_close_issue` | 82 | 0 | 0 | 0% |
| `create_sub_issue` | 65 | 4 | 0 | 6.2% |
| `list_pr_review_comments` | 64 | 1 | 0 | 1.6% |
| `update_pr` | 59 | 1 | 0 | 1.7% |
| `publish_draft` | 52 | 0 | 0 | 0% |
| `launch_sub_agent` | 44 | 0 | 0 | 0% |
| `search_issues` | 35 | 0 | 0 | 0% |
| `list_prs` | 29 | 0 | 0 | 0% |
| `sync_branch` | 16 | 4 | 0 | 25% |
| `merge_base_into_branch` | 15 | 0 | 0 | 0% |
| `delegate` | 14 | 0 | 0 | 0% |
| `create_root_issue` | 13 | 0 | 0 | 0% |
| `search_code` | 13 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `search_remote_code` | 9 | 1 | 0 | 11.1% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `list_issues` | 4 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `delegate_large` | 3 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 3,830 | 67.3% |
| `edit` | 908 | 15.9% |
| `search` | 537 | 9.4% |
| `open` | 256 | 4.5% |
| `verify` | 164 | 2.9% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 142 | 82.6% |
| `environment` | 8 | 4.7% |
| `vector-design` | 7 | 4.1% |
| `web-search` | 6 | 3.5% |
| `visual-design` | 5 | 2.9% |
| `pipeline-setup` | 3 | 1.7% |
| `invariant-shape` | 1 | 0.6% |

## Last year

237 sessions.

**Ran to an end without a report:** 78 of 232 sessions whose last run the core recorded as `completed` — 33.6%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**625,568,650 tokens** over 262 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,216,576 | 4,988,728 | 14,247,195 | 68,943,594 | 625,568,650 |
| messages per session | 110 | 241 | 449 | 715 | 30,531 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 84 | 35.4% |
| `engineer` | 77 | 32.5% |
| `atomaton` | 56 | 23.6% |
| `designer` | 17 | 7.2% |
| `architect` | 3 | 1.3% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 5,695 | 229 | 130 | 4% |
| `read` | 3,714 | 39 | 0 | 1.1% |
| `edit` | 1,186 | 20 | 0 | 1.7% |
| `grep` | 961 | 7 | 0 | 0.7% |
| `fetch` | 477 | 88 | 0 | 18.4% |
| `write` | 360 | 6 | 0 | 1.7% |
| `get_check_runs` | 246 | 11 | 0 | 4.5% |
| `get_issue` | 238 | 2 | 0 | 0.8% |
| `get_issue_comments` | 226 | 2 | 0 | 0.9% |
| `get_pr` | 225 | 1 | 0 | 0.4% |
| `list` | 211 | 2 | 0 | 0.9% |
| `check_merge_readiness` | 185 | 0 | 0 | 0% |
| `commit_and_push` | 176 | 16 | 0 | 9.1% |
| `load_skill` | 172 | 0 | 0 | 0% |
| `get_branch` | 144 | 0 | 0 | 0% |
| `get_pr_diff` | 131 | 0 | 0 | 0% |
| `create_pr` | 127 | 22 | 0 | 17.3% |
| `get_pr_reviews` | 102 | 0 | 0 | 0% |
| `glob` | 95 | 0 | 0 | 0% |
| `merge_pr` | 82 | 2 | 0 | 2.4% |
| `request_close_issue` | 82 | 0 | 0 | 0% |
| `create_sub_issue` | 65 | 4 | 0 | 6.2% |
| `list_pr_review_comments` | 64 | 1 | 0 | 1.6% |
| `update_pr` | 59 | 1 | 0 | 1.7% |
| `publish_draft` | 52 | 0 | 0 | 0% |
| `launch_sub_agent` | 44 | 0 | 0 | 0% |
| `search_issues` | 35 | 0 | 0 | 0% |
| `list_prs` | 29 | 0 | 0 | 0% |
| `sync_branch` | 16 | 4 | 0 | 25% |
| `merge_base_into_branch` | 15 | 0 | 0 | 0% |
| `delegate` | 14 | 0 | 0 | 0% |
| `create_root_issue` | 13 | 0 | 0 | 0% |
| `search_code` | 13 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `search_remote_code` | 9 | 1 | 0 | 11.1% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `list_issues` | 4 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `delegate_large` | 3 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 3,830 | 67.3% |
| `edit` | 908 | 15.9% |
| `search` | 537 | 9.4% |
| `open` | 256 | 4.5% |
| `verify` | 164 | 2.9% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 142 | 82.6% |
| `environment` | 8 | 4.7% |
| `vector-design` | 7 | 4.1% |
| `web-search` | 6 | 3.5% |
| `visual-design` | 5 | 2.9% |
| `pipeline-setup` | 3 | 1.7% |
| `invariant-shape` | 1 | 0.6% |

## All time

249 sessions.

**Ran to an end without a report:** 78 of 232 sessions whose last run the core recorded as `completed` — 33.6%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 12 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**625,568,650 tokens** over 262 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,216,576 | 4,988,728 | 14,247,195 | 68,943,594 | 625,568,650 |
| messages per session | 106 | 241 | 449 | 715 | 30,622 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 87 | 34.9% |
| `reviewer` | 86 | 34.5% |
| `atomaton` | 56 | 22.5% |
| `designer` | 17 | 6.8% |
| `architect` | 3 | 1.2% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 5,695 | 229 | 130 | 4% |
| `read` | 3,714 | 39 | 0 | 1.1% |
| `edit` | 1,186 | 20 | 0 | 1.7% |
| `grep` | 961 | 7 | 0 | 0.7% |
| `fetch` | 477 | 88 | 0 | 18.4% |
| `write` | 360 | 6 | 0 | 1.7% |
| `get_check_runs` | 246 | 11 | 0 | 4.5% |
| `get_issue` | 238 | 2 | 0 | 0.8% |
| `get_issue_comments` | 226 | 2 | 0 | 0.9% |
| `get_pr` | 225 | 1 | 0 | 0.4% |
| `list` | 211 | 2 | 0 | 0.9% |
| `check_merge_readiness` | 185 | 0 | 0 | 0% |
| `commit_and_push` | 176 | 16 | 0 | 9.1% |
| `load_skill` | 172 | 0 | 0 | 0% |
| `get_branch` | 144 | 0 | 0 | 0% |
| `get_pr_diff` | 131 | 0 | 0 | 0% |
| `create_pr` | 127 | 22 | 0 | 17.3% |
| `get_pr_reviews` | 102 | 0 | 0 | 0% |
| `glob` | 95 | 0 | 0 | 0% |
| `merge_pr` | 82 | 2 | 0 | 2.4% |
| `request_close_issue` | 82 | 0 | 0 | 0% |
| `create_sub_issue` | 65 | 4 | 0 | 6.2% |
| `list_pr_review_comments` | 64 | 1 | 0 | 1.6% |
| `update_pr` | 59 | 1 | 0 | 1.7% |
| `publish_draft` | 52 | 0 | 0 | 0% |
| `launch_sub_agent` | 44 | 0 | 0 | 0% |
| `search_issues` | 35 | 0 | 0 | 0% |
| `list_prs` | 29 | 0 | 0 | 0% |
| `sync_branch` | 16 | 4 | 0 | 25% |
| `merge_base_into_branch` | 15 | 0 | 0 | 0% |
| `delegate` | 14 | 0 | 0 | 0% |
| `create_root_issue` | 13 | 0 | 0 | 0% |
| `search_code` | 13 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `search_remote_code` | 9 | 1 | 0 | 11.1% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `list_issues` | 4 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `delegate_large` | 3 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 3,830 | 67.3% |
| `edit` | 908 | 15.9% |
| `search` | 537 | 9.4% |
| `open` | 256 | 4.5% |
| `verify` | 164 | 2.9% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 142 | 82.6% |
| `environment` | 8 | 4.7% |
| `vector-design` | 7 | 4.1% |
| `web-search` | 6 | 3.5% |
| `visual-design` | 5 | 2.9% |
| `pipeline-setup` | 3 | 1.7% |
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
