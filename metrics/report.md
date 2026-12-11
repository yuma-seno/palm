# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-11.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 406 | 1.2% | 115 | 1,752 | 9 | 10.5 |
| Last 30 days | 406 | 1.2% | 115 | 1,752 | 9 | 10.5 |
| Last year | 406 | 1.2% | 115 | 1,752 | 9 | 10.5 |
| All time | 406 | 1.2% | 115 | 1,752 | 9 | 10.5 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 401 |
| `stopped` | 3 |
| `failed` | 2 |

## Last 7 days

142 sessions.

**Ran to an end without a report:** 44 of 139 sessions whose last run the core recorded as `completed` — 31.7%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**301,022,378 tokens** over 158 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**92.8% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,093,746 | 3,589,276 | 14,247,195 | 39,466,498 | 301,022,378 |
| messages per session | 107 | 241 | 321 | 630 | 17,735 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 48 | 33.8% |
| `reviewer` | 48 | 33.8% |
| `atomaton` | 41 | 28.9% |
| `architect` | 3 | 2.1% |
| `designer` | 2 | 1.4% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 3,062 | 115 | 76 | 3.8% |
| `read` | 2,194 | 23 | 0 | 1% |
| `edit` | 876 | 14 | 0 | 1.6% |
| `grep` | 534 | 6 | 0 | 1.1% |
| `fetch` | 277 | 31 | 0 | 11.2% |
| `write` | 260 | 2 | 0 | 0.8% |
| `get_issue` | 165 | 2 | 0 | 1.2% |
| `list` | 162 | 2 | 0 | 1.2% |
| `get_check_runs` | 156 | 6 | 0 | 3.8% |
| `get_issue_comments` | 147 | 2 | 0 | 1.4% |
| `get_pr` | 146 | 1 | 0 | 0.7% |
| `check_merge_readiness` | 125 | 0 | 0 | 0% |
| `commit_and_push` | 114 | 10 | 0 | 8.8% |
| `load_skill` | 103 | 0 | 0 | 0% |
| `get_branch` | 96 | 0 | 0 | 0% |
| `create_pr` | 85 | 17 | 0 | 20% |
| `get_pr_diff` | 85 | 0 | 0 | 0% |
| `get_pr_reviews` | 72 | 0 | 0 | 0% |
| `glob` | 61 | 0 | 0 | 0% |
| `merge_pr` | 49 | 2 | 0 | 4.1% |
| `list_pr_review_comments` | 46 | 1 | 0 | 2.2% |
| `request_close_issue` | 46 | 0 | 0 | 0% |
| `update_pr` | 46 | 1 | 0 | 2.2% |
| `create_sub_issue` | 42 | 1 | 0 | 2.4% |
| `launch_sub_agent` | 29 | 0 | 0 | 0% |
| `search_issues` | 23 | 0 | 0 | 0% |
| `list_prs` | 22 | 0 | 0 | 0% |
| `publish_draft` | 12 | 0 | 0 | 0% |
| `merge_base_into_branch` | 11 | 0 | 0 | 0% |
| `delegate` | 10 | 0 | 0 | 0% |
| `sync_branch` | 10 | 3 | 0 | 30% |
| `attach_file` | 9 | 9 | 0 | 100% |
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
| `other` | 2,070 | 67.6% |
| `edit` | 424 | 13.8% |
| `search` | 306 | 10% |
| `open` | 149 | 4.9% |
| `verify` | 113 | 3.7% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 84 | 81.6% |
| `environment` | 6 | 5.8% |
| `pipeline-setup` | 3 | 2.9% |
| `vector-design` | 3 | 2.9% |
| `visual-design` | 3 | 2.9% |
| `web-search` | 3 | 2.9% |
| `invariant-shape` | 1 | 1% |

## Last 30 days

142 sessions.

**Ran to an end without a report:** 44 of 139 sessions whose last run the core recorded as `completed` — 31.7%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**301,022,378 tokens** over 158 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**92.8% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,093,746 | 3,589,276 | 14,247,195 | 39,466,498 | 301,022,378 |
| messages per session | 107 | 241 | 321 | 630 | 17,735 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 48 | 33.8% |
| `reviewer` | 48 | 33.8% |
| `atomaton` | 41 | 28.9% |
| `architect` | 3 | 2.1% |
| `designer` | 2 | 1.4% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 3,062 | 115 | 76 | 3.8% |
| `read` | 2,194 | 23 | 0 | 1% |
| `edit` | 876 | 14 | 0 | 1.6% |
| `grep` | 534 | 6 | 0 | 1.1% |
| `fetch` | 277 | 31 | 0 | 11.2% |
| `write` | 260 | 2 | 0 | 0.8% |
| `get_issue` | 165 | 2 | 0 | 1.2% |
| `list` | 162 | 2 | 0 | 1.2% |
| `get_check_runs` | 156 | 6 | 0 | 3.8% |
| `get_issue_comments` | 147 | 2 | 0 | 1.4% |
| `get_pr` | 146 | 1 | 0 | 0.7% |
| `check_merge_readiness` | 125 | 0 | 0 | 0% |
| `commit_and_push` | 114 | 10 | 0 | 8.8% |
| `load_skill` | 103 | 0 | 0 | 0% |
| `get_branch` | 96 | 0 | 0 | 0% |
| `create_pr` | 85 | 17 | 0 | 20% |
| `get_pr_diff` | 85 | 0 | 0 | 0% |
| `get_pr_reviews` | 72 | 0 | 0 | 0% |
| `glob` | 61 | 0 | 0 | 0% |
| `merge_pr` | 49 | 2 | 0 | 4.1% |
| `list_pr_review_comments` | 46 | 1 | 0 | 2.2% |
| `request_close_issue` | 46 | 0 | 0 | 0% |
| `update_pr` | 46 | 1 | 0 | 2.2% |
| `create_sub_issue` | 42 | 1 | 0 | 2.4% |
| `launch_sub_agent` | 29 | 0 | 0 | 0% |
| `search_issues` | 23 | 0 | 0 | 0% |
| `list_prs` | 22 | 0 | 0 | 0% |
| `publish_draft` | 12 | 0 | 0 | 0% |
| `merge_base_into_branch` | 11 | 0 | 0 | 0% |
| `delegate` | 10 | 0 | 0 | 0% |
| `sync_branch` | 10 | 3 | 0 | 30% |
| `attach_file` | 9 | 9 | 0 | 100% |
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
| `other` | 2,070 | 67.6% |
| `edit` | 424 | 13.8% |
| `search` | 306 | 10% |
| `open` | 149 | 4.9% |
| `verify` | 113 | 3.7% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 84 | 81.6% |
| `environment` | 6 | 5.8% |
| `pipeline-setup` | 3 | 2.9% |
| `vector-design` | 3 | 2.9% |
| `visual-design` | 3 | 2.9% |
| `web-search` | 3 | 2.9% |
| `invariant-shape` | 1 | 1% |

## Last year

142 sessions.

**Ran to an end without a report:** 44 of 139 sessions whose last run the core recorded as `completed` — 31.7%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**301,022,378 tokens** over 158 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**92.8% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,093,746 | 3,589,276 | 14,247,195 | 39,466,498 | 301,022,378 |
| messages per session | 107 | 241 | 321 | 630 | 17,735 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 48 | 33.8% |
| `reviewer` | 48 | 33.8% |
| `atomaton` | 41 | 28.9% |
| `architect` | 3 | 2.1% |
| `designer` | 2 | 1.4% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 3,062 | 115 | 76 | 3.8% |
| `read` | 2,194 | 23 | 0 | 1% |
| `edit` | 876 | 14 | 0 | 1.6% |
| `grep` | 534 | 6 | 0 | 1.1% |
| `fetch` | 277 | 31 | 0 | 11.2% |
| `write` | 260 | 2 | 0 | 0.8% |
| `get_issue` | 165 | 2 | 0 | 1.2% |
| `list` | 162 | 2 | 0 | 1.2% |
| `get_check_runs` | 156 | 6 | 0 | 3.8% |
| `get_issue_comments` | 147 | 2 | 0 | 1.4% |
| `get_pr` | 146 | 1 | 0 | 0.7% |
| `check_merge_readiness` | 125 | 0 | 0 | 0% |
| `commit_and_push` | 114 | 10 | 0 | 8.8% |
| `load_skill` | 103 | 0 | 0 | 0% |
| `get_branch` | 96 | 0 | 0 | 0% |
| `create_pr` | 85 | 17 | 0 | 20% |
| `get_pr_diff` | 85 | 0 | 0 | 0% |
| `get_pr_reviews` | 72 | 0 | 0 | 0% |
| `glob` | 61 | 0 | 0 | 0% |
| `merge_pr` | 49 | 2 | 0 | 4.1% |
| `list_pr_review_comments` | 46 | 1 | 0 | 2.2% |
| `request_close_issue` | 46 | 0 | 0 | 0% |
| `update_pr` | 46 | 1 | 0 | 2.2% |
| `create_sub_issue` | 42 | 1 | 0 | 2.4% |
| `launch_sub_agent` | 29 | 0 | 0 | 0% |
| `search_issues` | 23 | 0 | 0 | 0% |
| `list_prs` | 22 | 0 | 0 | 0% |
| `publish_draft` | 12 | 0 | 0 | 0% |
| `merge_base_into_branch` | 11 | 0 | 0 | 0% |
| `delegate` | 10 | 0 | 0 | 0% |
| `sync_branch` | 10 | 3 | 0 | 30% |
| `attach_file` | 9 | 9 | 0 | 100% |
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
| `other` | 2,070 | 67.6% |
| `edit` | 424 | 13.8% |
| `search` | 306 | 10% |
| `open` | 149 | 4.9% |
| `verify` | 113 | 3.7% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 84 | 81.6% |
| `environment` | 6 | 5.8% |
| `pipeline-setup` | 3 | 2.9% |
| `vector-design` | 3 | 2.9% |
| `visual-design` | 3 | 2.9% |
| `web-search` | 3 | 2.9% |
| `invariant-shape` | 1 | 1% |

## All time

145 sessions.

**Ran to an end without a report:** 44 of 139 sessions whose last run the core recorded as `completed` — 31.7%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 3 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**301,022,378 tokens** over 158 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**92.8% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,093,746 | 3,589,276 | 14,247,195 | 39,466,498 | 301,022,378 |
| messages per session | 106 | 241 | 321 | 630 | 17,744 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 51 | 35.2% |
| `reviewer` | 48 | 33.1% |
| `atomaton` | 41 | 28.3% |
| `architect` | 3 | 2.1% |
| `designer` | 2 | 1.4% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 3,062 | 115 | 76 | 3.8% |
| `read` | 2,194 | 23 | 0 | 1% |
| `edit` | 876 | 14 | 0 | 1.6% |
| `grep` | 534 | 6 | 0 | 1.1% |
| `fetch` | 277 | 31 | 0 | 11.2% |
| `write` | 260 | 2 | 0 | 0.8% |
| `get_issue` | 165 | 2 | 0 | 1.2% |
| `list` | 162 | 2 | 0 | 1.2% |
| `get_check_runs` | 156 | 6 | 0 | 3.8% |
| `get_issue_comments` | 147 | 2 | 0 | 1.4% |
| `get_pr` | 146 | 1 | 0 | 0.7% |
| `check_merge_readiness` | 125 | 0 | 0 | 0% |
| `commit_and_push` | 114 | 10 | 0 | 8.8% |
| `load_skill` | 103 | 0 | 0 | 0% |
| `get_branch` | 96 | 0 | 0 | 0% |
| `create_pr` | 85 | 17 | 0 | 20% |
| `get_pr_diff` | 85 | 0 | 0 | 0% |
| `get_pr_reviews` | 72 | 0 | 0 | 0% |
| `glob` | 61 | 0 | 0 | 0% |
| `merge_pr` | 49 | 2 | 0 | 4.1% |
| `list_pr_review_comments` | 46 | 1 | 0 | 2.2% |
| `request_close_issue` | 46 | 0 | 0 | 0% |
| `update_pr` | 46 | 1 | 0 | 2.2% |
| `create_sub_issue` | 42 | 1 | 0 | 2.4% |
| `launch_sub_agent` | 29 | 0 | 0 | 0% |
| `search_issues` | 23 | 0 | 0 | 0% |
| `list_prs` | 22 | 0 | 0 | 0% |
| `publish_draft` | 12 | 0 | 0 | 0% |
| `merge_base_into_branch` | 11 | 0 | 0 | 0% |
| `delegate` | 10 | 0 | 0 | 0% |
| `sync_branch` | 10 | 3 | 0 | 30% |
| `attach_file` | 9 | 9 | 0 | 100% |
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
| `other` | 2,070 | 67.6% |
| `edit` | 424 | 13.8% |
| `search` | 306 | 10% |
| `open` | 149 | 4.9% |
| `verify` | 113 | 3.7% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 84 | 81.6% |
| `environment` | 6 | 5.8% |
| `pipeline-setup` | 3 | 2.9% |
| `vector-design` | 3 | 2.9% |
| `visual-design` | 3 | 2.9% |
| `web-search` | 3 | 2.9% |
| `invariant-shape` | 1 | 1% |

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
