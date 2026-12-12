# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-12.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 666 | 1.5% | 137 | 5,040 | 12 | 9.8 |
| Last 30 days | 666 | 1.5% | 137 | 5,040 | 12 | 9.8 |
| Last year | 666 | 1.5% | 137 | 5,040 | 12 | 9.8 |
| All time | 666 | 1.5% | 137 | 5,040 | 12 | 9.8 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 656 |
| `stopped` | 6 |
| `failed` | 4 |

## Last 7 days

211 sessions.

**Ran to an end without a report:** 69 of 206 sessions whose last run the core recorded as `completed` — 33.5%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**578,656,225 tokens** over 237 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,316,695 | 4,988,728 | 14,247,195 | 68,943,594 | 578,656,225 |
| messages per session | 111 | 241 | 422 | 715 | 27,834 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 72 | 34.1% |
| `engineer` | 70 | 33.2% |
| `atomaton` | 52 | 24.6% |
| `designer` | 14 | 6.6% |
| `architect` | 3 | 1.4% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 5,184 | 202 | 116 | 3.9% |
| `read` | 3,401 | 32 | 0 | 0.9% |
| `edit` | 1,117 | 19 | 0 | 1.7% |
| `grep` | 855 | 7 | 0 | 0.8% |
| `fetch` | 446 | 83 | 0 | 18.6% |
| `write` | 334 | 5 | 0 | 1.5% |
| `get_check_runs` | 226 | 11 | 0 | 4.9% |
| `get_issue` | 212 | 2 | 0 | 0.9% |
| `get_issue_comments` | 200 | 2 | 0 | 1% |
| `get_pr` | 200 | 1 | 0 | 0.5% |
| `list` | 200 | 2 | 0 | 1% |
| `check_merge_readiness` | 170 | 0 | 0 | 0% |
| `commit_and_push` | 162 | 16 | 0 | 9.9% |
| `load_skill` | 155 | 0 | 0 | 0% |
| `get_branch` | 125 | 0 | 0 | 0% |
| `get_pr_diff` | 122 | 0 | 0 | 0% |
| `create_pr` | 115 | 21 | 0 | 18.3% |
| `get_pr_reviews` | 92 | 0 | 0 | 0% |
| `glob` | 82 | 0 | 0 | 0% |
| `merge_pr` | 71 | 2 | 0 | 2.8% |
| `request_close_issue` | 70 | 0 | 0 | 0% |
| `create_sub_issue` | 61 | 4 | 0 | 6.6% |
| `update_pr` | 58 | 1 | 0 | 1.7% |
| `list_pr_review_comments` | 55 | 1 | 0 | 1.8% |
| `publish_draft` | 45 | 0 | 0 | 0% |
| `launch_sub_agent` | 41 | 0 | 0 | 0% |
| `search_issues` | 34 | 0 | 0 | 0% |
| `list_prs` | 28 | 0 | 0 | 0% |
| `delegate` | 14 | 0 | 0 | 0% |
| `create_root_issue` | 13 | 0 | 0 | 0% |
| `sync_branch` | 13 | 4 | 0 | 30.8% |
| `merge_base_into_branch` | 12 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `search_code` | 11 | 0 | 0 | 0% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `list_issues` | 4 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `delegate_large` | 3 | 0 | 0 | 0% |
| `search_remote_code` | 3 | 1 | 0 | 33.3% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 3,440 | 66.4% |
| `edit` | 848 | 16.4% |
| `search` | 500 | 9.6% |
| `open` | 239 | 4.6% |
| `verify` | 157 | 3% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 126 | 81.3% |
| `environment` | 7 | 4.5% |
| `vector-design` | 7 | 4.5% |
| `web-search` | 6 | 3.9% |
| `visual-design` | 5 | 3.2% |
| `pipeline-setup` | 3 | 1.9% |
| `invariant-shape` | 1 | 0.6% |

## Last 30 days

211 sessions.

**Ran to an end without a report:** 69 of 206 sessions whose last run the core recorded as `completed` — 33.5%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**578,656,225 tokens** over 237 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,316,695 | 4,988,728 | 14,247,195 | 68,943,594 | 578,656,225 |
| messages per session | 111 | 241 | 422 | 715 | 27,834 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 72 | 34.1% |
| `engineer` | 70 | 33.2% |
| `atomaton` | 52 | 24.6% |
| `designer` | 14 | 6.6% |
| `architect` | 3 | 1.4% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 5,184 | 202 | 116 | 3.9% |
| `read` | 3,401 | 32 | 0 | 0.9% |
| `edit` | 1,117 | 19 | 0 | 1.7% |
| `grep` | 855 | 7 | 0 | 0.8% |
| `fetch` | 446 | 83 | 0 | 18.6% |
| `write` | 334 | 5 | 0 | 1.5% |
| `get_check_runs` | 226 | 11 | 0 | 4.9% |
| `get_issue` | 212 | 2 | 0 | 0.9% |
| `get_issue_comments` | 200 | 2 | 0 | 1% |
| `get_pr` | 200 | 1 | 0 | 0.5% |
| `list` | 200 | 2 | 0 | 1% |
| `check_merge_readiness` | 170 | 0 | 0 | 0% |
| `commit_and_push` | 162 | 16 | 0 | 9.9% |
| `load_skill` | 155 | 0 | 0 | 0% |
| `get_branch` | 125 | 0 | 0 | 0% |
| `get_pr_diff` | 122 | 0 | 0 | 0% |
| `create_pr` | 115 | 21 | 0 | 18.3% |
| `get_pr_reviews` | 92 | 0 | 0 | 0% |
| `glob` | 82 | 0 | 0 | 0% |
| `merge_pr` | 71 | 2 | 0 | 2.8% |
| `request_close_issue` | 70 | 0 | 0 | 0% |
| `create_sub_issue` | 61 | 4 | 0 | 6.6% |
| `update_pr` | 58 | 1 | 0 | 1.7% |
| `list_pr_review_comments` | 55 | 1 | 0 | 1.8% |
| `publish_draft` | 45 | 0 | 0 | 0% |
| `launch_sub_agent` | 41 | 0 | 0 | 0% |
| `search_issues` | 34 | 0 | 0 | 0% |
| `list_prs` | 28 | 0 | 0 | 0% |
| `delegate` | 14 | 0 | 0 | 0% |
| `create_root_issue` | 13 | 0 | 0 | 0% |
| `sync_branch` | 13 | 4 | 0 | 30.8% |
| `merge_base_into_branch` | 12 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `search_code` | 11 | 0 | 0 | 0% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `list_issues` | 4 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `delegate_large` | 3 | 0 | 0 | 0% |
| `search_remote_code` | 3 | 1 | 0 | 33.3% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 3,440 | 66.4% |
| `edit` | 848 | 16.4% |
| `search` | 500 | 9.6% |
| `open` | 239 | 4.6% |
| `verify` | 157 | 3% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 126 | 81.3% |
| `environment` | 7 | 4.5% |
| `vector-design` | 7 | 4.5% |
| `web-search` | 6 | 3.9% |
| `visual-design` | 5 | 3.2% |
| `pipeline-setup` | 3 | 1.9% |
| `invariant-shape` | 1 | 0.6% |

## Last year

211 sessions.

**Ran to an end without a report:** 69 of 206 sessions whose last run the core recorded as `completed` — 33.5%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**578,656,225 tokens** over 237 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,316,695 | 4,988,728 | 14,247,195 | 68,943,594 | 578,656,225 |
| messages per session | 111 | 241 | 422 | 715 | 27,834 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 72 | 34.1% |
| `engineer` | 70 | 33.2% |
| `atomaton` | 52 | 24.6% |
| `designer` | 14 | 6.6% |
| `architect` | 3 | 1.4% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 5,184 | 202 | 116 | 3.9% |
| `read` | 3,401 | 32 | 0 | 0.9% |
| `edit` | 1,117 | 19 | 0 | 1.7% |
| `grep` | 855 | 7 | 0 | 0.8% |
| `fetch` | 446 | 83 | 0 | 18.6% |
| `write` | 334 | 5 | 0 | 1.5% |
| `get_check_runs` | 226 | 11 | 0 | 4.9% |
| `get_issue` | 212 | 2 | 0 | 0.9% |
| `get_issue_comments` | 200 | 2 | 0 | 1% |
| `get_pr` | 200 | 1 | 0 | 0.5% |
| `list` | 200 | 2 | 0 | 1% |
| `check_merge_readiness` | 170 | 0 | 0 | 0% |
| `commit_and_push` | 162 | 16 | 0 | 9.9% |
| `load_skill` | 155 | 0 | 0 | 0% |
| `get_branch` | 125 | 0 | 0 | 0% |
| `get_pr_diff` | 122 | 0 | 0 | 0% |
| `create_pr` | 115 | 21 | 0 | 18.3% |
| `get_pr_reviews` | 92 | 0 | 0 | 0% |
| `glob` | 82 | 0 | 0 | 0% |
| `merge_pr` | 71 | 2 | 0 | 2.8% |
| `request_close_issue` | 70 | 0 | 0 | 0% |
| `create_sub_issue` | 61 | 4 | 0 | 6.6% |
| `update_pr` | 58 | 1 | 0 | 1.7% |
| `list_pr_review_comments` | 55 | 1 | 0 | 1.8% |
| `publish_draft` | 45 | 0 | 0 | 0% |
| `launch_sub_agent` | 41 | 0 | 0 | 0% |
| `search_issues` | 34 | 0 | 0 | 0% |
| `list_prs` | 28 | 0 | 0 | 0% |
| `delegate` | 14 | 0 | 0 | 0% |
| `create_root_issue` | 13 | 0 | 0 | 0% |
| `sync_branch` | 13 | 4 | 0 | 30.8% |
| `merge_base_into_branch` | 12 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `search_code` | 11 | 0 | 0 | 0% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `list_issues` | 4 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `delegate_large` | 3 | 0 | 0 | 0% |
| `search_remote_code` | 3 | 1 | 0 | 33.3% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 3,440 | 66.4% |
| `edit` | 848 | 16.4% |
| `search` | 500 | 9.6% |
| `open` | 239 | 4.6% |
| `verify` | 157 | 3% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 126 | 81.3% |
| `environment` | 7 | 4.5% |
| `vector-design` | 7 | 4.5% |
| `web-search` | 6 | 3.9% |
| `visual-design` | 5 | 3.2% |
| `pipeline-setup` | 3 | 1.9% |
| `invariant-shape` | 1 | 0.6% |

## All time

220 sessions.

**Ran to an end without a report:** 69 of 206 sessions whose last run the core recorded as `completed` — 33.5%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 9 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**578,656,225 tokens** over 237 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,316,695 | 4,988,728 | 14,247,195 | 68,943,594 | 578,656,225 |
| messages per session | 108 | 241 | 422 | 715 | 27,902 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 78 | 35.5% |
| `reviewer` | 73 | 33.2% |
| `atomaton` | 52 | 23.6% |
| `designer` | 14 | 6.4% |
| `architect` | 3 | 1.4% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 5,184 | 202 | 116 | 3.9% |
| `read` | 3,401 | 32 | 0 | 0.9% |
| `edit` | 1,117 | 19 | 0 | 1.7% |
| `grep` | 855 | 7 | 0 | 0.8% |
| `fetch` | 446 | 83 | 0 | 18.6% |
| `write` | 334 | 5 | 0 | 1.5% |
| `get_check_runs` | 226 | 11 | 0 | 4.9% |
| `get_issue` | 212 | 2 | 0 | 0.9% |
| `get_issue_comments` | 200 | 2 | 0 | 1% |
| `get_pr` | 200 | 1 | 0 | 0.5% |
| `list` | 200 | 2 | 0 | 1% |
| `check_merge_readiness` | 170 | 0 | 0 | 0% |
| `commit_and_push` | 162 | 16 | 0 | 9.9% |
| `load_skill` | 155 | 0 | 0 | 0% |
| `get_branch` | 125 | 0 | 0 | 0% |
| `get_pr_diff` | 122 | 0 | 0 | 0% |
| `create_pr` | 115 | 21 | 0 | 18.3% |
| `get_pr_reviews` | 92 | 0 | 0 | 0% |
| `glob` | 82 | 0 | 0 | 0% |
| `merge_pr` | 71 | 2 | 0 | 2.8% |
| `request_close_issue` | 70 | 0 | 0 | 0% |
| `create_sub_issue` | 61 | 4 | 0 | 6.6% |
| `update_pr` | 58 | 1 | 0 | 1.7% |
| `list_pr_review_comments` | 55 | 1 | 0 | 1.8% |
| `publish_draft` | 45 | 0 | 0 | 0% |
| `launch_sub_agent` | 41 | 0 | 0 | 0% |
| `search_issues` | 34 | 0 | 0 | 0% |
| `list_prs` | 28 | 0 | 0 | 0% |
| `delegate` | 14 | 0 | 0 | 0% |
| `create_root_issue` | 13 | 0 | 0 | 0% |
| `sync_branch` | 13 | 4 | 0 | 30.8% |
| `merge_base_into_branch` | 12 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `search_code` | 11 | 0 | 0 | 0% |
| `delegate_readonly` | 6 | 0 | 0 | 0% |
| `list_issues` | 4 | 0 | 0 | 0% |
| `open_base_edit_pr` | 4 | 3 | 0 | 75% |
| `delegate_large` | 3 | 0 | 0 | 0% |
| `search_remote_code` | 3 | 1 | 0 | 33.3% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 3,440 | 66.4% |
| `edit` | 848 | 16.4% |
| `search` | 500 | 9.6% |
| `open` | 239 | 4.6% |
| `verify` | 157 | 3% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 126 | 81.3% |
| `environment` | 7 | 4.5% |
| `vector-design` | 7 | 4.5% |
| `web-search` | 6 | 3.9% |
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
