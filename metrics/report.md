# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-11.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 253 | 0.8% | 103 | 1,752 | 8 | 11.0 |
| Last 30 days | 253 | 0.8% | 103 | 1,752 | 8 | 11.0 |
| Last year | 253 | 0.8% | 103 | 1,752 | 8 | 11.0 |
| All time | 253 | 0.8% | 103 | 1,752 | 8 | 11.0 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 251 |
| `failed` | 1 |
| `stopped` | 1 |

## Last 7 days

74 sessions.

**Ran to an end without a report:** 21 of 72 sessions whose last run the core recorded as `completed` — 29.2%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**182,122,854 tokens** over 87 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.9% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 940,775 | 3,882,409 | 39,466,498 | 39,466,498 | 182,122,854 |
| messages per session | 112 | 241 | 630 | 630 | 9,569 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 28 | 37.8% |
| `atomaton` | 22 | 29.7% |
| `reviewer` | 22 | 29.7% |
| `architect` | 1 | 1.4% |
| `designer` | 1 | 1.4% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 1,802 | 73 | 40 | 4.1% |
| `read` | 980 | 13 | 0 | 1.3% |
| `edit` | 315 | 8 | 0 | 2.5% |
| `grep` | 228 | 1 | 0 | 0.4% |
| `write` | 209 | 2 | 0 | 1% |
| `fetch` | 195 | 31 | 0 | 15.9% |
| `get_issue` | 93 | 0 | 0 | 0% |
| `get_check_runs` | 88 | 5 | 0 | 5.7% |
| `list` | 87 | 1 | 0 | 1.1% |
| `get_issue_comments` | 81 | 0 | 0 | 0% |
| `get_pr` | 81 | 0 | 0 | 0% |
| `check_merge_readiness` | 68 | 0 | 0 | 0% |
| `load_skill` | 60 | 0 | 0 | 0% |
| `commit_and_push` | 58 | 3 | 0 | 5.2% |
| `create_pr` | 53 | 16 | 0 | 30.2% |
| `get_branch` | 51 | 0 | 0 | 0% |
| `get_pr_diff` | 40 | 0 | 0 | 0% |
| `get_pr_reviews` | 37 | 0 | 0 | 0% |
| `create_sub_issue` | 29 | 1 | 0 | 3.4% |
| `merge_pr` | 27 | 2 | 0 | 7.4% |
| `update_pr` | 27 | 1 | 0 | 3.7% |
| `glob` | 25 | 0 | 0 | 0% |
| `list_pr_review_comments` | 25 | 0 | 0 | 0% |
| `request_close_issue` | 24 | 0 | 0 | 0% |
| `launch_sub_agent` | 15 | 0 | 0 | 0% |
| `list_prs` | 13 | 0 | 0 | 0% |
| `search_issues` | 12 | 0 | 0 | 0% |
| `delegate` | 9 | 0 | 0 | 0% |
| `publish_draft` | 8 | 0 | 0 | 0% |
| `attach_file` | 6 | 6 | 0 | 100% |
| `merge_base_into_branch` | 6 | 0 | 0 | 0% |
| `sync_branch` | 6 | 1 | 0 | 16.7% |
| `create_root_issue` | 4 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `search_code` | 2 | 0 | 0 | 0% |
| `delegate_readonly` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 1,163 | 64.5% |
| `edit` | 267 | 14.8% |
| `search` | 205 | 11.4% |
| `open` | 91 | 5% |
| `verify` | 76 | 4.2% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 47 | 78.3% |
| `environment` | 3 | 5% |
| `pipeline-setup` | 3 | 5% |
| `visual-design` | 3 | 5% |
| `web-search` | 2 | 3.3% |
| `invariant-shape` | 1 | 1.7% |
| `vector-design` | 1 | 1.7% |

## Last 30 days

74 sessions.

**Ran to an end without a report:** 21 of 72 sessions whose last run the core recorded as `completed` — 29.2%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**182,122,854 tokens** over 87 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.9% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 940,775 | 3,882,409 | 39,466,498 | 39,466,498 | 182,122,854 |
| messages per session | 112 | 241 | 630 | 630 | 9,569 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 28 | 37.8% |
| `atomaton` | 22 | 29.7% |
| `reviewer` | 22 | 29.7% |
| `architect` | 1 | 1.4% |
| `designer` | 1 | 1.4% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 1,802 | 73 | 40 | 4.1% |
| `read` | 980 | 13 | 0 | 1.3% |
| `edit` | 315 | 8 | 0 | 2.5% |
| `grep` | 228 | 1 | 0 | 0.4% |
| `write` | 209 | 2 | 0 | 1% |
| `fetch` | 195 | 31 | 0 | 15.9% |
| `get_issue` | 93 | 0 | 0 | 0% |
| `get_check_runs` | 88 | 5 | 0 | 5.7% |
| `list` | 87 | 1 | 0 | 1.1% |
| `get_issue_comments` | 81 | 0 | 0 | 0% |
| `get_pr` | 81 | 0 | 0 | 0% |
| `check_merge_readiness` | 68 | 0 | 0 | 0% |
| `load_skill` | 60 | 0 | 0 | 0% |
| `commit_and_push` | 58 | 3 | 0 | 5.2% |
| `create_pr` | 53 | 16 | 0 | 30.2% |
| `get_branch` | 51 | 0 | 0 | 0% |
| `get_pr_diff` | 40 | 0 | 0 | 0% |
| `get_pr_reviews` | 37 | 0 | 0 | 0% |
| `create_sub_issue` | 29 | 1 | 0 | 3.4% |
| `merge_pr` | 27 | 2 | 0 | 7.4% |
| `update_pr` | 27 | 1 | 0 | 3.7% |
| `glob` | 25 | 0 | 0 | 0% |
| `list_pr_review_comments` | 25 | 0 | 0 | 0% |
| `request_close_issue` | 24 | 0 | 0 | 0% |
| `launch_sub_agent` | 15 | 0 | 0 | 0% |
| `list_prs` | 13 | 0 | 0 | 0% |
| `search_issues` | 12 | 0 | 0 | 0% |
| `delegate` | 9 | 0 | 0 | 0% |
| `publish_draft` | 8 | 0 | 0 | 0% |
| `attach_file` | 6 | 6 | 0 | 100% |
| `merge_base_into_branch` | 6 | 0 | 0 | 0% |
| `sync_branch` | 6 | 1 | 0 | 16.7% |
| `create_root_issue` | 4 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `search_code` | 2 | 0 | 0 | 0% |
| `delegate_readonly` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 1,163 | 64.5% |
| `edit` | 267 | 14.8% |
| `search` | 205 | 11.4% |
| `open` | 91 | 5% |
| `verify` | 76 | 4.2% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 47 | 78.3% |
| `environment` | 3 | 5% |
| `pipeline-setup` | 3 | 5% |
| `visual-design` | 3 | 5% |
| `web-search` | 2 | 3.3% |
| `invariant-shape` | 1 | 1.7% |
| `vector-design` | 1 | 1.7% |

## Last year

74 sessions.

**Ran to an end without a report:** 21 of 72 sessions whose last run the core recorded as `completed` — 29.2%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**182,122,854 tokens** over 87 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.9% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 940,775 | 3,882,409 | 39,466,498 | 39,466,498 | 182,122,854 |
| messages per session | 112 | 241 | 630 | 630 | 9,569 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 28 | 37.8% |
| `atomaton` | 22 | 29.7% |
| `reviewer` | 22 | 29.7% |
| `architect` | 1 | 1.4% |
| `designer` | 1 | 1.4% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 1,802 | 73 | 40 | 4.1% |
| `read` | 980 | 13 | 0 | 1.3% |
| `edit` | 315 | 8 | 0 | 2.5% |
| `grep` | 228 | 1 | 0 | 0.4% |
| `write` | 209 | 2 | 0 | 1% |
| `fetch` | 195 | 31 | 0 | 15.9% |
| `get_issue` | 93 | 0 | 0 | 0% |
| `get_check_runs` | 88 | 5 | 0 | 5.7% |
| `list` | 87 | 1 | 0 | 1.1% |
| `get_issue_comments` | 81 | 0 | 0 | 0% |
| `get_pr` | 81 | 0 | 0 | 0% |
| `check_merge_readiness` | 68 | 0 | 0 | 0% |
| `load_skill` | 60 | 0 | 0 | 0% |
| `commit_and_push` | 58 | 3 | 0 | 5.2% |
| `create_pr` | 53 | 16 | 0 | 30.2% |
| `get_branch` | 51 | 0 | 0 | 0% |
| `get_pr_diff` | 40 | 0 | 0 | 0% |
| `get_pr_reviews` | 37 | 0 | 0 | 0% |
| `create_sub_issue` | 29 | 1 | 0 | 3.4% |
| `merge_pr` | 27 | 2 | 0 | 7.4% |
| `update_pr` | 27 | 1 | 0 | 3.7% |
| `glob` | 25 | 0 | 0 | 0% |
| `list_pr_review_comments` | 25 | 0 | 0 | 0% |
| `request_close_issue` | 24 | 0 | 0 | 0% |
| `launch_sub_agent` | 15 | 0 | 0 | 0% |
| `list_prs` | 13 | 0 | 0 | 0% |
| `search_issues` | 12 | 0 | 0 | 0% |
| `delegate` | 9 | 0 | 0 | 0% |
| `publish_draft` | 8 | 0 | 0 | 0% |
| `attach_file` | 6 | 6 | 0 | 100% |
| `merge_base_into_branch` | 6 | 0 | 0 | 0% |
| `sync_branch` | 6 | 1 | 0 | 16.7% |
| `create_root_issue` | 4 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `search_code` | 2 | 0 | 0 | 0% |
| `delegate_readonly` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 1,163 | 64.5% |
| `edit` | 267 | 14.8% |
| `search` | 205 | 11.4% |
| `open` | 91 | 5% |
| `verify` | 76 | 4.2% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 47 | 78.3% |
| `environment` | 3 | 5% |
| `pipeline-setup` | 3 | 5% |
| `visual-design` | 3 | 5% |
| `web-search` | 2 | 3.3% |
| `invariant-shape` | 1 | 1.7% |
| `vector-design` | 1 | 1.7% |

## All time

76 sessions.

**Ran to an end without a report:** 21 of 72 sessions whose last run the core recorded as `completed` — 29.2%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 2 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**182,122,854 tokens** over 87 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.9% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 940,775 | 3,882,409 | 39,466,498 | 39,466,498 | 182,122,854 |
| messages per session | 111 | 241 | 630 | 630 | 9,575 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 30 | 39.5% |
| `atomaton` | 22 | 28.9% |
| `reviewer` | 22 | 28.9% |
| `architect` | 1 | 1.3% |
| `designer` | 1 | 1.3% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 1,802 | 73 | 40 | 4.1% |
| `read` | 980 | 13 | 0 | 1.3% |
| `edit` | 315 | 8 | 0 | 2.5% |
| `grep` | 228 | 1 | 0 | 0.4% |
| `write` | 209 | 2 | 0 | 1% |
| `fetch` | 195 | 31 | 0 | 15.9% |
| `get_issue` | 93 | 0 | 0 | 0% |
| `get_check_runs` | 88 | 5 | 0 | 5.7% |
| `list` | 87 | 1 | 0 | 1.1% |
| `get_issue_comments` | 81 | 0 | 0 | 0% |
| `get_pr` | 81 | 0 | 0 | 0% |
| `check_merge_readiness` | 68 | 0 | 0 | 0% |
| `load_skill` | 60 | 0 | 0 | 0% |
| `commit_and_push` | 58 | 3 | 0 | 5.2% |
| `create_pr` | 53 | 16 | 0 | 30.2% |
| `get_branch` | 51 | 0 | 0 | 0% |
| `get_pr_diff` | 40 | 0 | 0 | 0% |
| `get_pr_reviews` | 37 | 0 | 0 | 0% |
| `create_sub_issue` | 29 | 1 | 0 | 3.4% |
| `merge_pr` | 27 | 2 | 0 | 7.4% |
| `update_pr` | 27 | 1 | 0 | 3.7% |
| `glob` | 25 | 0 | 0 | 0% |
| `list_pr_review_comments` | 25 | 0 | 0 | 0% |
| `request_close_issue` | 24 | 0 | 0 | 0% |
| `launch_sub_agent` | 15 | 0 | 0 | 0% |
| `list_prs` | 13 | 0 | 0 | 0% |
| `search_issues` | 12 | 0 | 0 | 0% |
| `delegate` | 9 | 0 | 0 | 0% |
| `publish_draft` | 8 | 0 | 0 | 0% |
| `attach_file` | 6 | 6 | 0 | 100% |
| `merge_base_into_branch` | 6 | 0 | 0 | 0% |
| `sync_branch` | 6 | 1 | 0 | 16.7% |
| `create_root_issue` | 4 | 0 | 0 | 0% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `search_code` | 2 | 0 | 0 | 0% |
| `delegate_readonly` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 1,163 | 64.5% |
| `edit` | 267 | 14.8% |
| `search` | 205 | 11.4% |
| `open` | 91 | 5% |
| `verify` | 76 | 4.2% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 47 | 78.3% |
| `environment` | 3 | 5% |
| `pipeline-setup` | 3 | 5% |
| `visual-design` | 3 | 5% |
| `web-search` | 2 | 3.3% |
| `invariant-shape` | 1 | 1.7% |
| `vector-design` | 1 | 1.7% |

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
