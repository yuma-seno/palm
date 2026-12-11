# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-11.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 392 | 1.3% | 117 | 1,752 | 9 | 10.3 |
| Last 30 days | 392 | 1.3% | 117 | 1,752 | 9 | 10.3 |
| Last year | 392 | 1.3% | 117 | 1,752 | 9 | 10.3 |
| All time | 392 | 1.3% | 117 | 1,752 | 9 | 10.3 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 387 |
| `stopped` | 3 |
| `failed` | 2 |

## Last 7 days

136 sessions.

**Ran to an end without a report:** 42 of 133 sessions whose last run the core recorded as `completed` — 31.6%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**291,295,602 tokens** over 155 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**92.7% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,093,718 | 3,273,363 | 14,247,195 | 39,466,498 | 291,295,602 |
| messages per session | 110 | 241 | 321 | 630 | 17,205 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 48 | 35.3% |
| `reviewer` | 46 | 33.8% |
| `atomaton` | 38 | 27.9% |
| `architect` | 3 | 2.2% |
| `designer` | 1 | 0.7% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 3,005 | 113 | 76 | 3.8% |
| `read` | 2,084 | 22 | 0 | 1.1% |
| `edit` | 876 | 14 | 0 | 1.6% |
| `grep` | 513 | 6 | 0 | 1.2% |
| `fetch` | 267 | 31 | 0 | 11.6% |
| `write` | 258 | 2 | 0 | 0.8% |
| `get_issue` | 154 | 2 | 0 | 1.3% |
| `get_check_runs` | 152 | 6 | 0 | 3.9% |
| `list` | 152 | 2 | 0 | 1.3% |
| `get_issue_comments` | 143 | 2 | 0 | 1.4% |
| `get_pr` | 142 | 1 | 0 | 0.7% |
| `check_merge_readiness` | 123 | 0 | 0 | 0% |
| `commit_and_push` | 114 | 10 | 0 | 8.8% |
| `load_skill` | 96 | 0 | 0 | 0% |
| `get_branch` | 95 | 0 | 0 | 0% |
| `get_pr_diff` | 83 | 0 | 0 | 0% |
| `create_pr` | 82 | 17 | 0 | 20.7% |
| `get_pr_reviews` | 70 | 0 | 0 | 0% |
| `glob` | 61 | 0 | 0 | 0% |
| `merge_pr` | 48 | 2 | 0 | 4.2% |
| `update_pr` | 46 | 1 | 0 | 2.2% |
| `list_pr_review_comments` | 44 | 1 | 0 | 2.3% |
| `request_close_issue` | 44 | 0 | 0 | 0% |
| `create_sub_issue` | 36 | 1 | 0 | 2.8% |
| `launch_sub_agent` | 23 | 0 | 0 | 0% |
| `list_prs` | 22 | 0 | 0 | 0% |
| `search_issues` | 19 | 0 | 0 | 0% |
| `merge_base_into_branch` | 11 | 0 | 0 | 0% |
| `delegate` | 10 | 0 | 0 | 0% |
| `publish_draft` | 10 | 0 | 0 | 0% |
| `sync_branch` | 10 | 3 | 0 | 30% |
| `attach_file` | 8 | 8 | 0 | 100% |
| `search_code` | 8 | 0 | 0 | 0% |
| `create_root_issue` | 7 | 0 | 0 | 0% |
| `delegate_readonly` | 3 | 0 | 0 | 0% |
| `list_issues` | 3 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |
| `search_remote_code` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 2,032 | 67.6% |
| `edit` | 417 | 13.9% |
| `search` | 302 | 10% |
| `open` | 141 | 4.7% |
| `verify` | 113 | 3.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 79 | 82.3% |
| `environment` | 6 | 6.3% |
| `pipeline-setup` | 3 | 3.1% |
| `visual-design` | 3 | 3.1% |
| `vector-design` | 2 | 2.1% |
| `web-search` | 2 | 2.1% |
| `invariant-shape` | 1 | 1% |

## Last 30 days

136 sessions.

**Ran to an end without a report:** 42 of 133 sessions whose last run the core recorded as `completed` — 31.6%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**291,295,602 tokens** over 155 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**92.7% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,093,718 | 3,273,363 | 14,247,195 | 39,466,498 | 291,295,602 |
| messages per session | 110 | 241 | 321 | 630 | 17,205 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 48 | 35.3% |
| `reviewer` | 46 | 33.8% |
| `atomaton` | 38 | 27.9% |
| `architect` | 3 | 2.2% |
| `designer` | 1 | 0.7% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 3,005 | 113 | 76 | 3.8% |
| `read` | 2,084 | 22 | 0 | 1.1% |
| `edit` | 876 | 14 | 0 | 1.6% |
| `grep` | 513 | 6 | 0 | 1.2% |
| `fetch` | 267 | 31 | 0 | 11.6% |
| `write` | 258 | 2 | 0 | 0.8% |
| `get_issue` | 154 | 2 | 0 | 1.3% |
| `get_check_runs` | 152 | 6 | 0 | 3.9% |
| `list` | 152 | 2 | 0 | 1.3% |
| `get_issue_comments` | 143 | 2 | 0 | 1.4% |
| `get_pr` | 142 | 1 | 0 | 0.7% |
| `check_merge_readiness` | 123 | 0 | 0 | 0% |
| `commit_and_push` | 114 | 10 | 0 | 8.8% |
| `load_skill` | 96 | 0 | 0 | 0% |
| `get_branch` | 95 | 0 | 0 | 0% |
| `get_pr_diff` | 83 | 0 | 0 | 0% |
| `create_pr` | 82 | 17 | 0 | 20.7% |
| `get_pr_reviews` | 70 | 0 | 0 | 0% |
| `glob` | 61 | 0 | 0 | 0% |
| `merge_pr` | 48 | 2 | 0 | 4.2% |
| `update_pr` | 46 | 1 | 0 | 2.2% |
| `list_pr_review_comments` | 44 | 1 | 0 | 2.3% |
| `request_close_issue` | 44 | 0 | 0 | 0% |
| `create_sub_issue` | 36 | 1 | 0 | 2.8% |
| `launch_sub_agent` | 23 | 0 | 0 | 0% |
| `list_prs` | 22 | 0 | 0 | 0% |
| `search_issues` | 19 | 0 | 0 | 0% |
| `merge_base_into_branch` | 11 | 0 | 0 | 0% |
| `delegate` | 10 | 0 | 0 | 0% |
| `publish_draft` | 10 | 0 | 0 | 0% |
| `sync_branch` | 10 | 3 | 0 | 30% |
| `attach_file` | 8 | 8 | 0 | 100% |
| `search_code` | 8 | 0 | 0 | 0% |
| `create_root_issue` | 7 | 0 | 0 | 0% |
| `delegate_readonly` | 3 | 0 | 0 | 0% |
| `list_issues` | 3 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |
| `search_remote_code` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 2,032 | 67.6% |
| `edit` | 417 | 13.9% |
| `search` | 302 | 10% |
| `open` | 141 | 4.7% |
| `verify` | 113 | 3.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 79 | 82.3% |
| `environment` | 6 | 6.3% |
| `pipeline-setup` | 3 | 3.1% |
| `visual-design` | 3 | 3.1% |
| `vector-design` | 2 | 2.1% |
| `web-search` | 2 | 2.1% |
| `invariant-shape` | 1 | 1% |

## Last year

136 sessions.

**Ran to an end without a report:** 42 of 133 sessions whose last run the core recorded as `completed` — 31.6%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**291,295,602 tokens** over 155 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**92.7% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,093,718 | 3,273,363 | 14,247,195 | 39,466,498 | 291,295,602 |
| messages per session | 110 | 241 | 321 | 630 | 17,205 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 48 | 35.3% |
| `reviewer` | 46 | 33.8% |
| `atomaton` | 38 | 27.9% |
| `architect` | 3 | 2.2% |
| `designer` | 1 | 0.7% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 3,005 | 113 | 76 | 3.8% |
| `read` | 2,084 | 22 | 0 | 1.1% |
| `edit` | 876 | 14 | 0 | 1.6% |
| `grep` | 513 | 6 | 0 | 1.2% |
| `fetch` | 267 | 31 | 0 | 11.6% |
| `write` | 258 | 2 | 0 | 0.8% |
| `get_issue` | 154 | 2 | 0 | 1.3% |
| `get_check_runs` | 152 | 6 | 0 | 3.9% |
| `list` | 152 | 2 | 0 | 1.3% |
| `get_issue_comments` | 143 | 2 | 0 | 1.4% |
| `get_pr` | 142 | 1 | 0 | 0.7% |
| `check_merge_readiness` | 123 | 0 | 0 | 0% |
| `commit_and_push` | 114 | 10 | 0 | 8.8% |
| `load_skill` | 96 | 0 | 0 | 0% |
| `get_branch` | 95 | 0 | 0 | 0% |
| `get_pr_diff` | 83 | 0 | 0 | 0% |
| `create_pr` | 82 | 17 | 0 | 20.7% |
| `get_pr_reviews` | 70 | 0 | 0 | 0% |
| `glob` | 61 | 0 | 0 | 0% |
| `merge_pr` | 48 | 2 | 0 | 4.2% |
| `update_pr` | 46 | 1 | 0 | 2.2% |
| `list_pr_review_comments` | 44 | 1 | 0 | 2.3% |
| `request_close_issue` | 44 | 0 | 0 | 0% |
| `create_sub_issue` | 36 | 1 | 0 | 2.8% |
| `launch_sub_agent` | 23 | 0 | 0 | 0% |
| `list_prs` | 22 | 0 | 0 | 0% |
| `search_issues` | 19 | 0 | 0 | 0% |
| `merge_base_into_branch` | 11 | 0 | 0 | 0% |
| `delegate` | 10 | 0 | 0 | 0% |
| `publish_draft` | 10 | 0 | 0 | 0% |
| `sync_branch` | 10 | 3 | 0 | 30% |
| `attach_file` | 8 | 8 | 0 | 100% |
| `search_code` | 8 | 0 | 0 | 0% |
| `create_root_issue` | 7 | 0 | 0 | 0% |
| `delegate_readonly` | 3 | 0 | 0 | 0% |
| `list_issues` | 3 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |
| `search_remote_code` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 2,032 | 67.6% |
| `edit` | 417 | 13.9% |
| `search` | 302 | 10% |
| `open` | 141 | 4.7% |
| `verify` | 113 | 3.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 79 | 82.3% |
| `environment` | 6 | 6.3% |
| `pipeline-setup` | 3 | 3.1% |
| `visual-design` | 3 | 3.1% |
| `vector-design` | 2 | 2.1% |
| `web-search` | 2 | 2.1% |
| `invariant-shape` | 1 | 1% |

## All time

139 sessions.

**Ran to an end without a report:** 42 of 133 sessions whose last run the core recorded as `completed` — 31.6%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 3 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**291,295,602 tokens** over 155 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**92.7% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,093,718 | 3,273,363 | 14,247,195 | 39,466,498 | 291,295,602 |
| messages per session | 107 | 241 | 321 | 630 | 17,214 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 51 | 36.7% |
| `reviewer` | 46 | 33.1% |
| `atomaton` | 38 | 27.3% |
| `architect` | 3 | 2.2% |
| `designer` | 1 | 0.7% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 3,005 | 113 | 76 | 3.8% |
| `read` | 2,084 | 22 | 0 | 1.1% |
| `edit` | 876 | 14 | 0 | 1.6% |
| `grep` | 513 | 6 | 0 | 1.2% |
| `fetch` | 267 | 31 | 0 | 11.6% |
| `write` | 258 | 2 | 0 | 0.8% |
| `get_issue` | 154 | 2 | 0 | 1.3% |
| `get_check_runs` | 152 | 6 | 0 | 3.9% |
| `list` | 152 | 2 | 0 | 1.3% |
| `get_issue_comments` | 143 | 2 | 0 | 1.4% |
| `get_pr` | 142 | 1 | 0 | 0.7% |
| `check_merge_readiness` | 123 | 0 | 0 | 0% |
| `commit_and_push` | 114 | 10 | 0 | 8.8% |
| `load_skill` | 96 | 0 | 0 | 0% |
| `get_branch` | 95 | 0 | 0 | 0% |
| `get_pr_diff` | 83 | 0 | 0 | 0% |
| `create_pr` | 82 | 17 | 0 | 20.7% |
| `get_pr_reviews` | 70 | 0 | 0 | 0% |
| `glob` | 61 | 0 | 0 | 0% |
| `merge_pr` | 48 | 2 | 0 | 4.2% |
| `update_pr` | 46 | 1 | 0 | 2.2% |
| `list_pr_review_comments` | 44 | 1 | 0 | 2.3% |
| `request_close_issue` | 44 | 0 | 0 | 0% |
| `create_sub_issue` | 36 | 1 | 0 | 2.8% |
| `launch_sub_agent` | 23 | 0 | 0 | 0% |
| `list_prs` | 22 | 0 | 0 | 0% |
| `search_issues` | 19 | 0 | 0 | 0% |
| `merge_base_into_branch` | 11 | 0 | 0 | 0% |
| `delegate` | 10 | 0 | 0 | 0% |
| `publish_draft` | 10 | 0 | 0 | 0% |
| `sync_branch` | 10 | 3 | 0 | 30% |
| `attach_file` | 8 | 8 | 0 | 100% |
| `search_code` | 8 | 0 | 0 | 0% |
| `create_root_issue` | 7 | 0 | 0 | 0% |
| `delegate_readonly` | 3 | 0 | 0 | 0% |
| `list_issues` | 3 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |
| `search_remote_code` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 2,032 | 67.6% |
| `edit` | 417 | 13.9% |
| `search` | 302 | 10% |
| `open` | 141 | 4.7% |
| `verify` | 113 | 3.8% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 79 | 82.3% |
| `environment` | 6 | 6.3% |
| `pipeline-setup` | 3 | 3.1% |
| `visual-design` | 3 | 3.1% |
| `vector-design` | 2 | 2.1% |
| `web-search` | 2 | 2.1% |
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
