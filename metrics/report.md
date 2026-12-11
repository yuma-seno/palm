# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-11.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 358 | 1.4% | 115 | 1,752 | 8 | 10.5 |
| Last 30 days | 358 | 1.4% | 115 | 1,752 | 8 | 10.5 |
| Last year | 358 | 1.4% | 115 | 1,752 | 8 | 10.5 |
| All time | 358 | 1.4% | 115 | 1,752 | 8 | 10.5 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 353 |
| `stopped` | 3 |
| `failed` | 2 |

## Last 7 days

126 sessions.

**Ran to an end without a report:** 37 of 123 sessions whose last run the core recorded as `completed` — 30.1%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**256,300,881 tokens** over 140 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.1% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,005,227 | 3,261,835 | 14,247,195 | 39,466,498 | 256,300,881 |
| messages per session | 102 | 237 | 321 | 630 | 15,329 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 42 | 33.3% |
| `reviewer` | 42 | 33.3% |
| `atomaton` | 38 | 30.2% |
| `architect` | 3 | 2.4% |
| `designer` | 1 | 0.8% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 2,614 | 101 | 72 | 3.9% |
| `read` | 1,858 | 22 | 0 | 1.2% |
| `edit` | 734 | 13 | 0 | 1.8% |
| `grep` | 454 | 6 | 0 | 1.3% |
| `fetch` | 262 | 31 | 0 | 11.8% |
| `write` | 257 | 2 | 0 | 0.8% |
| `get_issue` | 149 | 2 | 0 | 1.3% |
| `list` | 149 | 2 | 0 | 1.3% |
| `get_check_runs` | 135 | 6 | 0 | 4.4% |
| `get_issue_comments` | 131 | 2 | 0 | 1.5% |
| `get_pr` | 124 | 1 | 0 | 0.8% |
| `check_merge_readiness` | 104 | 0 | 0 | 0% |
| `commit_and_push` | 96 | 7 | 0 | 7.3% |
| `load_skill` | 91 | 0 | 0 | 0% |
| `get_branch` | 89 | 0 | 0 | 0% |
| `create_pr` | 75 | 17 | 0 | 22.7% |
| `get_pr_diff` | 70 | 0 | 0 | 0% |
| `get_pr_reviews` | 60 | 0 | 0 | 0% |
| `glob` | 54 | 0 | 0 | 0% |
| `merge_pr` | 44 | 2 | 0 | 4.5% |
| `request_close_issue` | 39 | 0 | 0 | 0% |
| `list_pr_review_comments` | 38 | 1 | 0 | 2.6% |
| `update_pr` | 37 | 1 | 0 | 2.7% |
| `create_sub_issue` | 35 | 1 | 0 | 2.9% |
| `launch_sub_agent` | 21 | 0 | 0 | 0% |
| `list_prs` | 21 | 0 | 0 | 0% |
| `search_issues` | 19 | 0 | 0 | 0% |
| `delegate` | 10 | 0 | 0 | 0% |
| `publish_draft` | 10 | 0 | 0 | 0% |
| `sync_branch` | 10 | 3 | 0 | 30% |
| `merge_base_into_branch` | 9 | 0 | 0 | 0% |
| `attach_file` | 8 | 8 | 0 | 100% |
| `search_code` | 8 | 0 | 0 | 0% |
| `create_root_issue` | 7 | 0 | 0 | 0% |
| `delegate_readonly` | 3 | 0 | 0 | 0% |
| `list_issues` | 3 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 1,720 | 65.8% |
| `edit` | 368 | 14.1% |
| `search` | 286 | 10.9% |
| `open` | 138 | 5.3% |
| `verify` | 102 | 3.9% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 74 | 81.3% |
| `environment` | 6 | 6.6% |
| `pipeline-setup` | 3 | 3.3% |
| `visual-design` | 3 | 3.3% |
| `vector-design` | 2 | 2.2% |
| `web-search` | 2 | 2.2% |
| `invariant-shape` | 1 | 1.1% |

## Last 30 days

126 sessions.

**Ran to an end without a report:** 37 of 123 sessions whose last run the core recorded as `completed` — 30.1%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**256,300,881 tokens** over 140 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.1% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,005,227 | 3,261,835 | 14,247,195 | 39,466,498 | 256,300,881 |
| messages per session | 102 | 237 | 321 | 630 | 15,329 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 42 | 33.3% |
| `reviewer` | 42 | 33.3% |
| `atomaton` | 38 | 30.2% |
| `architect` | 3 | 2.4% |
| `designer` | 1 | 0.8% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 2,614 | 101 | 72 | 3.9% |
| `read` | 1,858 | 22 | 0 | 1.2% |
| `edit` | 734 | 13 | 0 | 1.8% |
| `grep` | 454 | 6 | 0 | 1.3% |
| `fetch` | 262 | 31 | 0 | 11.8% |
| `write` | 257 | 2 | 0 | 0.8% |
| `get_issue` | 149 | 2 | 0 | 1.3% |
| `list` | 149 | 2 | 0 | 1.3% |
| `get_check_runs` | 135 | 6 | 0 | 4.4% |
| `get_issue_comments` | 131 | 2 | 0 | 1.5% |
| `get_pr` | 124 | 1 | 0 | 0.8% |
| `check_merge_readiness` | 104 | 0 | 0 | 0% |
| `commit_and_push` | 96 | 7 | 0 | 7.3% |
| `load_skill` | 91 | 0 | 0 | 0% |
| `get_branch` | 89 | 0 | 0 | 0% |
| `create_pr` | 75 | 17 | 0 | 22.7% |
| `get_pr_diff` | 70 | 0 | 0 | 0% |
| `get_pr_reviews` | 60 | 0 | 0 | 0% |
| `glob` | 54 | 0 | 0 | 0% |
| `merge_pr` | 44 | 2 | 0 | 4.5% |
| `request_close_issue` | 39 | 0 | 0 | 0% |
| `list_pr_review_comments` | 38 | 1 | 0 | 2.6% |
| `update_pr` | 37 | 1 | 0 | 2.7% |
| `create_sub_issue` | 35 | 1 | 0 | 2.9% |
| `launch_sub_agent` | 21 | 0 | 0 | 0% |
| `list_prs` | 21 | 0 | 0 | 0% |
| `search_issues` | 19 | 0 | 0 | 0% |
| `delegate` | 10 | 0 | 0 | 0% |
| `publish_draft` | 10 | 0 | 0 | 0% |
| `sync_branch` | 10 | 3 | 0 | 30% |
| `merge_base_into_branch` | 9 | 0 | 0 | 0% |
| `attach_file` | 8 | 8 | 0 | 100% |
| `search_code` | 8 | 0 | 0 | 0% |
| `create_root_issue` | 7 | 0 | 0 | 0% |
| `delegate_readonly` | 3 | 0 | 0 | 0% |
| `list_issues` | 3 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 1,720 | 65.8% |
| `edit` | 368 | 14.1% |
| `search` | 286 | 10.9% |
| `open` | 138 | 5.3% |
| `verify` | 102 | 3.9% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 74 | 81.3% |
| `environment` | 6 | 6.6% |
| `pipeline-setup` | 3 | 3.3% |
| `visual-design` | 3 | 3.3% |
| `vector-design` | 2 | 2.2% |
| `web-search` | 2 | 2.2% |
| `invariant-shape` | 1 | 1.1% |

## Last year

126 sessions.

**Ran to an end without a report:** 37 of 123 sessions whose last run the core recorded as `completed` — 30.1%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**256,300,881 tokens** over 140 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.1% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,005,227 | 3,261,835 | 14,247,195 | 39,466,498 | 256,300,881 |
| messages per session | 102 | 237 | 321 | 630 | 15,329 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 42 | 33.3% |
| `reviewer` | 42 | 33.3% |
| `atomaton` | 38 | 30.2% |
| `architect` | 3 | 2.4% |
| `designer` | 1 | 0.8% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 2,614 | 101 | 72 | 3.9% |
| `read` | 1,858 | 22 | 0 | 1.2% |
| `edit` | 734 | 13 | 0 | 1.8% |
| `grep` | 454 | 6 | 0 | 1.3% |
| `fetch` | 262 | 31 | 0 | 11.8% |
| `write` | 257 | 2 | 0 | 0.8% |
| `get_issue` | 149 | 2 | 0 | 1.3% |
| `list` | 149 | 2 | 0 | 1.3% |
| `get_check_runs` | 135 | 6 | 0 | 4.4% |
| `get_issue_comments` | 131 | 2 | 0 | 1.5% |
| `get_pr` | 124 | 1 | 0 | 0.8% |
| `check_merge_readiness` | 104 | 0 | 0 | 0% |
| `commit_and_push` | 96 | 7 | 0 | 7.3% |
| `load_skill` | 91 | 0 | 0 | 0% |
| `get_branch` | 89 | 0 | 0 | 0% |
| `create_pr` | 75 | 17 | 0 | 22.7% |
| `get_pr_diff` | 70 | 0 | 0 | 0% |
| `get_pr_reviews` | 60 | 0 | 0 | 0% |
| `glob` | 54 | 0 | 0 | 0% |
| `merge_pr` | 44 | 2 | 0 | 4.5% |
| `request_close_issue` | 39 | 0 | 0 | 0% |
| `list_pr_review_comments` | 38 | 1 | 0 | 2.6% |
| `update_pr` | 37 | 1 | 0 | 2.7% |
| `create_sub_issue` | 35 | 1 | 0 | 2.9% |
| `launch_sub_agent` | 21 | 0 | 0 | 0% |
| `list_prs` | 21 | 0 | 0 | 0% |
| `search_issues` | 19 | 0 | 0 | 0% |
| `delegate` | 10 | 0 | 0 | 0% |
| `publish_draft` | 10 | 0 | 0 | 0% |
| `sync_branch` | 10 | 3 | 0 | 30% |
| `merge_base_into_branch` | 9 | 0 | 0 | 0% |
| `attach_file` | 8 | 8 | 0 | 100% |
| `search_code` | 8 | 0 | 0 | 0% |
| `create_root_issue` | 7 | 0 | 0 | 0% |
| `delegate_readonly` | 3 | 0 | 0 | 0% |
| `list_issues` | 3 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 1,720 | 65.8% |
| `edit` | 368 | 14.1% |
| `search` | 286 | 10.9% |
| `open` | 138 | 5.3% |
| `verify` | 102 | 3.9% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 74 | 81.3% |
| `environment` | 6 | 6.6% |
| `pipeline-setup` | 3 | 3.3% |
| `visual-design` | 3 | 3.3% |
| `vector-design` | 2 | 2.2% |
| `web-search` | 2 | 2.2% |
| `invariant-shape` | 1 | 1.1% |

## All time

129 sessions.

**Ran to an end without a report:** 37 of 123 sessions whose last run the core recorded as `completed` — 30.1%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 3 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**256,300,881 tokens** over 140 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.1% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,005,227 | 3,261,835 | 14,247,195 | 39,466,498 | 256,300,881 |
| messages per session | 101 | 237 | 321 | 630 | 15,338 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 45 | 34.9% |
| `reviewer` | 42 | 32.6% |
| `atomaton` | 38 | 29.5% |
| `architect` | 3 | 2.3% |
| `designer` | 1 | 0.8% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 2,614 | 101 | 72 | 3.9% |
| `read` | 1,858 | 22 | 0 | 1.2% |
| `edit` | 734 | 13 | 0 | 1.8% |
| `grep` | 454 | 6 | 0 | 1.3% |
| `fetch` | 262 | 31 | 0 | 11.8% |
| `write` | 257 | 2 | 0 | 0.8% |
| `get_issue` | 149 | 2 | 0 | 1.3% |
| `list` | 149 | 2 | 0 | 1.3% |
| `get_check_runs` | 135 | 6 | 0 | 4.4% |
| `get_issue_comments` | 131 | 2 | 0 | 1.5% |
| `get_pr` | 124 | 1 | 0 | 0.8% |
| `check_merge_readiness` | 104 | 0 | 0 | 0% |
| `commit_and_push` | 96 | 7 | 0 | 7.3% |
| `load_skill` | 91 | 0 | 0 | 0% |
| `get_branch` | 89 | 0 | 0 | 0% |
| `create_pr` | 75 | 17 | 0 | 22.7% |
| `get_pr_diff` | 70 | 0 | 0 | 0% |
| `get_pr_reviews` | 60 | 0 | 0 | 0% |
| `glob` | 54 | 0 | 0 | 0% |
| `merge_pr` | 44 | 2 | 0 | 4.5% |
| `request_close_issue` | 39 | 0 | 0 | 0% |
| `list_pr_review_comments` | 38 | 1 | 0 | 2.6% |
| `update_pr` | 37 | 1 | 0 | 2.7% |
| `create_sub_issue` | 35 | 1 | 0 | 2.9% |
| `launch_sub_agent` | 21 | 0 | 0 | 0% |
| `list_prs` | 21 | 0 | 0 | 0% |
| `search_issues` | 19 | 0 | 0 | 0% |
| `delegate` | 10 | 0 | 0 | 0% |
| `publish_draft` | 10 | 0 | 0 | 0% |
| `sync_branch` | 10 | 3 | 0 | 30% |
| `merge_base_into_branch` | 9 | 0 | 0 | 0% |
| `attach_file` | 8 | 8 | 0 | 100% |
| `search_code` | 8 | 0 | 0 | 0% |
| `create_root_issue` | 7 | 0 | 0 | 0% |
| `delegate_readonly` | 3 | 0 | 0 | 0% |
| `list_issues` | 3 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 1,720 | 65.8% |
| `edit` | 368 | 14.1% |
| `search` | 286 | 10.9% |
| `open` | 138 | 5.3% |
| `verify` | 102 | 3.9% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 74 | 81.3% |
| `environment` | 6 | 6.6% |
| `pipeline-setup` | 3 | 3.3% |
| `visual-design` | 3 | 3.3% |
| `vector-design` | 2 | 2.2% |
| `web-search` | 2 | 2.2% |
| `invariant-shape` | 1 | 1.1% |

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
