# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-10.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 192 | 1% | 84 | 1,752 | 6 | 12.1 |
| Last 30 days | 192 | 1% | 84 | 1,752 | 6 | 12.1 |
| Last year | 192 | 1% | 84 | 1,752 | 6 | 12.1 |
| All time | 192 | 1% | 84 | 1,752 | 6 | 12.1 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 190 |
| `failed` | 1 |
| `stopped` | 1 |

## Last 7 days

45 sessions.

**Ran to an end without a report:** 15 of 43 sessions whose last run the core recorded as `completed` — 34.9%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**123,815,528 tokens** over 56 runs that reported them, **99.4% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.7% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 940,775 | 3,261,835 | 39,466,498 | 39,466,498 | 123,815,528 |
| messages per session | 128 | 241 | 630 | 630 | 6,056 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 17 | 37.8% |
| `reviewer` | 14 | 31.1% |
| `atomaton` | 12 | 26.7% |
| `architect` | 1 | 2.2% |
| `designer` | 1 | 2.2% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 1,213 | 62 | 24 | 5.1% |
| `read` | 492 | 7 | 0 | 1.4% |
| `fetch` | 164 | 25 | 0 | 15.2% |
| `write` | 146 | 1 | 0 | 0.7% |
| `grep` | 144 | 0 | 0 | 0% |
| `edit` | 136 | 6 | 0 | 4.4% |
| `get_issue` | 53 | 0 | 0 | 0% |
| `get_check_runs` | 52 | 4 | 0 | 7.7% |
| `get_pr` | 48 | 0 | 0 | 0% |
| `list` | 48 | 1 | 0 | 2.1% |
| `get_issue_comments` | 45 | 0 | 0 | 0% |
| `load_skill` | 35 | 0 | 0 | 0% |
| `check_merge_readiness` | 34 | 0 | 0 | 0% |
| `commit_and_push` | 34 | 2 | 0 | 5.9% |
| `get_branch` | 34 | 0 | 0 | 0% |
| `create_pr` | 32 | 4 | 0 | 12.5% |
| `get_pr_reviews` | 24 | 0 | 0 | 0% |
| `get_pr_diff` | 23 | 0 | 0 | 0% |
| `merge_pr` | 19 | 2 | 0 | 10.5% |
| `list_pr_review_comments` | 17 | 0 | 0 | 0% |
| `create_sub_issue` | 16 | 0 | 0 | 0% |
| `request_close_issue` | 15 | 0 | 0 | 0% |
| `update_pr` | 14 | 0 | 0 | 0% |
| `glob` | 13 | 0 | 0 | 0% |
| `launch_sub_agent` | 11 | 0 | 0 | 0% |
| `delegate` | 6 | 0 | 0 | 0% |
| `publish_draft` | 6 | 0 | 0 | 0% |
| `search_issues` | 6 | 0 | 0 | 0% |
| `list_prs` | 5 | 0 | 0 | 0% |
| `sync_branch` | 4 | 1 | 0 | 25% |
| `create_root_issue` | 3 | 0 | 0 | 0% |
| `merge_base_into_branch` | 3 | 0 | 0 | 0% |
| `attach_file` | 2 | 2 | 0 | 100% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `search_code` | 2 | 0 | 0 | 0% |
| `delegate_readonly` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 755 | 62.2% |
| `edit` | 205 | 16.9% |
| `search` | 157 | 12.9% |
| `open` | 51 | 4.2% |
| `verify` | 45 | 3.7% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 25 | 71.4% |
| `pipeline-setup` | 3 | 8.6% |
| `environment` | 2 | 5.7% |
| `web-search` | 2 | 5.7% |
| `invariant-shape` | 1 | 2.9% |
| `vector-design` | 1 | 2.9% |
| `visual-design` | 1 | 2.9% |

## Last 30 days

45 sessions.

**Ran to an end without a report:** 15 of 43 sessions whose last run the core recorded as `completed` — 34.9%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**123,815,528 tokens** over 56 runs that reported them, **99.4% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.7% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 940,775 | 3,261,835 | 39,466,498 | 39,466,498 | 123,815,528 |
| messages per session | 128 | 241 | 630 | 630 | 6,056 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 17 | 37.8% |
| `reviewer` | 14 | 31.1% |
| `atomaton` | 12 | 26.7% |
| `architect` | 1 | 2.2% |
| `designer` | 1 | 2.2% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 1,213 | 62 | 24 | 5.1% |
| `read` | 492 | 7 | 0 | 1.4% |
| `fetch` | 164 | 25 | 0 | 15.2% |
| `write` | 146 | 1 | 0 | 0.7% |
| `grep` | 144 | 0 | 0 | 0% |
| `edit` | 136 | 6 | 0 | 4.4% |
| `get_issue` | 53 | 0 | 0 | 0% |
| `get_check_runs` | 52 | 4 | 0 | 7.7% |
| `get_pr` | 48 | 0 | 0 | 0% |
| `list` | 48 | 1 | 0 | 2.1% |
| `get_issue_comments` | 45 | 0 | 0 | 0% |
| `load_skill` | 35 | 0 | 0 | 0% |
| `check_merge_readiness` | 34 | 0 | 0 | 0% |
| `commit_and_push` | 34 | 2 | 0 | 5.9% |
| `get_branch` | 34 | 0 | 0 | 0% |
| `create_pr` | 32 | 4 | 0 | 12.5% |
| `get_pr_reviews` | 24 | 0 | 0 | 0% |
| `get_pr_diff` | 23 | 0 | 0 | 0% |
| `merge_pr` | 19 | 2 | 0 | 10.5% |
| `list_pr_review_comments` | 17 | 0 | 0 | 0% |
| `create_sub_issue` | 16 | 0 | 0 | 0% |
| `request_close_issue` | 15 | 0 | 0 | 0% |
| `update_pr` | 14 | 0 | 0 | 0% |
| `glob` | 13 | 0 | 0 | 0% |
| `launch_sub_agent` | 11 | 0 | 0 | 0% |
| `delegate` | 6 | 0 | 0 | 0% |
| `publish_draft` | 6 | 0 | 0 | 0% |
| `search_issues` | 6 | 0 | 0 | 0% |
| `list_prs` | 5 | 0 | 0 | 0% |
| `sync_branch` | 4 | 1 | 0 | 25% |
| `create_root_issue` | 3 | 0 | 0 | 0% |
| `merge_base_into_branch` | 3 | 0 | 0 | 0% |
| `attach_file` | 2 | 2 | 0 | 100% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `search_code` | 2 | 0 | 0 | 0% |
| `delegate_readonly` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 755 | 62.2% |
| `edit` | 205 | 16.9% |
| `search` | 157 | 12.9% |
| `open` | 51 | 4.2% |
| `verify` | 45 | 3.7% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 25 | 71.4% |
| `pipeline-setup` | 3 | 8.6% |
| `environment` | 2 | 5.7% |
| `web-search` | 2 | 5.7% |
| `invariant-shape` | 1 | 2.9% |
| `vector-design` | 1 | 2.9% |
| `visual-design` | 1 | 2.9% |

## Last year

45 sessions.

**Ran to an end without a report:** 15 of 43 sessions whose last run the core recorded as `completed` — 34.9%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**123,815,528 tokens** over 56 runs that reported them, **99.4% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.7% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 940,775 | 3,261,835 | 39,466,498 | 39,466,498 | 123,815,528 |
| messages per session | 128 | 241 | 630 | 630 | 6,056 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 17 | 37.8% |
| `reviewer` | 14 | 31.1% |
| `atomaton` | 12 | 26.7% |
| `architect` | 1 | 2.2% |
| `designer` | 1 | 2.2% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 1,213 | 62 | 24 | 5.1% |
| `read` | 492 | 7 | 0 | 1.4% |
| `fetch` | 164 | 25 | 0 | 15.2% |
| `write` | 146 | 1 | 0 | 0.7% |
| `grep` | 144 | 0 | 0 | 0% |
| `edit` | 136 | 6 | 0 | 4.4% |
| `get_issue` | 53 | 0 | 0 | 0% |
| `get_check_runs` | 52 | 4 | 0 | 7.7% |
| `get_pr` | 48 | 0 | 0 | 0% |
| `list` | 48 | 1 | 0 | 2.1% |
| `get_issue_comments` | 45 | 0 | 0 | 0% |
| `load_skill` | 35 | 0 | 0 | 0% |
| `check_merge_readiness` | 34 | 0 | 0 | 0% |
| `commit_and_push` | 34 | 2 | 0 | 5.9% |
| `get_branch` | 34 | 0 | 0 | 0% |
| `create_pr` | 32 | 4 | 0 | 12.5% |
| `get_pr_reviews` | 24 | 0 | 0 | 0% |
| `get_pr_diff` | 23 | 0 | 0 | 0% |
| `merge_pr` | 19 | 2 | 0 | 10.5% |
| `list_pr_review_comments` | 17 | 0 | 0 | 0% |
| `create_sub_issue` | 16 | 0 | 0 | 0% |
| `request_close_issue` | 15 | 0 | 0 | 0% |
| `update_pr` | 14 | 0 | 0 | 0% |
| `glob` | 13 | 0 | 0 | 0% |
| `launch_sub_agent` | 11 | 0 | 0 | 0% |
| `delegate` | 6 | 0 | 0 | 0% |
| `publish_draft` | 6 | 0 | 0 | 0% |
| `search_issues` | 6 | 0 | 0 | 0% |
| `list_prs` | 5 | 0 | 0 | 0% |
| `sync_branch` | 4 | 1 | 0 | 25% |
| `create_root_issue` | 3 | 0 | 0 | 0% |
| `merge_base_into_branch` | 3 | 0 | 0 | 0% |
| `attach_file` | 2 | 2 | 0 | 100% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `search_code` | 2 | 0 | 0 | 0% |
| `delegate_readonly` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 755 | 62.2% |
| `edit` | 205 | 16.9% |
| `search` | 157 | 12.9% |
| `open` | 51 | 4.2% |
| `verify` | 45 | 3.7% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 25 | 71.4% |
| `pipeline-setup` | 3 | 8.6% |
| `environment` | 2 | 5.7% |
| `web-search` | 2 | 5.7% |
| `invariant-shape` | 1 | 2.9% |
| `vector-design` | 1 | 2.9% |
| `visual-design` | 1 | 2.9% |

## All time

47 sessions.

**Ran to an end without a report:** 15 of 43 sessions whose last run the core recorded as `completed` — 34.9%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 2 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**123,815,528 tokens** over 56 runs that reported them, **99.4% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.7% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 940,775 | 3,261,835 | 39,466,498 | 39,466,498 | 123,815,528 |
| messages per session | 112 | 241 | 630 | 630 | 6,062 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 19 | 40.4% |
| `reviewer` | 14 | 29.8% |
| `atomaton` | 12 | 25.5% |
| `architect` | 1 | 2.1% |
| `designer` | 1 | 2.1% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 1,213 | 62 | 24 | 5.1% |
| `read` | 492 | 7 | 0 | 1.4% |
| `fetch` | 164 | 25 | 0 | 15.2% |
| `write` | 146 | 1 | 0 | 0.7% |
| `grep` | 144 | 0 | 0 | 0% |
| `edit` | 136 | 6 | 0 | 4.4% |
| `get_issue` | 53 | 0 | 0 | 0% |
| `get_check_runs` | 52 | 4 | 0 | 7.7% |
| `get_pr` | 48 | 0 | 0 | 0% |
| `list` | 48 | 1 | 0 | 2.1% |
| `get_issue_comments` | 45 | 0 | 0 | 0% |
| `load_skill` | 35 | 0 | 0 | 0% |
| `check_merge_readiness` | 34 | 0 | 0 | 0% |
| `commit_and_push` | 34 | 2 | 0 | 5.9% |
| `get_branch` | 34 | 0 | 0 | 0% |
| `create_pr` | 32 | 4 | 0 | 12.5% |
| `get_pr_reviews` | 24 | 0 | 0 | 0% |
| `get_pr_diff` | 23 | 0 | 0 | 0% |
| `merge_pr` | 19 | 2 | 0 | 10.5% |
| `list_pr_review_comments` | 17 | 0 | 0 | 0% |
| `create_sub_issue` | 16 | 0 | 0 | 0% |
| `request_close_issue` | 15 | 0 | 0 | 0% |
| `update_pr` | 14 | 0 | 0 | 0% |
| `glob` | 13 | 0 | 0 | 0% |
| `launch_sub_agent` | 11 | 0 | 0 | 0% |
| `delegate` | 6 | 0 | 0 | 0% |
| `publish_draft` | 6 | 0 | 0 | 0% |
| `search_issues` | 6 | 0 | 0 | 0% |
| `list_prs` | 5 | 0 | 0 | 0% |
| `sync_branch` | 4 | 1 | 0 | 25% |
| `create_root_issue` | 3 | 0 | 0 | 0% |
| `merge_base_into_branch` | 3 | 0 | 0 | 0% |
| `attach_file` | 2 | 2 | 0 | 100% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `search_code` | 2 | 0 | 0 | 0% |
| `delegate_readonly` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 755 | 62.2% |
| `edit` | 205 | 16.9% |
| `search` | 157 | 12.9% |
| `open` | 51 | 4.2% |
| `verify` | 45 | 3.7% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 25 | 71.4% |
| `pipeline-setup` | 3 | 8.6% |
| `environment` | 2 | 5.7% |
| `web-search` | 2 | 5.7% |
| `invariant-shape` | 1 | 2.9% |
| `vector-design` | 1 | 2.9% |
| `visual-design` | 1 | 2.9% |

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
