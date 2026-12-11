# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-11.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 384 | 1.3% | 116 | 1,752 | 9 | 10.3 |
| Last 30 days | 384 | 1.3% | 116 | 1,752 | 9 | 10.3 |
| Last year | 384 | 1.3% | 116 | 1,752 | 9 | 10.3 |
| All time | 384 | 1.3% | 116 | 1,752 | 9 | 10.3 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 379 |
| `stopped` | 3 |
| `failed` | 2 |

## Last 7 days

134 sessions.

**Ran to an end without a report:** 40 of 131 sessions whose last run the core recorded as `completed` — 30.5%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**286,066,012 tokens** over 153 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**92.7% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,093,718 | 3,261,835 | 14,247,195 | 39,466,498 | 286,066,012 |
| messages per session | 107 | 241 | 321 | 630 | 16,775 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 46 | 34.3% |
| `reviewer` | 46 | 34.3% |
| `atomaton` | 38 | 28.4% |
| `architect` | 3 | 2.2% |
| `designer` | 1 | 0.7% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 2,878 | 108 | 75 | 3.8% |
| `read` | 2,066 | 22 | 0 | 1.1% |
| `edit` | 841 | 13 | 0 | 1.5% |
| `grep` | 511 | 6 | 0 | 1.2% |
| `fetch` | 266 | 31 | 0 | 11.7% |
| `write` | 257 | 2 | 0 | 0.8% |
| `get_issue` | 151 | 2 | 0 | 1.3% |
| `list` | 151 | 2 | 0 | 1.3% |
| `get_check_runs` | 146 | 6 | 0 | 4.1% |
| `get_issue_comments` | 142 | 2 | 0 | 1.4% |
| `get_pr` | 140 | 1 | 0 | 0.7% |
| `check_merge_readiness` | 120 | 0 | 0 | 0% |
| `commit_and_push` | 108 | 9 | 0 | 8.3% |
| `load_skill` | 96 | 0 | 0 | 0% |
| `get_branch` | 93 | 0 | 0 | 0% |
| `create_pr` | 80 | 17 | 0 | 21.3% |
| `get_pr_diff` | 80 | 0 | 0 | 0% |
| `get_pr_reviews` | 70 | 0 | 0 | 0% |
| `glob` | 61 | 0 | 0 | 0% |
| `merge_pr` | 47 | 2 | 0 | 4.3% |
| `list_pr_review_comments` | 44 | 1 | 0 | 2.3% |
| `update_pr` | 43 | 1 | 0 | 2.3% |
| `request_close_issue` | 42 | 0 | 0 | 0% |
| `create_sub_issue` | 35 | 1 | 0 | 2.9% |
| `launch_sub_agent` | 22 | 0 | 0 | 0% |
| `list_prs` | 21 | 0 | 0 | 0% |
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
| `other` | 1,918 | 66.6% |
| `edit` | 404 | 14% |
| `search` | 302 | 10.5% |
| `open` | 141 | 4.9% |
| `verify` | 113 | 3.9% |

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

134 sessions.

**Ran to an end without a report:** 40 of 131 sessions whose last run the core recorded as `completed` — 30.5%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**286,066,012 tokens** over 153 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**92.7% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,093,718 | 3,261,835 | 14,247,195 | 39,466,498 | 286,066,012 |
| messages per session | 107 | 241 | 321 | 630 | 16,775 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 46 | 34.3% |
| `reviewer` | 46 | 34.3% |
| `atomaton` | 38 | 28.4% |
| `architect` | 3 | 2.2% |
| `designer` | 1 | 0.7% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 2,878 | 108 | 75 | 3.8% |
| `read` | 2,066 | 22 | 0 | 1.1% |
| `edit` | 841 | 13 | 0 | 1.5% |
| `grep` | 511 | 6 | 0 | 1.2% |
| `fetch` | 266 | 31 | 0 | 11.7% |
| `write` | 257 | 2 | 0 | 0.8% |
| `get_issue` | 151 | 2 | 0 | 1.3% |
| `list` | 151 | 2 | 0 | 1.3% |
| `get_check_runs` | 146 | 6 | 0 | 4.1% |
| `get_issue_comments` | 142 | 2 | 0 | 1.4% |
| `get_pr` | 140 | 1 | 0 | 0.7% |
| `check_merge_readiness` | 120 | 0 | 0 | 0% |
| `commit_and_push` | 108 | 9 | 0 | 8.3% |
| `load_skill` | 96 | 0 | 0 | 0% |
| `get_branch` | 93 | 0 | 0 | 0% |
| `create_pr` | 80 | 17 | 0 | 21.3% |
| `get_pr_diff` | 80 | 0 | 0 | 0% |
| `get_pr_reviews` | 70 | 0 | 0 | 0% |
| `glob` | 61 | 0 | 0 | 0% |
| `merge_pr` | 47 | 2 | 0 | 4.3% |
| `list_pr_review_comments` | 44 | 1 | 0 | 2.3% |
| `update_pr` | 43 | 1 | 0 | 2.3% |
| `request_close_issue` | 42 | 0 | 0 | 0% |
| `create_sub_issue` | 35 | 1 | 0 | 2.9% |
| `launch_sub_agent` | 22 | 0 | 0 | 0% |
| `list_prs` | 21 | 0 | 0 | 0% |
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
| `other` | 1,918 | 66.6% |
| `edit` | 404 | 14% |
| `search` | 302 | 10.5% |
| `open` | 141 | 4.9% |
| `verify` | 113 | 3.9% |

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

134 sessions.

**Ran to an end without a report:** 40 of 131 sessions whose last run the core recorded as `completed` — 30.5%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**286,066,012 tokens** over 153 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**92.7% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,093,718 | 3,261,835 | 14,247,195 | 39,466,498 | 286,066,012 |
| messages per session | 107 | 241 | 321 | 630 | 16,775 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 46 | 34.3% |
| `reviewer` | 46 | 34.3% |
| `atomaton` | 38 | 28.4% |
| `architect` | 3 | 2.2% |
| `designer` | 1 | 0.7% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 2,878 | 108 | 75 | 3.8% |
| `read` | 2,066 | 22 | 0 | 1.1% |
| `edit` | 841 | 13 | 0 | 1.5% |
| `grep` | 511 | 6 | 0 | 1.2% |
| `fetch` | 266 | 31 | 0 | 11.7% |
| `write` | 257 | 2 | 0 | 0.8% |
| `get_issue` | 151 | 2 | 0 | 1.3% |
| `list` | 151 | 2 | 0 | 1.3% |
| `get_check_runs` | 146 | 6 | 0 | 4.1% |
| `get_issue_comments` | 142 | 2 | 0 | 1.4% |
| `get_pr` | 140 | 1 | 0 | 0.7% |
| `check_merge_readiness` | 120 | 0 | 0 | 0% |
| `commit_and_push` | 108 | 9 | 0 | 8.3% |
| `load_skill` | 96 | 0 | 0 | 0% |
| `get_branch` | 93 | 0 | 0 | 0% |
| `create_pr` | 80 | 17 | 0 | 21.3% |
| `get_pr_diff` | 80 | 0 | 0 | 0% |
| `get_pr_reviews` | 70 | 0 | 0 | 0% |
| `glob` | 61 | 0 | 0 | 0% |
| `merge_pr` | 47 | 2 | 0 | 4.3% |
| `list_pr_review_comments` | 44 | 1 | 0 | 2.3% |
| `update_pr` | 43 | 1 | 0 | 2.3% |
| `request_close_issue` | 42 | 0 | 0 | 0% |
| `create_sub_issue` | 35 | 1 | 0 | 2.9% |
| `launch_sub_agent` | 22 | 0 | 0 | 0% |
| `list_prs` | 21 | 0 | 0 | 0% |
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
| `other` | 1,918 | 66.6% |
| `edit` | 404 | 14% |
| `search` | 302 | 10.5% |
| `open` | 141 | 4.9% |
| `verify` | 113 | 3.9% |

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

137 sessions.

**Ran to an end without a report:** 40 of 131 sessions whose last run the core recorded as `completed` — 30.5%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 3 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**286,066,012 tokens** over 153 runs that reported them, **99.1% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**92.7% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,093,718 | 3,261,835 | 14,247,195 | 39,466,498 | 286,066,012 |
| messages per session | 106 | 241 | 321 | 630 | 16,784 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 49 | 35.8% |
| `reviewer` | 46 | 33.6% |
| `atomaton` | 38 | 27.7% |
| `architect` | 3 | 2.2% |
| `designer` | 1 | 0.7% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 2,878 | 108 | 75 | 3.8% |
| `read` | 2,066 | 22 | 0 | 1.1% |
| `edit` | 841 | 13 | 0 | 1.5% |
| `grep` | 511 | 6 | 0 | 1.2% |
| `fetch` | 266 | 31 | 0 | 11.7% |
| `write` | 257 | 2 | 0 | 0.8% |
| `get_issue` | 151 | 2 | 0 | 1.3% |
| `list` | 151 | 2 | 0 | 1.3% |
| `get_check_runs` | 146 | 6 | 0 | 4.1% |
| `get_issue_comments` | 142 | 2 | 0 | 1.4% |
| `get_pr` | 140 | 1 | 0 | 0.7% |
| `check_merge_readiness` | 120 | 0 | 0 | 0% |
| `commit_and_push` | 108 | 9 | 0 | 8.3% |
| `load_skill` | 96 | 0 | 0 | 0% |
| `get_branch` | 93 | 0 | 0 | 0% |
| `create_pr` | 80 | 17 | 0 | 21.3% |
| `get_pr_diff` | 80 | 0 | 0 | 0% |
| `get_pr_reviews` | 70 | 0 | 0 | 0% |
| `glob` | 61 | 0 | 0 | 0% |
| `merge_pr` | 47 | 2 | 0 | 4.3% |
| `list_pr_review_comments` | 44 | 1 | 0 | 2.3% |
| `update_pr` | 43 | 1 | 0 | 2.3% |
| `request_close_issue` | 42 | 0 | 0 | 0% |
| `create_sub_issue` | 35 | 1 | 0 | 2.9% |
| `launch_sub_agent` | 22 | 0 | 0 | 0% |
| `list_prs` | 21 | 0 | 0 | 0% |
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
| `other` | 1,918 | 66.6% |
| `edit` | 404 | 14% |
| `search` | 302 | 10.5% |
| `open` | 141 | 4.9% |
| `verify` | 113 | 3.9% |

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
