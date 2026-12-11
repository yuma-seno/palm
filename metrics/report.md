# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-11.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 425 | 1.4% | 116 | 5,040 | 9 | 10.3 |
| Last 30 days | 425 | 1.4% | 116 | 5,040 | 9 | 10.3 |
| Last year | 425 | 1.4% | 116 | 5,040 | 9 | 10.3 |
| All time | 425 | 1.4% | 116 | 5,040 | 9 | 10.3 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 419 |
| `stopped` | 4 |
| `failed` | 2 |

## Last 7 days

151 sessions.

**Ran to an end without a report:** 45 of 147 sessions whose last run the core recorded as `completed` — 30.6%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**389,585,184 tokens** over 167 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.9% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,093,718 | 3,882,409 | 39,466,498 | 68,943,594 | 389,585,184 |
| messages per session | 106 | 241 | 630 | 646 | 19,026 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 50 | 33.1% |
| `reviewer` | 50 | 33.1% |
| `atomaton` | 44 | 29.1% |
| `designer` | 4 | 2.6% |
| `architect` | 3 | 2% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 3,448 | 121 | 79 | 3.5% |
| `read` | 2,309 | 24 | 0 | 1% |
| `edit` | 908 | 16 | 0 | 1.8% |
| `grep` | 564 | 6 | 0 | 1.1% |
| `fetch` | 307 | 35 | 0 | 11.4% |
| `write` | 263 | 2 | 0 | 0.8% |
| `get_check_runs` | 166 | 6 | 0 | 3.6% |
| `get_issue` | 164 | 2 | 0 | 1.2% |
| `list` | 163 | 2 | 0 | 1.2% |
| `get_issue_comments` | 151 | 2 | 0 | 1.3% |
| `get_pr` | 151 | 1 | 0 | 0.7% |
| `check_merge_readiness` | 132 | 0 | 0 | 0% |
| `commit_and_push` | 119 | 10 | 0 | 8.4% |
| `load_skill` | 113 | 0 | 0 | 0% |
| `get_branch` | 97 | 0 | 0 | 0% |
| `create_pr` | 87 | 17 | 0 | 19.5% |
| `get_pr_diff` | 86 | 0 | 0 | 0% |
| `get_pr_reviews` | 74 | 0 | 0 | 0% |
| `glob` | 61 | 0 | 0 | 0% |
| `merge_pr` | 51 | 2 | 0 | 3.9% |
| `list_pr_review_comments` | 49 | 1 | 0 | 2% |
| `request_close_issue` | 48 | 0 | 0 | 0% |
| `update_pr` | 46 | 1 | 0 | 2.2% |
| `create_sub_issue` | 39 | 1 | 0 | 2.6% |
| `launch_sub_agent` | 26 | 0 | 0 | 0% |
| `search_issues` | 25 | 0 | 0 | 0% |
| `list_prs` | 22 | 0 | 0 | 0% |
| `publish_draft` | 18 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `delegate` | 11 | 0 | 0 | 0% |
| `merge_base_into_branch` | 11 | 0 | 0 | 0% |
| `sync_branch` | 10 | 3 | 0 | 30% |
| `create_root_issue` | 9 | 0 | 0 | 0% |
| `search_code` | 9 | 0 | 0 | 0% |
| `delegate_readonly` | 3 | 0 | 0 | 0% |
| `list_issues` | 3 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |
| `search_remote_code` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 2,153 | 62.4% |
| `edit` | 520 | 15.1% |
| `search` | 413 | 12% |
| `open` | 217 | 6.3% |
| `verify` | 145 | 4.2% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 90 | 79.6% |
| `environment` | 6 | 5.3% |
| `web-search` | 6 | 5.3% |
| `vector-design` | 4 | 3.5% |
| `pipeline-setup` | 3 | 2.7% |
| `visual-design` | 3 | 2.7% |
| `invariant-shape` | 1 | 0.9% |

## Last 30 days

151 sessions.

**Ran to an end without a report:** 45 of 147 sessions whose last run the core recorded as `completed` — 30.6%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**389,585,184 tokens** over 167 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.9% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,093,718 | 3,882,409 | 39,466,498 | 68,943,594 | 389,585,184 |
| messages per session | 106 | 241 | 630 | 646 | 19,026 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 50 | 33.1% |
| `reviewer` | 50 | 33.1% |
| `atomaton` | 44 | 29.1% |
| `designer` | 4 | 2.6% |
| `architect` | 3 | 2% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 3,448 | 121 | 79 | 3.5% |
| `read` | 2,309 | 24 | 0 | 1% |
| `edit` | 908 | 16 | 0 | 1.8% |
| `grep` | 564 | 6 | 0 | 1.1% |
| `fetch` | 307 | 35 | 0 | 11.4% |
| `write` | 263 | 2 | 0 | 0.8% |
| `get_check_runs` | 166 | 6 | 0 | 3.6% |
| `get_issue` | 164 | 2 | 0 | 1.2% |
| `list` | 163 | 2 | 0 | 1.2% |
| `get_issue_comments` | 151 | 2 | 0 | 1.3% |
| `get_pr` | 151 | 1 | 0 | 0.7% |
| `check_merge_readiness` | 132 | 0 | 0 | 0% |
| `commit_and_push` | 119 | 10 | 0 | 8.4% |
| `load_skill` | 113 | 0 | 0 | 0% |
| `get_branch` | 97 | 0 | 0 | 0% |
| `create_pr` | 87 | 17 | 0 | 19.5% |
| `get_pr_diff` | 86 | 0 | 0 | 0% |
| `get_pr_reviews` | 74 | 0 | 0 | 0% |
| `glob` | 61 | 0 | 0 | 0% |
| `merge_pr` | 51 | 2 | 0 | 3.9% |
| `list_pr_review_comments` | 49 | 1 | 0 | 2% |
| `request_close_issue` | 48 | 0 | 0 | 0% |
| `update_pr` | 46 | 1 | 0 | 2.2% |
| `create_sub_issue` | 39 | 1 | 0 | 2.6% |
| `launch_sub_agent` | 26 | 0 | 0 | 0% |
| `search_issues` | 25 | 0 | 0 | 0% |
| `list_prs` | 22 | 0 | 0 | 0% |
| `publish_draft` | 18 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `delegate` | 11 | 0 | 0 | 0% |
| `merge_base_into_branch` | 11 | 0 | 0 | 0% |
| `sync_branch` | 10 | 3 | 0 | 30% |
| `create_root_issue` | 9 | 0 | 0 | 0% |
| `search_code` | 9 | 0 | 0 | 0% |
| `delegate_readonly` | 3 | 0 | 0 | 0% |
| `list_issues` | 3 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |
| `search_remote_code` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 2,153 | 62.4% |
| `edit` | 520 | 15.1% |
| `search` | 413 | 12% |
| `open` | 217 | 6.3% |
| `verify` | 145 | 4.2% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 90 | 79.6% |
| `environment` | 6 | 5.3% |
| `web-search` | 6 | 5.3% |
| `vector-design` | 4 | 3.5% |
| `pipeline-setup` | 3 | 2.7% |
| `visual-design` | 3 | 2.7% |
| `invariant-shape` | 1 | 0.9% |

## Last year

151 sessions.

**Ran to an end without a report:** 45 of 147 sessions whose last run the core recorded as `completed` — 30.6%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**389,585,184 tokens** over 167 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.9% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,093,718 | 3,882,409 | 39,466,498 | 68,943,594 | 389,585,184 |
| messages per session | 106 | 241 | 630 | 646 | 19,026 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 50 | 33.1% |
| `reviewer` | 50 | 33.1% |
| `atomaton` | 44 | 29.1% |
| `designer` | 4 | 2.6% |
| `architect` | 3 | 2% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 3,448 | 121 | 79 | 3.5% |
| `read` | 2,309 | 24 | 0 | 1% |
| `edit` | 908 | 16 | 0 | 1.8% |
| `grep` | 564 | 6 | 0 | 1.1% |
| `fetch` | 307 | 35 | 0 | 11.4% |
| `write` | 263 | 2 | 0 | 0.8% |
| `get_check_runs` | 166 | 6 | 0 | 3.6% |
| `get_issue` | 164 | 2 | 0 | 1.2% |
| `list` | 163 | 2 | 0 | 1.2% |
| `get_issue_comments` | 151 | 2 | 0 | 1.3% |
| `get_pr` | 151 | 1 | 0 | 0.7% |
| `check_merge_readiness` | 132 | 0 | 0 | 0% |
| `commit_and_push` | 119 | 10 | 0 | 8.4% |
| `load_skill` | 113 | 0 | 0 | 0% |
| `get_branch` | 97 | 0 | 0 | 0% |
| `create_pr` | 87 | 17 | 0 | 19.5% |
| `get_pr_diff` | 86 | 0 | 0 | 0% |
| `get_pr_reviews` | 74 | 0 | 0 | 0% |
| `glob` | 61 | 0 | 0 | 0% |
| `merge_pr` | 51 | 2 | 0 | 3.9% |
| `list_pr_review_comments` | 49 | 1 | 0 | 2% |
| `request_close_issue` | 48 | 0 | 0 | 0% |
| `update_pr` | 46 | 1 | 0 | 2.2% |
| `create_sub_issue` | 39 | 1 | 0 | 2.6% |
| `launch_sub_agent` | 26 | 0 | 0 | 0% |
| `search_issues` | 25 | 0 | 0 | 0% |
| `list_prs` | 22 | 0 | 0 | 0% |
| `publish_draft` | 18 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `delegate` | 11 | 0 | 0 | 0% |
| `merge_base_into_branch` | 11 | 0 | 0 | 0% |
| `sync_branch` | 10 | 3 | 0 | 30% |
| `create_root_issue` | 9 | 0 | 0 | 0% |
| `search_code` | 9 | 0 | 0 | 0% |
| `delegate_readonly` | 3 | 0 | 0 | 0% |
| `list_issues` | 3 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |
| `search_remote_code` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 2,153 | 62.4% |
| `edit` | 520 | 15.1% |
| `search` | 413 | 12% |
| `open` | 217 | 6.3% |
| `verify` | 145 | 4.2% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 90 | 79.6% |
| `environment` | 6 | 5.3% |
| `web-search` | 6 | 5.3% |
| `vector-design` | 4 | 3.5% |
| `pipeline-setup` | 3 | 2.7% |
| `visual-design` | 3 | 2.7% |
| `invariant-shape` | 1 | 0.9% |

## All time

154 sessions.

**Ran to an end without a report:** 45 of 147 sessions whose last run the core recorded as `completed` — 30.6%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 3 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**389,585,184 tokens** over 167 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.9% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,093,718 | 3,882,409 | 39,466,498 | 68,943,594 | 389,585,184 |
| messages per session | 104 | 241 | 630 | 646 | 19,035 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 53 | 34.4% |
| `reviewer` | 50 | 32.5% |
| `atomaton` | 44 | 28.6% |
| `designer` | 4 | 2.6% |
| `architect` | 3 | 1.9% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 3,448 | 121 | 79 | 3.5% |
| `read` | 2,309 | 24 | 0 | 1% |
| `edit` | 908 | 16 | 0 | 1.8% |
| `grep` | 564 | 6 | 0 | 1.1% |
| `fetch` | 307 | 35 | 0 | 11.4% |
| `write` | 263 | 2 | 0 | 0.8% |
| `get_check_runs` | 166 | 6 | 0 | 3.6% |
| `get_issue` | 164 | 2 | 0 | 1.2% |
| `list` | 163 | 2 | 0 | 1.2% |
| `get_issue_comments` | 151 | 2 | 0 | 1.3% |
| `get_pr` | 151 | 1 | 0 | 0.7% |
| `check_merge_readiness` | 132 | 0 | 0 | 0% |
| `commit_and_push` | 119 | 10 | 0 | 8.4% |
| `load_skill` | 113 | 0 | 0 | 0% |
| `get_branch` | 97 | 0 | 0 | 0% |
| `create_pr` | 87 | 17 | 0 | 19.5% |
| `get_pr_diff` | 86 | 0 | 0 | 0% |
| `get_pr_reviews` | 74 | 0 | 0 | 0% |
| `glob` | 61 | 0 | 0 | 0% |
| `merge_pr` | 51 | 2 | 0 | 3.9% |
| `list_pr_review_comments` | 49 | 1 | 0 | 2% |
| `request_close_issue` | 48 | 0 | 0 | 0% |
| `update_pr` | 46 | 1 | 0 | 2.2% |
| `create_sub_issue` | 39 | 1 | 0 | 2.6% |
| `launch_sub_agent` | 26 | 0 | 0 | 0% |
| `search_issues` | 25 | 0 | 0 | 0% |
| `list_prs` | 22 | 0 | 0 | 0% |
| `publish_draft` | 18 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `delegate` | 11 | 0 | 0 | 0% |
| `merge_base_into_branch` | 11 | 0 | 0 | 0% |
| `sync_branch` | 10 | 3 | 0 | 30% |
| `create_root_issue` | 9 | 0 | 0 | 0% |
| `search_code` | 9 | 0 | 0 | 0% |
| `delegate_readonly` | 3 | 0 | 0 | 0% |
| `list_issues` | 3 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |
| `search_remote_code` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 2,153 | 62.4% |
| `edit` | 520 | 15.1% |
| `search` | 413 | 12% |
| `open` | 217 | 6.3% |
| `verify` | 145 | 4.2% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 90 | 79.6% |
| `environment` | 6 | 5.3% |
| `web-search` | 6 | 5.3% |
| `vector-design` | 4 | 3.5% |
| `pipeline-setup` | 3 | 2.7% |
| `visual-design` | 3 | 2.7% |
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
