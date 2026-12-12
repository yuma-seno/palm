# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-12.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 508 | 1.2% | 134 | 5,040 | 12 | 10.0 |
| Last 30 days | 508 | 1.2% | 134 | 5,040 | 12 | 10.0 |
| Last year | 508 | 1.2% | 134 | 5,040 | 12 | 10.0 |
| All time | 508 | 1.2% | 134 | 5,040 | 12 | 10.0 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 502 |
| `stopped` | 4 |
| `failed` | 2 |

## Last 7 days

168 sessions.

**Ran to an end without a report:** 51 of 165 sessions whose last run the core recorded as `completed` — 30.9%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**491,279,964 tokens** over 201 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,233,604 | 4,434,473 | 14,247,195 | 68,943,594 | 491,279,964 |
| messages per session | 112 | 247 | 630 | 715 | 22,157 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 58 | 34.5% |
| `engineer` | 55 | 32.7% |
| `atomaton` | 44 | 26.2% |
| `designer` | 8 | 4.8% |
| `architect` | 3 | 1.8% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 4,038 | 147 | 87 | 3.6% |
| `read` | 2,819 | 24 | 0 | 0.9% |
| `edit` | 954 | 17 | 0 | 1.8% |
| `grep` | 714 | 6 | 0 | 0.8% |
| `fetch` | 332 | 39 | 0 | 11.7% |
| `write` | 290 | 2 | 0 | 0.7% |
| `get_check_runs` | 187 | 7 | 0 | 3.7% |
| `list` | 178 | 2 | 0 | 1.1% |
| `get_issue` | 173 | 2 | 0 | 1.2% |
| `get_pr` | 166 | 1 | 0 | 0.6% |
| `get_issue_comments` | 160 | 2 | 0 | 1.3% |
| `check_merge_readiness` | 151 | 0 | 0 | 0% |
| `commit_and_push` | 137 | 14 | 0 | 10.2% |
| `load_skill` | 125 | 0 | 0 | 0% |
| `get_branch` | 102 | 0 | 0 | 0% |
| `get_pr_diff` | 101 | 0 | 0 | 0% |
| `create_pr` | 95 | 19 | 0 | 20% |
| `get_pr_reviews` | 79 | 0 | 0 | 0% |
| `glob` | 71 | 0 | 0 | 0% |
| `merge_pr` | 57 | 2 | 0 | 3.5% |
| `request_close_issue` | 55 | 0 | 0 | 0% |
| `list_pr_review_comments` | 51 | 1 | 0 | 2% |
| `update_pr` | 51 | 1 | 0 | 2% |
| `create_sub_issue` | 46 | 4 | 0 | 8.7% |
| `publish_draft` | 31 | 0 | 0 | 0% |
| `launch_sub_agent` | 29 | 0 | 0 | 0% |
| `search_issues` | 26 | 0 | 0 | 0% |
| `list_prs` | 24 | 0 | 0 | 0% |
| `merge_base_into_branch` | 12 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `delegate` | 11 | 0 | 0 | 0% |
| `sync_branch` | 11 | 3 | 0 | 27.3% |
| `create_root_issue` | 9 | 0 | 0 | 0% |
| `search_code` | 9 | 0 | 0 | 0% |
| `delegate_readonly` | 5 | 0 | 0 | 0% |
| `list_issues` | 3 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |
| `search_remote_code` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 2,617 | 64.8% |
| `edit` | 622 | 15.4% |
| `search` | 427 | 10.6% |
| `open` | 220 | 5.4% |
| `verify` | 152 | 3.8% |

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

168 sessions.

**Ran to an end without a report:** 51 of 165 sessions whose last run the core recorded as `completed` — 30.9%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**491,279,964 tokens** over 201 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,233,604 | 4,434,473 | 14,247,195 | 68,943,594 | 491,279,964 |
| messages per session | 112 | 247 | 630 | 715 | 22,157 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 58 | 34.5% |
| `engineer` | 55 | 32.7% |
| `atomaton` | 44 | 26.2% |
| `designer` | 8 | 4.8% |
| `architect` | 3 | 1.8% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 4,038 | 147 | 87 | 3.6% |
| `read` | 2,819 | 24 | 0 | 0.9% |
| `edit` | 954 | 17 | 0 | 1.8% |
| `grep` | 714 | 6 | 0 | 0.8% |
| `fetch` | 332 | 39 | 0 | 11.7% |
| `write` | 290 | 2 | 0 | 0.7% |
| `get_check_runs` | 187 | 7 | 0 | 3.7% |
| `list` | 178 | 2 | 0 | 1.1% |
| `get_issue` | 173 | 2 | 0 | 1.2% |
| `get_pr` | 166 | 1 | 0 | 0.6% |
| `get_issue_comments` | 160 | 2 | 0 | 1.3% |
| `check_merge_readiness` | 151 | 0 | 0 | 0% |
| `commit_and_push` | 137 | 14 | 0 | 10.2% |
| `load_skill` | 125 | 0 | 0 | 0% |
| `get_branch` | 102 | 0 | 0 | 0% |
| `get_pr_diff` | 101 | 0 | 0 | 0% |
| `create_pr` | 95 | 19 | 0 | 20% |
| `get_pr_reviews` | 79 | 0 | 0 | 0% |
| `glob` | 71 | 0 | 0 | 0% |
| `merge_pr` | 57 | 2 | 0 | 3.5% |
| `request_close_issue` | 55 | 0 | 0 | 0% |
| `list_pr_review_comments` | 51 | 1 | 0 | 2% |
| `update_pr` | 51 | 1 | 0 | 2% |
| `create_sub_issue` | 46 | 4 | 0 | 8.7% |
| `publish_draft` | 31 | 0 | 0 | 0% |
| `launch_sub_agent` | 29 | 0 | 0 | 0% |
| `search_issues` | 26 | 0 | 0 | 0% |
| `list_prs` | 24 | 0 | 0 | 0% |
| `merge_base_into_branch` | 12 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `delegate` | 11 | 0 | 0 | 0% |
| `sync_branch` | 11 | 3 | 0 | 27.3% |
| `create_root_issue` | 9 | 0 | 0 | 0% |
| `search_code` | 9 | 0 | 0 | 0% |
| `delegate_readonly` | 5 | 0 | 0 | 0% |
| `list_issues` | 3 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |
| `search_remote_code` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 2,617 | 64.8% |
| `edit` | 622 | 15.4% |
| `search` | 427 | 10.6% |
| `open` | 220 | 5.4% |
| `verify` | 152 | 3.8% |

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

168 sessions.

**Ran to an end without a report:** 51 of 165 sessions whose last run the core recorded as `completed` — 30.9%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**491,279,964 tokens** over 201 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,233,604 | 4,434,473 | 14,247,195 | 68,943,594 | 491,279,964 |
| messages per session | 112 | 247 | 630 | 715 | 22,157 |

| agent | sessions | share |
| --- | ---: | ---: |
| `reviewer` | 58 | 34.5% |
| `engineer` | 55 | 32.7% |
| `atomaton` | 44 | 26.2% |
| `designer` | 8 | 4.8% |
| `architect` | 3 | 1.8% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 4,038 | 147 | 87 | 3.6% |
| `read` | 2,819 | 24 | 0 | 0.9% |
| `edit` | 954 | 17 | 0 | 1.8% |
| `grep` | 714 | 6 | 0 | 0.8% |
| `fetch` | 332 | 39 | 0 | 11.7% |
| `write` | 290 | 2 | 0 | 0.7% |
| `get_check_runs` | 187 | 7 | 0 | 3.7% |
| `list` | 178 | 2 | 0 | 1.1% |
| `get_issue` | 173 | 2 | 0 | 1.2% |
| `get_pr` | 166 | 1 | 0 | 0.6% |
| `get_issue_comments` | 160 | 2 | 0 | 1.3% |
| `check_merge_readiness` | 151 | 0 | 0 | 0% |
| `commit_and_push` | 137 | 14 | 0 | 10.2% |
| `load_skill` | 125 | 0 | 0 | 0% |
| `get_branch` | 102 | 0 | 0 | 0% |
| `get_pr_diff` | 101 | 0 | 0 | 0% |
| `create_pr` | 95 | 19 | 0 | 20% |
| `get_pr_reviews` | 79 | 0 | 0 | 0% |
| `glob` | 71 | 0 | 0 | 0% |
| `merge_pr` | 57 | 2 | 0 | 3.5% |
| `request_close_issue` | 55 | 0 | 0 | 0% |
| `list_pr_review_comments` | 51 | 1 | 0 | 2% |
| `update_pr` | 51 | 1 | 0 | 2% |
| `create_sub_issue` | 46 | 4 | 0 | 8.7% |
| `publish_draft` | 31 | 0 | 0 | 0% |
| `launch_sub_agent` | 29 | 0 | 0 | 0% |
| `search_issues` | 26 | 0 | 0 | 0% |
| `list_prs` | 24 | 0 | 0 | 0% |
| `merge_base_into_branch` | 12 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `delegate` | 11 | 0 | 0 | 0% |
| `sync_branch` | 11 | 3 | 0 | 27.3% |
| `create_root_issue` | 9 | 0 | 0 | 0% |
| `search_code` | 9 | 0 | 0 | 0% |
| `delegate_readonly` | 5 | 0 | 0 | 0% |
| `list_issues` | 3 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |
| `search_remote_code` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 2,617 | 64.8% |
| `edit` | 622 | 15.4% |
| `search` | 427 | 10.6% |
| `open` | 220 | 5.4% |
| `verify` | 152 | 3.8% |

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

174 sessions.

**Ran to an end without a report:** 51 of 165 sessions whose last run the core recorded as `completed` — 30.9%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 6 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**491,279,964 tokens** over 201 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**94.2% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,233,604 | 4,434,473 | 14,247,195 | 68,943,594 | 491,279,964 |
| messages per session | 110 | 243 | 630 | 715 | 22,216 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 60 | 34.5% |
| `reviewer` | 59 | 33.9% |
| `atomaton` | 44 | 25.3% |
| `designer` | 8 | 4.6% |
| `architect` | 3 | 1.7% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 4,038 | 147 | 87 | 3.6% |
| `read` | 2,819 | 24 | 0 | 0.9% |
| `edit` | 954 | 17 | 0 | 1.8% |
| `grep` | 714 | 6 | 0 | 0.8% |
| `fetch` | 332 | 39 | 0 | 11.7% |
| `write` | 290 | 2 | 0 | 0.7% |
| `get_check_runs` | 187 | 7 | 0 | 3.7% |
| `list` | 178 | 2 | 0 | 1.1% |
| `get_issue` | 173 | 2 | 0 | 1.2% |
| `get_pr` | 166 | 1 | 0 | 0.6% |
| `get_issue_comments` | 160 | 2 | 0 | 1.3% |
| `check_merge_readiness` | 151 | 0 | 0 | 0% |
| `commit_and_push` | 137 | 14 | 0 | 10.2% |
| `load_skill` | 125 | 0 | 0 | 0% |
| `get_branch` | 102 | 0 | 0 | 0% |
| `get_pr_diff` | 101 | 0 | 0 | 0% |
| `create_pr` | 95 | 19 | 0 | 20% |
| `get_pr_reviews` | 79 | 0 | 0 | 0% |
| `glob` | 71 | 0 | 0 | 0% |
| `merge_pr` | 57 | 2 | 0 | 3.5% |
| `request_close_issue` | 55 | 0 | 0 | 0% |
| `list_pr_review_comments` | 51 | 1 | 0 | 2% |
| `update_pr` | 51 | 1 | 0 | 2% |
| `create_sub_issue` | 46 | 4 | 0 | 8.7% |
| `publish_draft` | 31 | 0 | 0 | 0% |
| `launch_sub_agent` | 29 | 0 | 0 | 0% |
| `search_issues` | 26 | 0 | 0 | 0% |
| `list_prs` | 24 | 0 | 0 | 0% |
| `merge_base_into_branch` | 12 | 0 | 0 | 0% |
| `attach_file` | 11 | 11 | 0 | 100% |
| `delegate` | 11 | 0 | 0 | 0% |
| `sync_branch` | 11 | 3 | 0 | 27.3% |
| `create_root_issue` | 9 | 0 | 0 | 0% |
| `search_code` | 9 | 0 | 0 | 0% |
| `delegate_readonly` | 5 | 0 | 0 | 0% |
| `list_issues` | 3 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |
| `search_remote_code` | 2 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 2,617 | 64.8% |
| `edit` | 622 | 15.4% |
| `search` | 427 | 10.6% |
| `open` | 220 | 5.4% |
| `verify` | 152 | 3.8% |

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
