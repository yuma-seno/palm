# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-12.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 672 | 1.5% | 137 | 5,040 | 12 | 9.8 |
| Last 30 days | 672 | 1.5% | 137 | 5,040 | 12 | 9.8 |
| Last year | 672 | 1.5% | 137 | 5,040 | 12 | 9.8 |
| All time | 672 | 1.5% | 137 | 5,040 | 12 | 9.8 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 662 |
| `stopped` | 6 |
| `failed` | 4 |

## Last 7 days

214 sessions.

**Ran to an end without a report:** 71 of 209 sessions whose last run the core recorded as `completed` — 34%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**580,498,082 tokens** over 239 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,233,604 | 4,988,728 | 14,247,195 | 68,943,594 | 580,498,082 |
| messages per session | 111 | 241 | 429 | 715 | 28,194 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 73 | 34.1% |
| `engineer` | 72 | 33.6% |
| `atomaton` | 52 | 24.3% |
| `designer` | 14 | 6.5% |
| `architect` | 3 | 1.4% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 5,282 | 206 | 121 | 3.9% |
| `read` | 3,422 | 33 | 0 | 1% |
| `edit` | 1,141 | 19 | 0 | 1.7% |
| `grep` | 857 | 7 | 0 | 0.8% |
| `fetch` | 451 | 83 | 0 | 18.4% |
| `write` | 343 | 5 | 0 | 1.5% |
| `get_check_runs` | 226 | 11 | 0 | 4.9% |
| `get_issue` | 217 | 2 | 0 | 0.9% |
| `get_issue_comments` | 205 | 2 | 0 | 1% |
| `get_pr` | 203 | 1 | 0 | 0.5% |
| `list` | 200 | 2 | 0 | 1% |
| `check_merge_readiness` | 171 | 0 | 0 | 0% |
| `commit_and_push` | 165 | 16 | 0 | 9.7% |
| `load_skill` | 156 | 0 | 0 | 0% |
| `get_branch` | 129 | 0 | 0 | 0% |
| `get_pr_diff` | 123 | 0 | 0 | 0% |
| `create_pr` | 117 | 21 | 0 | 17.9% |
| `get_pr_reviews` | 93 | 0 | 0 | 0% |
| `glob` | 84 | 0 | 0 | 0% |
| `merge_pr` | 72 | 2 | 0 | 2.8% |
| `request_close_issue` | 72 | 0 | 0 | 0% |
| `create_sub_issue` | 61 | 4 | 0 | 6.6% |
| `update_pr` | 58 | 1 | 0 | 1.7% |
| `list_pr_review_comments` | 56 | 1 | 0 | 1.8% |
| `publish_draft` | 45 | 0 | 0 | 0% |
| `launch_sub_agent` | 41 | 0 | 0 | 0% |
| `search_issues` | 35 | 0 | 0 | 0% |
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
| `other` | 3,529 | 66.8% |
| `edit` | 855 | 16.2% |
| `search` | 501 | 9.5% |
| `open` | 240 | 4.5% |
| `verify` | 157 | 3% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 127 | 81.4% |
| `environment` | 7 | 4.5% |
| `vector-design` | 7 | 4.5% |
| `web-search` | 6 | 3.8% |
| `visual-design` | 5 | 3.2% |
| `pipeline-setup` | 3 | 1.9% |
| `invariant-shape` | 1 | 0.6% |

## Last 30 days

214 sessions.

**Ran to an end without a report:** 71 of 209 sessions whose last run the core recorded as `completed` — 34%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**580,498,082 tokens** over 239 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,233,604 | 4,988,728 | 14,247,195 | 68,943,594 | 580,498,082 |
| messages per session | 111 | 241 | 429 | 715 | 28,194 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 73 | 34.1% |
| `engineer` | 72 | 33.6% |
| `atomaton` | 52 | 24.3% |
| `designer` | 14 | 6.5% |
| `architect` | 3 | 1.4% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 5,282 | 206 | 121 | 3.9% |
| `read` | 3,422 | 33 | 0 | 1% |
| `edit` | 1,141 | 19 | 0 | 1.7% |
| `grep` | 857 | 7 | 0 | 0.8% |
| `fetch` | 451 | 83 | 0 | 18.4% |
| `write` | 343 | 5 | 0 | 1.5% |
| `get_check_runs` | 226 | 11 | 0 | 4.9% |
| `get_issue` | 217 | 2 | 0 | 0.9% |
| `get_issue_comments` | 205 | 2 | 0 | 1% |
| `get_pr` | 203 | 1 | 0 | 0.5% |
| `list` | 200 | 2 | 0 | 1% |
| `check_merge_readiness` | 171 | 0 | 0 | 0% |
| `commit_and_push` | 165 | 16 | 0 | 9.7% |
| `load_skill` | 156 | 0 | 0 | 0% |
| `get_branch` | 129 | 0 | 0 | 0% |
| `get_pr_diff` | 123 | 0 | 0 | 0% |
| `create_pr` | 117 | 21 | 0 | 17.9% |
| `get_pr_reviews` | 93 | 0 | 0 | 0% |
| `glob` | 84 | 0 | 0 | 0% |
| `merge_pr` | 72 | 2 | 0 | 2.8% |
| `request_close_issue` | 72 | 0 | 0 | 0% |
| `create_sub_issue` | 61 | 4 | 0 | 6.6% |
| `update_pr` | 58 | 1 | 0 | 1.7% |
| `list_pr_review_comments` | 56 | 1 | 0 | 1.8% |
| `publish_draft` | 45 | 0 | 0 | 0% |
| `launch_sub_agent` | 41 | 0 | 0 | 0% |
| `search_issues` | 35 | 0 | 0 | 0% |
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
| `other` | 3,529 | 66.8% |
| `edit` | 855 | 16.2% |
| `search` | 501 | 9.5% |
| `open` | 240 | 4.5% |
| `verify` | 157 | 3% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 127 | 81.4% |
| `environment` | 7 | 4.5% |
| `vector-design` | 7 | 4.5% |
| `web-search` | 6 | 3.8% |
| `visual-design` | 5 | 3.2% |
| `pipeline-setup` | 3 | 1.9% |
| `invariant-shape` | 1 | 0.6% |

## Last year

214 sessions.

**Ran to an end without a report:** 71 of 209 sessions whose last run the core recorded as `completed` — 34%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**580,498,082 tokens** over 239 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,233,604 | 4,988,728 | 14,247,195 | 68,943,594 | 580,498,082 |
| messages per session | 111 | 241 | 429 | 715 | 28,194 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 73 | 34.1% |
| `engineer` | 72 | 33.6% |
| `atomaton` | 52 | 24.3% |
| `designer` | 14 | 6.5% |
| `architect` | 3 | 1.4% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 5,282 | 206 | 121 | 3.9% |
| `read` | 3,422 | 33 | 0 | 1% |
| `edit` | 1,141 | 19 | 0 | 1.7% |
| `grep` | 857 | 7 | 0 | 0.8% |
| `fetch` | 451 | 83 | 0 | 18.4% |
| `write` | 343 | 5 | 0 | 1.5% |
| `get_check_runs` | 226 | 11 | 0 | 4.9% |
| `get_issue` | 217 | 2 | 0 | 0.9% |
| `get_issue_comments` | 205 | 2 | 0 | 1% |
| `get_pr` | 203 | 1 | 0 | 0.5% |
| `list` | 200 | 2 | 0 | 1% |
| `check_merge_readiness` | 171 | 0 | 0 | 0% |
| `commit_and_push` | 165 | 16 | 0 | 9.7% |
| `load_skill` | 156 | 0 | 0 | 0% |
| `get_branch` | 129 | 0 | 0 | 0% |
| `get_pr_diff` | 123 | 0 | 0 | 0% |
| `create_pr` | 117 | 21 | 0 | 17.9% |
| `get_pr_reviews` | 93 | 0 | 0 | 0% |
| `glob` | 84 | 0 | 0 | 0% |
| `merge_pr` | 72 | 2 | 0 | 2.8% |
| `request_close_issue` | 72 | 0 | 0 | 0% |
| `create_sub_issue` | 61 | 4 | 0 | 6.6% |
| `update_pr` | 58 | 1 | 0 | 1.7% |
| `list_pr_review_comments` | 56 | 1 | 0 | 1.8% |
| `publish_draft` | 45 | 0 | 0 | 0% |
| `launch_sub_agent` | 41 | 0 | 0 | 0% |
| `search_issues` | 35 | 0 | 0 | 0% |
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
| `other` | 3,529 | 66.8% |
| `edit` | 855 | 16.2% |
| `search` | 501 | 9.5% |
| `open` | 240 | 4.5% |
| `verify` | 157 | 3% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 127 | 81.4% |
| `environment` | 7 | 4.5% |
| `vector-design` | 7 | 4.5% |
| `web-search` | 6 | 3.8% |
| `visual-design` | 5 | 3.2% |
| `pipeline-setup` | 3 | 1.9% |
| `invariant-shape` | 1 | 0.6% |

## All time

224 sessions.

**Ran to an end without a report:** 71 of 209 sessions whose last run the core recorded as `completed` — 34%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 10 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**580,498,082 tokens** over 239 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,233,604 | 4,988,728 | 14,247,195 | 68,943,594 | 580,498,082 |
| messages per session | 108 | 241 | 429 | 715 | 28,265 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 81 | 36.2% |
| `reviewer` | 74 | 33% |
| `atomaton` | 52 | 23.2% |
| `designer` | 14 | 6.3% |
| `architect` | 3 | 1.3% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 5,282 | 206 | 121 | 3.9% |
| `read` | 3,422 | 33 | 0 | 1% |
| `edit` | 1,141 | 19 | 0 | 1.7% |
| `grep` | 857 | 7 | 0 | 0.8% |
| `fetch` | 451 | 83 | 0 | 18.4% |
| `write` | 343 | 5 | 0 | 1.5% |
| `get_check_runs` | 226 | 11 | 0 | 4.9% |
| `get_issue` | 217 | 2 | 0 | 0.9% |
| `get_issue_comments` | 205 | 2 | 0 | 1% |
| `get_pr` | 203 | 1 | 0 | 0.5% |
| `list` | 200 | 2 | 0 | 1% |
| `check_merge_readiness` | 171 | 0 | 0 | 0% |
| `commit_and_push` | 165 | 16 | 0 | 9.7% |
| `load_skill` | 156 | 0 | 0 | 0% |
| `get_branch` | 129 | 0 | 0 | 0% |
| `get_pr_diff` | 123 | 0 | 0 | 0% |
| `create_pr` | 117 | 21 | 0 | 17.9% |
| `get_pr_reviews` | 93 | 0 | 0 | 0% |
| `glob` | 84 | 0 | 0 | 0% |
| `merge_pr` | 72 | 2 | 0 | 2.8% |
| `request_close_issue` | 72 | 0 | 0 | 0% |
| `create_sub_issue` | 61 | 4 | 0 | 6.6% |
| `update_pr` | 58 | 1 | 0 | 1.7% |
| `list_pr_review_comments` | 56 | 1 | 0 | 1.8% |
| `publish_draft` | 45 | 0 | 0 | 0% |
| `launch_sub_agent` | 41 | 0 | 0 | 0% |
| `search_issues` | 35 | 0 | 0 | 0% |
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
| `other` | 3,529 | 66.8% |
| `edit` | 855 | 16.2% |
| `search` | 501 | 9.5% |
| `open` | 240 | 4.5% |
| `verify` | 157 | 3% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 127 | 81.4% |
| `environment` | 7 | 4.5% |
| `vector-design` | 7 | 4.5% |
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
