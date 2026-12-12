# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-12.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 514 | 1.2% | 134 | 5,040 | 12 | 10.0 |
| Last 30 days | 514 | 1.2% | 134 | 5,040 | 12 | 10.0 |
| Last year | 514 | 1.2% | 134 | 5,040 | 12 | 10.0 |
| All time | 514 | 1.2% | 134 | 5,040 | 12 | 10.0 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 508 |
| `stopped` | 4 |
| `failed` | 2 |

## Last 7 days

171 sessions.

**Ran to an end without a report:** 54 of 168 sessions whose last run the core recorded as `completed` — 32.1%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**492,300,647 tokens** over 202 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.1% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,233,604 | 4,434,473 | 14,247,195 | 68,943,594 | 492,300,647 |
| messages per session | 111 | 243 | 630 | 715 | 22,589 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 59 | 34.5% |
| `engineer` | 57 | 33.3% |
| `atomaton` | 44 | 25.7% |
| `designer` | 8 | 4.7% |
| `architect` | 3 | 1.8% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 4,115 | 154 | 89 | 3.7% |
| `read` | 2,854 | 24 | 0 | 0.8% |
| `edit` | 960 | 17 | 0 | 1.8% |
| `grep` | 718 | 6 | 0 | 0.8% |
| `fetch` | 340 | 43 | 0 | 12.6% |
| `write` | 297 | 3 | 0 | 1% |
| `get_check_runs` | 189 | 7 | 0 | 3.7% |
| `list` | 178 | 2 | 0 | 1.1% |
| `get_issue` | 175 | 2 | 0 | 1.1% |
| `get_pr` | 169 | 1 | 0 | 0.6% |
| `get_issue_comments` | 163 | 2 | 0 | 1.2% |
| `check_merge_readiness` | 152 | 0 | 0 | 0% |
| `commit_and_push` | 139 | 14 | 0 | 10.1% |
| `load_skill` | 125 | 0 | 0 | 0% |
| `get_branch` | 104 | 0 | 0 | 0% |
| `get_pr_diff` | 102 | 0 | 0 | 0% |
| `create_pr` | 97 | 19 | 0 | 19.6% |
| `get_pr_reviews` | 80 | 0 | 0 | 0% |
| `glob` | 71 | 0 | 0 | 0% |
| `merge_pr` | 58 | 2 | 0 | 3.4% |
| `request_close_issue` | 56 | 0 | 0 | 0% |
| `list_pr_review_comments` | 51 | 1 | 0 | 2% |
| `update_pr` | 51 | 1 | 0 | 2% |
| `create_sub_issue` | 47 | 4 | 0 | 8.5% |
| `publish_draft` | 31 | 0 | 0 | 0% |
| `launch_sub_agent` | 30 | 0 | 0 | 0% |
| `search_issues` | 26 | 0 | 0 | 0% |
| `list_prs` | 24 | 0 | 0 | 0% |
| `delegate` | 12 | 0 | 0 | 0% |
| `merge_base_into_branch` | 12 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `sync_branch` | 11 | 3 | 0 | 27.3% |
| `create_root_issue` | 9 | 0 | 0 | 0% |
| `search_code` | 9 | 0 | 0 | 0% |
| `delegate_readonly` | 5 | 0 | 0 | 0% |
| `list_issues` | 3 | 0 | 0 | 0% |
| `search_remote_code` | 3 | 1 | 0 | 33.3% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 2,664 | 64.7% |
| `edit` | 647 | 15.7% |
| `search` | 432 | 10.5% |
| `open` | 220 | 5.3% |
| `verify` | 152 | 3.7% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 102 | 81.6% |
| `environment` | 6 | 4.8% |
| `web-search` | 6 | 4.8% |
| `vector-design` | 4 | 3.2% |
| `pipeline-setup` | 3 | 2.4% |
| `visual-design` | 3 | 2.4% |
| `invariant-shape` | 1 | 0.8% |

## Last 30 days

171 sessions.

**Ran to an end without a report:** 54 of 168 sessions whose last run the core recorded as `completed` — 32.1%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**492,300,647 tokens** over 202 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.1% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,233,604 | 4,434,473 | 14,247,195 | 68,943,594 | 492,300,647 |
| messages per session | 111 | 243 | 630 | 715 | 22,589 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 59 | 34.5% |
| `engineer` | 57 | 33.3% |
| `atomaton` | 44 | 25.7% |
| `designer` | 8 | 4.7% |
| `architect` | 3 | 1.8% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 4,115 | 154 | 89 | 3.7% |
| `read` | 2,854 | 24 | 0 | 0.8% |
| `edit` | 960 | 17 | 0 | 1.8% |
| `grep` | 718 | 6 | 0 | 0.8% |
| `fetch` | 340 | 43 | 0 | 12.6% |
| `write` | 297 | 3 | 0 | 1% |
| `get_check_runs` | 189 | 7 | 0 | 3.7% |
| `list` | 178 | 2 | 0 | 1.1% |
| `get_issue` | 175 | 2 | 0 | 1.1% |
| `get_pr` | 169 | 1 | 0 | 0.6% |
| `get_issue_comments` | 163 | 2 | 0 | 1.2% |
| `check_merge_readiness` | 152 | 0 | 0 | 0% |
| `commit_and_push` | 139 | 14 | 0 | 10.1% |
| `load_skill` | 125 | 0 | 0 | 0% |
| `get_branch` | 104 | 0 | 0 | 0% |
| `get_pr_diff` | 102 | 0 | 0 | 0% |
| `create_pr` | 97 | 19 | 0 | 19.6% |
| `get_pr_reviews` | 80 | 0 | 0 | 0% |
| `glob` | 71 | 0 | 0 | 0% |
| `merge_pr` | 58 | 2 | 0 | 3.4% |
| `request_close_issue` | 56 | 0 | 0 | 0% |
| `list_pr_review_comments` | 51 | 1 | 0 | 2% |
| `update_pr` | 51 | 1 | 0 | 2% |
| `create_sub_issue` | 47 | 4 | 0 | 8.5% |
| `publish_draft` | 31 | 0 | 0 | 0% |
| `launch_sub_agent` | 30 | 0 | 0 | 0% |
| `search_issues` | 26 | 0 | 0 | 0% |
| `list_prs` | 24 | 0 | 0 | 0% |
| `delegate` | 12 | 0 | 0 | 0% |
| `merge_base_into_branch` | 12 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `sync_branch` | 11 | 3 | 0 | 27.3% |
| `create_root_issue` | 9 | 0 | 0 | 0% |
| `search_code` | 9 | 0 | 0 | 0% |
| `delegate_readonly` | 5 | 0 | 0 | 0% |
| `list_issues` | 3 | 0 | 0 | 0% |
| `search_remote_code` | 3 | 1 | 0 | 33.3% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 2,664 | 64.7% |
| `edit` | 647 | 15.7% |
| `search` | 432 | 10.5% |
| `open` | 220 | 5.3% |
| `verify` | 152 | 3.7% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 102 | 81.6% |
| `environment` | 6 | 4.8% |
| `web-search` | 6 | 4.8% |
| `vector-design` | 4 | 3.2% |
| `pipeline-setup` | 3 | 2.4% |
| `visual-design` | 3 | 2.4% |
| `invariant-shape` | 1 | 0.8% |

## Last year

171 sessions.

**Ran to an end without a report:** 54 of 168 sessions whose last run the core recorded as `completed` — 32.1%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**492,300,647 tokens** over 202 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.1% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,233,604 | 4,434,473 | 14,247,195 | 68,943,594 | 492,300,647 |
| messages per session | 111 | 243 | 630 | 715 | 22,589 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 59 | 34.5% |
| `engineer` | 57 | 33.3% |
| `atomaton` | 44 | 25.7% |
| `designer` | 8 | 4.7% |
| `architect` | 3 | 1.8% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 4,115 | 154 | 89 | 3.7% |
| `read` | 2,854 | 24 | 0 | 0.8% |
| `edit` | 960 | 17 | 0 | 1.8% |
| `grep` | 718 | 6 | 0 | 0.8% |
| `fetch` | 340 | 43 | 0 | 12.6% |
| `write` | 297 | 3 | 0 | 1% |
| `get_check_runs` | 189 | 7 | 0 | 3.7% |
| `list` | 178 | 2 | 0 | 1.1% |
| `get_issue` | 175 | 2 | 0 | 1.1% |
| `get_pr` | 169 | 1 | 0 | 0.6% |
| `get_issue_comments` | 163 | 2 | 0 | 1.2% |
| `check_merge_readiness` | 152 | 0 | 0 | 0% |
| `commit_and_push` | 139 | 14 | 0 | 10.1% |
| `load_skill` | 125 | 0 | 0 | 0% |
| `get_branch` | 104 | 0 | 0 | 0% |
| `get_pr_diff` | 102 | 0 | 0 | 0% |
| `create_pr` | 97 | 19 | 0 | 19.6% |
| `get_pr_reviews` | 80 | 0 | 0 | 0% |
| `glob` | 71 | 0 | 0 | 0% |
| `merge_pr` | 58 | 2 | 0 | 3.4% |
| `request_close_issue` | 56 | 0 | 0 | 0% |
| `list_pr_review_comments` | 51 | 1 | 0 | 2% |
| `update_pr` | 51 | 1 | 0 | 2% |
| `create_sub_issue` | 47 | 4 | 0 | 8.5% |
| `publish_draft` | 31 | 0 | 0 | 0% |
| `launch_sub_agent` | 30 | 0 | 0 | 0% |
| `search_issues` | 26 | 0 | 0 | 0% |
| `list_prs` | 24 | 0 | 0 | 0% |
| `delegate` | 12 | 0 | 0 | 0% |
| `merge_base_into_branch` | 12 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `sync_branch` | 11 | 3 | 0 | 27.3% |
| `create_root_issue` | 9 | 0 | 0 | 0% |
| `search_code` | 9 | 0 | 0 | 0% |
| `delegate_readonly` | 5 | 0 | 0 | 0% |
| `list_issues` | 3 | 0 | 0 | 0% |
| `search_remote_code` | 3 | 1 | 0 | 33.3% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 2,664 | 64.7% |
| `edit` | 647 | 15.7% |
| `search` | 432 | 10.5% |
| `open` | 220 | 5.3% |
| `verify` | 152 | 3.7% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 102 | 81.6% |
| `environment` | 6 | 4.8% |
| `web-search` | 6 | 4.8% |
| `vector-design` | 4 | 3.2% |
| `pipeline-setup` | 3 | 2.4% |
| `visual-design` | 3 | 2.4% |
| `invariant-shape` | 1 | 0.8% |

## All time

177 sessions.

**Ran to an end without a report:** 54 of 168 sessions whose last run the core recorded as `completed` — 32.1%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 6 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**492,300,647 tokens** over 202 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.1% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,233,604 | 4,434,473 | 14,247,195 | 68,943,594 | 492,300,647 |
| messages per session | 107 | 243 | 630 | 715 | 22,648 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 62 | 35% |
| `reviewer` | 60 | 33.9% |
| `atomaton` | 44 | 24.9% |
| `designer` | 8 | 4.5% |
| `architect` | 3 | 1.7% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 4,115 | 154 | 89 | 3.7% |
| `read` | 2,854 | 24 | 0 | 0.8% |
| `edit` | 960 | 17 | 0 | 1.8% |
| `grep` | 718 | 6 | 0 | 0.8% |
| `fetch` | 340 | 43 | 0 | 12.6% |
| `write` | 297 | 3 | 0 | 1% |
| `get_check_runs` | 189 | 7 | 0 | 3.7% |
| `list` | 178 | 2 | 0 | 1.1% |
| `get_issue` | 175 | 2 | 0 | 1.1% |
| `get_pr` | 169 | 1 | 0 | 0.6% |
| `get_issue_comments` | 163 | 2 | 0 | 1.2% |
| `check_merge_readiness` | 152 | 0 | 0 | 0% |
| `commit_and_push` | 139 | 14 | 0 | 10.1% |
| `load_skill` | 125 | 0 | 0 | 0% |
| `get_branch` | 104 | 0 | 0 | 0% |
| `get_pr_diff` | 102 | 0 | 0 | 0% |
| `create_pr` | 97 | 19 | 0 | 19.6% |
| `get_pr_reviews` | 80 | 0 | 0 | 0% |
| `glob` | 71 | 0 | 0 | 0% |
| `merge_pr` | 58 | 2 | 0 | 3.4% |
| `request_close_issue` | 56 | 0 | 0 | 0% |
| `list_pr_review_comments` | 51 | 1 | 0 | 2% |
| `update_pr` | 51 | 1 | 0 | 2% |
| `create_sub_issue` | 47 | 4 | 0 | 8.5% |
| `publish_draft` | 31 | 0 | 0 | 0% |
| `launch_sub_agent` | 30 | 0 | 0 | 0% |
| `search_issues` | 26 | 0 | 0 | 0% |
| `list_prs` | 24 | 0 | 0 | 0% |
| `delegate` | 12 | 0 | 0 | 0% |
| `merge_base_into_branch` | 12 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `sync_branch` | 11 | 3 | 0 | 27.3% |
| `create_root_issue` | 9 | 0 | 0 | 0% |
| `search_code` | 9 | 0 | 0 | 0% |
| `delegate_readonly` | 5 | 0 | 0 | 0% |
| `list_issues` | 3 | 0 | 0 | 0% |
| `search_remote_code` | 3 | 1 | 0 | 33.3% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 2,664 | 64.7% |
| `edit` | 647 | 15.7% |
| `search` | 432 | 10.5% |
| `open` | 220 | 5.3% |
| `verify` | 152 | 3.7% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 102 | 81.6% |
| `environment` | 6 | 4.8% |
| `web-search` | 6 | 4.8% |
| `vector-design` | 4 | 3.2% |
| `pipeline-setup` | 3 | 2.4% |
| `visual-design` | 3 | 2.4% |
| `invariant-shape` | 1 | 0.8% |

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
