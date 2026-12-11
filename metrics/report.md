# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-11.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 409 | 1.2% | 115 | 1,752 | 9 | 10.4 |
| Last 30 days | 409 | 1.2% | 115 | 1,752 | 9 | 10.4 |
| Last year | 409 | 1.2% | 115 | 1,752 | 9 | 10.4 |
| All time | 409 | 1.2% | 115 | 1,752 | 9 | 10.4 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 404 |
| `stopped` | 3 |
| `failed` | 2 |

## Last 7 days

145 sessions.

**Ran to an end without a report:** 46 of 142 sessions whose last run the core recorded as `completed` — 32.4%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**301,050,483 tokens** over 159 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**92.8% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,093,718 | 3,589,276 | 14,247,195 | 39,466,498 | 301,050,483 |
| messages per session | 106 | 241 | 321 | 630 | 17,869 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 49 | 33.8% |
| `reviewer` | 48 | 33.1% |
| `atomaton` | 43 | 29.7% |
| `architect` | 3 | 2.1% |
| `designer` | 2 | 1.4% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 3,092 | 115 | 76 | 3.7% |
| `read` | 2,204 | 23 | 0 | 1% |
| `edit` | 881 | 15 | 0 | 1.7% |
| `grep` | 535 | 6 | 0 | 1.1% |
| `fetch` | 285 | 32 | 0 | 11.2% |
| `write` | 260 | 2 | 0 | 0.8% |
| `get_issue` | 166 | 2 | 0 | 1.2% |
| `list` | 162 | 2 | 0 | 1.2% |
| `get_check_runs` | 156 | 6 | 0 | 3.8% |
| `get_issue_comments` | 148 | 2 | 0 | 1.4% |
| `get_pr` | 146 | 1 | 0 | 0.7% |
| `check_merge_readiness` | 125 | 0 | 0 | 0% |
| `commit_and_push` | 116 | 10 | 0 | 8.6% |
| `load_skill` | 106 | 0 | 0 | 0% |
| `get_branch` | 97 | 0 | 0 | 0% |
| `create_pr` | 87 | 17 | 0 | 19.5% |
| `get_pr_diff` | 85 | 0 | 0 | 0% |
| `get_pr_reviews` | 72 | 0 | 0 | 0% |
| `glob` | 61 | 0 | 0 | 0% |
| `merge_pr` | 49 | 2 | 0 | 4.1% |
| `list_pr_review_comments` | 46 | 1 | 0 | 2.2% |
| `request_close_issue` | 46 | 0 | 0 | 0% |
| `update_pr` | 46 | 1 | 0 | 2.2% |
| `create_sub_issue` | 42 | 1 | 0 | 2.4% |
| `launch_sub_agent` | 29 | 0 | 0 | 0% |
| `search_issues` | 25 | 0 | 0 | 0% |
| `list_prs` | 22 | 0 | 0 | 0% |
| `publish_draft` | 12 | 0 | 0 | 0% |
| `merge_base_into_branch` | 11 | 0 | 0 | 0% |
| `attach_file` | 10 | 10 | 0 | 100% |
| `delegate` | 10 | 0 | 0 | 0% |
| `sync_branch` | 10 | 3 | 0 | 30% |
| `create_root_issue` | 8 | 0 | 0 | 0% |
| `search_code` | 8 | 0 | 0 | 0% |
| `delegate_readonly` | 3 | 0 | 0 | 0% |
| `list_issues` | 3 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |
| `search_remote_code` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 2,081 | 67.3% |
| `edit` | 429 | 13.9% |
| `search` | 314 | 10.2% |
| `open` | 153 | 4.9% |
| `verify` | 115 | 3.7% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 86 | 81.1% |
| `environment` | 6 | 5.7% |
| `web-search` | 4 | 3.8% |
| `pipeline-setup` | 3 | 2.8% |
| `vector-design` | 3 | 2.8% |
| `visual-design` | 3 | 2.8% |
| `invariant-shape` | 1 | 0.9% |

## Last 30 days

145 sessions.

**Ran to an end without a report:** 46 of 142 sessions whose last run the core recorded as `completed` — 32.4%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**301,050,483 tokens** over 159 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**92.8% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,093,718 | 3,589,276 | 14,247,195 | 39,466,498 | 301,050,483 |
| messages per session | 106 | 241 | 321 | 630 | 17,869 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 49 | 33.8% |
| `reviewer` | 48 | 33.1% |
| `atomaton` | 43 | 29.7% |
| `architect` | 3 | 2.1% |
| `designer` | 2 | 1.4% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 3,092 | 115 | 76 | 3.7% |
| `read` | 2,204 | 23 | 0 | 1% |
| `edit` | 881 | 15 | 0 | 1.7% |
| `grep` | 535 | 6 | 0 | 1.1% |
| `fetch` | 285 | 32 | 0 | 11.2% |
| `write` | 260 | 2 | 0 | 0.8% |
| `get_issue` | 166 | 2 | 0 | 1.2% |
| `list` | 162 | 2 | 0 | 1.2% |
| `get_check_runs` | 156 | 6 | 0 | 3.8% |
| `get_issue_comments` | 148 | 2 | 0 | 1.4% |
| `get_pr` | 146 | 1 | 0 | 0.7% |
| `check_merge_readiness` | 125 | 0 | 0 | 0% |
| `commit_and_push` | 116 | 10 | 0 | 8.6% |
| `load_skill` | 106 | 0 | 0 | 0% |
| `get_branch` | 97 | 0 | 0 | 0% |
| `create_pr` | 87 | 17 | 0 | 19.5% |
| `get_pr_diff` | 85 | 0 | 0 | 0% |
| `get_pr_reviews` | 72 | 0 | 0 | 0% |
| `glob` | 61 | 0 | 0 | 0% |
| `merge_pr` | 49 | 2 | 0 | 4.1% |
| `list_pr_review_comments` | 46 | 1 | 0 | 2.2% |
| `request_close_issue` | 46 | 0 | 0 | 0% |
| `update_pr` | 46 | 1 | 0 | 2.2% |
| `create_sub_issue` | 42 | 1 | 0 | 2.4% |
| `launch_sub_agent` | 29 | 0 | 0 | 0% |
| `search_issues` | 25 | 0 | 0 | 0% |
| `list_prs` | 22 | 0 | 0 | 0% |
| `publish_draft` | 12 | 0 | 0 | 0% |
| `merge_base_into_branch` | 11 | 0 | 0 | 0% |
| `attach_file` | 10 | 10 | 0 | 100% |
| `delegate` | 10 | 0 | 0 | 0% |
| `sync_branch` | 10 | 3 | 0 | 30% |
| `create_root_issue` | 8 | 0 | 0 | 0% |
| `search_code` | 8 | 0 | 0 | 0% |
| `delegate_readonly` | 3 | 0 | 0 | 0% |
| `list_issues` | 3 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |
| `search_remote_code` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 2,081 | 67.3% |
| `edit` | 429 | 13.9% |
| `search` | 314 | 10.2% |
| `open` | 153 | 4.9% |
| `verify` | 115 | 3.7% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 86 | 81.1% |
| `environment` | 6 | 5.7% |
| `web-search` | 4 | 3.8% |
| `pipeline-setup` | 3 | 2.8% |
| `vector-design` | 3 | 2.8% |
| `visual-design` | 3 | 2.8% |
| `invariant-shape` | 1 | 0.9% |

## Last year

145 sessions.

**Ran to an end without a report:** 46 of 142 sessions whose last run the core recorded as `completed` — 32.4%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**301,050,483 tokens** over 159 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**92.8% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,093,718 | 3,589,276 | 14,247,195 | 39,466,498 | 301,050,483 |
| messages per session | 106 | 241 | 321 | 630 | 17,869 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 49 | 33.8% |
| `reviewer` | 48 | 33.1% |
| `atomaton` | 43 | 29.7% |
| `architect` | 3 | 2.1% |
| `designer` | 2 | 1.4% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 3,092 | 115 | 76 | 3.7% |
| `read` | 2,204 | 23 | 0 | 1% |
| `edit` | 881 | 15 | 0 | 1.7% |
| `grep` | 535 | 6 | 0 | 1.1% |
| `fetch` | 285 | 32 | 0 | 11.2% |
| `write` | 260 | 2 | 0 | 0.8% |
| `get_issue` | 166 | 2 | 0 | 1.2% |
| `list` | 162 | 2 | 0 | 1.2% |
| `get_check_runs` | 156 | 6 | 0 | 3.8% |
| `get_issue_comments` | 148 | 2 | 0 | 1.4% |
| `get_pr` | 146 | 1 | 0 | 0.7% |
| `check_merge_readiness` | 125 | 0 | 0 | 0% |
| `commit_and_push` | 116 | 10 | 0 | 8.6% |
| `load_skill` | 106 | 0 | 0 | 0% |
| `get_branch` | 97 | 0 | 0 | 0% |
| `create_pr` | 87 | 17 | 0 | 19.5% |
| `get_pr_diff` | 85 | 0 | 0 | 0% |
| `get_pr_reviews` | 72 | 0 | 0 | 0% |
| `glob` | 61 | 0 | 0 | 0% |
| `merge_pr` | 49 | 2 | 0 | 4.1% |
| `list_pr_review_comments` | 46 | 1 | 0 | 2.2% |
| `request_close_issue` | 46 | 0 | 0 | 0% |
| `update_pr` | 46 | 1 | 0 | 2.2% |
| `create_sub_issue` | 42 | 1 | 0 | 2.4% |
| `launch_sub_agent` | 29 | 0 | 0 | 0% |
| `search_issues` | 25 | 0 | 0 | 0% |
| `list_prs` | 22 | 0 | 0 | 0% |
| `publish_draft` | 12 | 0 | 0 | 0% |
| `merge_base_into_branch` | 11 | 0 | 0 | 0% |
| `attach_file` | 10 | 10 | 0 | 100% |
| `delegate` | 10 | 0 | 0 | 0% |
| `sync_branch` | 10 | 3 | 0 | 30% |
| `create_root_issue` | 8 | 0 | 0 | 0% |
| `search_code` | 8 | 0 | 0 | 0% |
| `delegate_readonly` | 3 | 0 | 0 | 0% |
| `list_issues` | 3 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |
| `search_remote_code` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 2,081 | 67.3% |
| `edit` | 429 | 13.9% |
| `search` | 314 | 10.2% |
| `open` | 153 | 4.9% |
| `verify` | 115 | 3.7% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 86 | 81.1% |
| `environment` | 6 | 5.7% |
| `web-search` | 4 | 3.8% |
| `pipeline-setup` | 3 | 2.8% |
| `vector-design` | 3 | 2.8% |
| `visual-design` | 3 | 2.8% |
| `invariant-shape` | 1 | 0.9% |

## All time

148 sessions.

**Ran to an end without a report:** 46 of 142 sessions whose last run the core recorded as `completed` — 32.4%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 3 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**301,050,483 tokens** over 159 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**92.8% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,093,718 | 3,589,276 | 14,247,195 | 39,466,498 | 301,050,483 |
| messages per session | 104 | 241 | 321 | 630 | 17,878 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 52 | 35.1% |
| `reviewer` | 48 | 32.4% |
| `atomaton` | 43 | 29.1% |
| `architect` | 3 | 2% |
| `designer` | 2 | 1.4% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 3,092 | 115 | 76 | 3.7% |
| `read` | 2,204 | 23 | 0 | 1% |
| `edit` | 881 | 15 | 0 | 1.7% |
| `grep` | 535 | 6 | 0 | 1.1% |
| `fetch` | 285 | 32 | 0 | 11.2% |
| `write` | 260 | 2 | 0 | 0.8% |
| `get_issue` | 166 | 2 | 0 | 1.2% |
| `list` | 162 | 2 | 0 | 1.2% |
| `get_check_runs` | 156 | 6 | 0 | 3.8% |
| `get_issue_comments` | 148 | 2 | 0 | 1.4% |
| `get_pr` | 146 | 1 | 0 | 0.7% |
| `check_merge_readiness` | 125 | 0 | 0 | 0% |
| `commit_and_push` | 116 | 10 | 0 | 8.6% |
| `load_skill` | 106 | 0 | 0 | 0% |
| `get_branch` | 97 | 0 | 0 | 0% |
| `create_pr` | 87 | 17 | 0 | 19.5% |
| `get_pr_diff` | 85 | 0 | 0 | 0% |
| `get_pr_reviews` | 72 | 0 | 0 | 0% |
| `glob` | 61 | 0 | 0 | 0% |
| `merge_pr` | 49 | 2 | 0 | 4.1% |
| `list_pr_review_comments` | 46 | 1 | 0 | 2.2% |
| `request_close_issue` | 46 | 0 | 0 | 0% |
| `update_pr` | 46 | 1 | 0 | 2.2% |
| `create_sub_issue` | 42 | 1 | 0 | 2.4% |
| `launch_sub_agent` | 29 | 0 | 0 | 0% |
| `search_issues` | 25 | 0 | 0 | 0% |
| `list_prs` | 22 | 0 | 0 | 0% |
| `publish_draft` | 12 | 0 | 0 | 0% |
| `merge_base_into_branch` | 11 | 0 | 0 | 0% |
| `attach_file` | 10 | 10 | 0 | 100% |
| `delegate` | 10 | 0 | 0 | 0% |
| `sync_branch` | 10 | 3 | 0 | 30% |
| `create_root_issue` | 8 | 0 | 0 | 0% |
| `search_code` | 8 | 0 | 0 | 0% |
| `delegate_readonly` | 3 | 0 | 0 | 0% |
| `list_issues` | 3 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |
| `search_remote_code` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 2,081 | 67.3% |
| `edit` | 429 | 13.9% |
| `search` | 314 | 10.2% |
| `open` | 153 | 4.9% |
| `verify` | 115 | 3.7% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 86 | 81.1% |
| `environment` | 6 | 5.7% |
| `web-search` | 4 | 3.8% |
| `pipeline-setup` | 3 | 2.8% |
| `vector-design` | 3 | 2.8% |
| `visual-design` | 3 | 2.8% |
| `invariant-shape` | 1 | 0.9% |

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
