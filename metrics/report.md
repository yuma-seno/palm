# Agent metrics

Read from the sessions stored on this branch. Nothing here is recorded specially: every number is something the agents already wrote down while working.

Generated 2026-12-11.

A session appears in a dated window only if it recorded when its runs ended. Sessions from before run recording existed are counted under All time alone, so the dated windows are thinner than the project was — that gap closes as new sessions arrive, not by anything changing here.

## Runs

| window | runs | gave up | median seconds | longest | median round trips | median seconds each |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Last 7 days | 303 | 1.3% | 107 | 1,752 | 8 | 10.8 |
| Last 30 days | 303 | 1.3% | 107 | 1,752 | 8 | 10.8 |
| Last year | 303 | 1.3% | 107 | 1,752 | 8 | 10.8 |
| All time | 303 | 1.3% | 107 | 1,752 | 8 | 10.8 |

**Gave up** is every ending that is not `completed` — a ceiling reached, a person asking, a provider hanging up, a loop cut short. Each one is a mechanism deciding the run should not continue, which is worth watching whether or not it was right.

What is left over is not the same as work delivered. `completed` is the core saying its own loop ended rather than being stopped — it says nothing about whether the run produced a report. **Ran to an end without a report**, in each window below, is that question asked separately.

| ended because | runs |
| --- | ---: |
| `completed` | 299 |
| `stopped` | 3 |
| `failed` | 1 |

## Last 7 days

94 sessions.

**Ran to an end without a report:** 29 of 92 sessions whose last run the core recorded as `completed` — 31.5%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**221,300,224 tokens** over 113 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.6% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,093,290 | 3,261,835 | 14,247,195 | 39,466,498 | 221,300,224 |
| messages per session | 111 | 241 | 630 | 630 | 12,031 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 32 | 34% |
| `reviewer` | 31 | 33% |
| `atomaton` | 29 | 30.9% |
| `architect` | 1 | 1.1% |
| `designer` | 1 | 1.1% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 2,144 | 88 | 63 | 4.1% |
| `read` | 1,320 | 20 | 0 | 1.5% |
| `edit` | 473 | 11 | 0 | 2.3% |
| `grep` | 325 | 3 | 0 | 0.9% |
| `fetch` | 243 | 31 | 0 | 12.8% |
| `write` | 240 | 2 | 0 | 0.8% |
| `get_issue` | 116 | 0 | 0 | 0% |
| `list` | 111 | 2 | 0 | 1.8% |
| `get_check_runs` | 109 | 5 | 0 | 4.6% |
| `get_pr` | 102 | 0 | 0 | 0% |
| `get_issue_comments` | 101 | 0 | 0 | 0% |
| `check_merge_readiness` | 85 | 0 | 0 | 0% |
| `commit_and_push` | 77 | 5 | 0 | 6.5% |
| `get_branch` | 74 | 0 | 0 | 0% |
| `load_skill` | 73 | 0 | 0 | 0% |
| `create_pr` | 63 | 17 | 0 | 27% |
| `get_pr_diff` | 59 | 0 | 0 | 0% |
| `get_pr_reviews` | 48 | 0 | 0 | 0% |
| `glob` | 42 | 0 | 0 | 0% |
| `merge_pr` | 35 | 2 | 0 | 5.7% |
| `update_pr` | 33 | 1 | 0 | 3% |
| `request_close_issue` | 31 | 0 | 0 | 0% |
| `list_pr_review_comments` | 30 | 0 | 0 | 0% |
| `create_sub_issue` | 29 | 1 | 0 | 3.4% |
| `list_prs` | 19 | 0 | 0 | 0% |
| `launch_sub_agent` | 17 | 0 | 0 | 0% |
| `search_issues` | 14 | 0 | 0 | 0% |
| `publish_draft` | 10 | 0 | 0 | 0% |
| `delegate` | 9 | 0 | 0 | 0% |
| `attach_file` | 8 | 8 | 0 | 100% |
| `merge_base_into_branch` | 8 | 0 | 0 | 0% |
| `create_root_issue` | 7 | 0 | 0 | 0% |
| `sync_branch` | 7 | 1 | 0 | 14.3% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly` | 2 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |
| `search_code` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 1,403 | 65.4% |
| `edit` | 300 | 14% |
| `search` | 241 | 11.2% |
| `open` | 113 | 5.3% |
| `verify` | 87 | 4.1% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 58 | 79.5% |
| `environment` | 5 | 6.8% |
| `pipeline-setup` | 3 | 4.1% |
| `visual-design` | 3 | 4.1% |
| `web-search` | 2 | 2.7% |
| `invariant-shape` | 1 | 1.4% |
| `vector-design` | 1 | 1.4% |

## Last 30 days

94 sessions.

**Ran to an end without a report:** 29 of 92 sessions whose last run the core recorded as `completed` — 31.5%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**221,300,224 tokens** over 113 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.6% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,093,290 | 3,261,835 | 14,247,195 | 39,466,498 | 221,300,224 |
| messages per session | 111 | 241 | 630 | 630 | 12,031 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 32 | 34% |
| `reviewer` | 31 | 33% |
| `atomaton` | 29 | 30.9% |
| `architect` | 1 | 1.1% |
| `designer` | 1 | 1.1% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 2,144 | 88 | 63 | 4.1% |
| `read` | 1,320 | 20 | 0 | 1.5% |
| `edit` | 473 | 11 | 0 | 2.3% |
| `grep` | 325 | 3 | 0 | 0.9% |
| `fetch` | 243 | 31 | 0 | 12.8% |
| `write` | 240 | 2 | 0 | 0.8% |
| `get_issue` | 116 | 0 | 0 | 0% |
| `list` | 111 | 2 | 0 | 1.8% |
| `get_check_runs` | 109 | 5 | 0 | 4.6% |
| `get_pr` | 102 | 0 | 0 | 0% |
| `get_issue_comments` | 101 | 0 | 0 | 0% |
| `check_merge_readiness` | 85 | 0 | 0 | 0% |
| `commit_and_push` | 77 | 5 | 0 | 6.5% |
| `get_branch` | 74 | 0 | 0 | 0% |
| `load_skill` | 73 | 0 | 0 | 0% |
| `create_pr` | 63 | 17 | 0 | 27% |
| `get_pr_diff` | 59 | 0 | 0 | 0% |
| `get_pr_reviews` | 48 | 0 | 0 | 0% |
| `glob` | 42 | 0 | 0 | 0% |
| `merge_pr` | 35 | 2 | 0 | 5.7% |
| `update_pr` | 33 | 1 | 0 | 3% |
| `request_close_issue` | 31 | 0 | 0 | 0% |
| `list_pr_review_comments` | 30 | 0 | 0 | 0% |
| `create_sub_issue` | 29 | 1 | 0 | 3.4% |
| `list_prs` | 19 | 0 | 0 | 0% |
| `launch_sub_agent` | 17 | 0 | 0 | 0% |
| `search_issues` | 14 | 0 | 0 | 0% |
| `publish_draft` | 10 | 0 | 0 | 0% |
| `delegate` | 9 | 0 | 0 | 0% |
| `attach_file` | 8 | 8 | 0 | 100% |
| `merge_base_into_branch` | 8 | 0 | 0 | 0% |
| `create_root_issue` | 7 | 0 | 0 | 0% |
| `sync_branch` | 7 | 1 | 0 | 14.3% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly` | 2 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |
| `search_code` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 1,403 | 65.4% |
| `edit` | 300 | 14% |
| `search` | 241 | 11.2% |
| `open` | 113 | 5.3% |
| `verify` | 87 | 4.1% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 58 | 79.5% |
| `environment` | 5 | 6.8% |
| `pipeline-setup` | 3 | 4.1% |
| `visual-design` | 3 | 4.1% |
| `web-search` | 2 | 2.7% |
| `invariant-shape` | 1 | 1.4% |
| `vector-design` | 1 | 1.4% |

## Last year

94 sessions.

**Ran to an end without a report:** 29 of 92 sessions whose last run the core recorded as `completed` — 31.5%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

**221,300,224 tokens** over 113 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.6% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,093,290 | 3,261,835 | 14,247,195 | 39,466,498 | 221,300,224 |
| messages per session | 111 | 241 | 630 | 630 | 12,031 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 32 | 34% |
| `reviewer` | 31 | 33% |
| `atomaton` | 29 | 30.9% |
| `architect` | 1 | 1.1% |
| `designer` | 1 | 1.1% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 2,144 | 88 | 63 | 4.1% |
| `read` | 1,320 | 20 | 0 | 1.5% |
| `edit` | 473 | 11 | 0 | 2.3% |
| `grep` | 325 | 3 | 0 | 0.9% |
| `fetch` | 243 | 31 | 0 | 12.8% |
| `write` | 240 | 2 | 0 | 0.8% |
| `get_issue` | 116 | 0 | 0 | 0% |
| `list` | 111 | 2 | 0 | 1.8% |
| `get_check_runs` | 109 | 5 | 0 | 4.6% |
| `get_pr` | 102 | 0 | 0 | 0% |
| `get_issue_comments` | 101 | 0 | 0 | 0% |
| `check_merge_readiness` | 85 | 0 | 0 | 0% |
| `commit_and_push` | 77 | 5 | 0 | 6.5% |
| `get_branch` | 74 | 0 | 0 | 0% |
| `load_skill` | 73 | 0 | 0 | 0% |
| `create_pr` | 63 | 17 | 0 | 27% |
| `get_pr_diff` | 59 | 0 | 0 | 0% |
| `get_pr_reviews` | 48 | 0 | 0 | 0% |
| `glob` | 42 | 0 | 0 | 0% |
| `merge_pr` | 35 | 2 | 0 | 5.7% |
| `update_pr` | 33 | 1 | 0 | 3% |
| `request_close_issue` | 31 | 0 | 0 | 0% |
| `list_pr_review_comments` | 30 | 0 | 0 | 0% |
| `create_sub_issue` | 29 | 1 | 0 | 3.4% |
| `list_prs` | 19 | 0 | 0 | 0% |
| `launch_sub_agent` | 17 | 0 | 0 | 0% |
| `search_issues` | 14 | 0 | 0 | 0% |
| `publish_draft` | 10 | 0 | 0 | 0% |
| `delegate` | 9 | 0 | 0 | 0% |
| `attach_file` | 8 | 8 | 0 | 100% |
| `merge_base_into_branch` | 8 | 0 | 0 | 0% |
| `create_root_issue` | 7 | 0 | 0 | 0% |
| `sync_branch` | 7 | 1 | 0 | 14.3% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly` | 2 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |
| `search_code` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 1,403 | 65.4% |
| `edit` | 300 | 14% |
| `search` | 241 | 11.2% |
| `open` | 113 | 5.3% |
| `verify` | 87 | 4.1% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 58 | 79.5% |
| `environment` | 5 | 6.8% |
| `pipeline-setup` | 3 | 4.1% |
| `visual-design` | 3 | 4.1% |
| `web-search` | 2 | 2.7% |
| `invariant-shape` | 1 | 1.4% |
| `vector-design` | 1 | 1.4% |

## All time

97 sessions.

**Ran to an end without a report:** 29 of 92 sessions whose last run the core recorded as `completed` — 31.5%. These are not runs that gave up: nothing stopped them, they simply ended without writing a closing line, so the work is in a saved session and nowhere a person or the next agent reads.

Neither figure covers 3 sessions with no run record at all — without one, neither question can be asked. Everything from before atoma recorded its runs is in there.

**221,300,224 tokens** over 113 runs that reported them, **99.2% of it prompt** — what the agents were made to read, not what they wrote. Anything spent on making runs cheaper belongs on that side. No money here, deliberately: of the four providers only one reports a cost, and a price table goes quietly stale and then prints confident wrong numbers.

**93.6% of that prompt was served from cache**, over the runs whose provider reported it. A cached prompt token costs a fraction of a fresh one, so this is most of what separates the counts above from the bill — and it is the figure that moves when what gets resent changes.

| | p50 | p90 | p99 | max | total |
| --- | ---: | ---: | ---: | ---: | ---: |
| tokens per run | 1,093,290 | 3,261,835 | 14,247,195 | 39,466,498 | 221,300,224 |
| messages per session | 107 | 241 | 630 | 630 | 12,040 |

| agent | sessions | share |
| --- | ---: | ---: |
| `engineer` | 35 | 36.1% |
| `reviewer` | 31 | 32% |
| `atomaton` | 29 | 29.9% |
| `architect` | 1 | 1% |
| `designer` | 1 | 1% |

**Refused** is the machinery saying no — a denylist, an allowlist, a hook. A guard working is not a tool breaking, and a reader cannot act on the two the same way, so they are counted apart. **Failed** is everything else that came back as an error, by string match, so it is an estimate.

| tool | calls | failed | refused | failure rate |
| --- | ---: | ---: | ---: | ---: |
| `bash` | 2,144 | 88 | 63 | 4.1% |
| `read` | 1,320 | 20 | 0 | 1.5% |
| `edit` | 473 | 11 | 0 | 2.3% |
| `grep` | 325 | 3 | 0 | 0.9% |
| `fetch` | 243 | 31 | 0 | 12.8% |
| `write` | 240 | 2 | 0 | 0.8% |
| `get_issue` | 116 | 0 | 0 | 0% |
| `list` | 111 | 2 | 0 | 1.8% |
| `get_check_runs` | 109 | 5 | 0 | 4.6% |
| `get_pr` | 102 | 0 | 0 | 0% |
| `get_issue_comments` | 101 | 0 | 0 | 0% |
| `check_merge_readiness` | 85 | 0 | 0 | 0% |
| `commit_and_push` | 77 | 5 | 0 | 6.5% |
| `get_branch` | 74 | 0 | 0 | 0% |
| `load_skill` | 73 | 0 | 0 | 0% |
| `create_pr` | 63 | 17 | 0 | 27% |
| `get_pr_diff` | 59 | 0 | 0 | 0% |
| `get_pr_reviews` | 48 | 0 | 0 | 0% |
| `glob` | 42 | 0 | 0 | 0% |
| `merge_pr` | 35 | 2 | 0 | 5.7% |
| `update_pr` | 33 | 1 | 0 | 3% |
| `request_close_issue` | 31 | 0 | 0 | 0% |
| `list_pr_review_comments` | 30 | 0 | 0 | 0% |
| `create_sub_issue` | 29 | 1 | 0 | 3.4% |
| `list_prs` | 19 | 0 | 0 | 0% |
| `launch_sub_agent` | 17 | 0 | 0 | 0% |
| `search_issues` | 14 | 0 | 0 | 0% |
| `publish_draft` | 10 | 0 | 0 | 0% |
| `delegate` | 9 | 0 | 0 | 0% |
| `attach_file` | 8 | 8 | 0 | 100% |
| `merge_base_into_branch` | 8 | 0 | 0 | 0% |
| `create_root_issue` | 7 | 0 | 0 | 0% |
| `sync_branch` | 7 | 1 | 0 | 14.3% |
| `delegate_large` | 2 | 0 | 0 | 0% |
| `delegate_readonly` | 2 | 0 | 0 | 0% |
| `list_issues` | 2 | 0 | 0 | 0% |
| `open_base_edit_pr` | 2 | 1 | 0 | 50% |
| `search_code` | 2 | 0 | 0 | 0% |
| `delegate_readonly_large` | 1 | 0 | 0 | 0% |

What the agents do when they reach for a shell. `search` without a matching `open` is the shape that produced this project's most expensive runs; `edit` against `verify` is the shape that turned out not to occur at all.

| act | calls | share |
| --- | ---: | ---: |
| `other` | 1,403 | 65.4% |
| `edit` | 300 | 14% |
| `search` | 241 | 11.2% |
| `open` | 113 | 5.3% |
| `verify` | 87 | 4.1% |

| skill | loads | share |
| --- | ---: | ---: |
| `japanese` | 58 | 79.5% |
| `environment` | 5 | 6.8% |
| `pipeline-setup` | 3 | 4.1% |
| `visual-design` | 3 | 4.1% |
| `web-search` | 2 | 2.7% |
| `invariant-shape` | 1 | 1.4% |
| `vector-design` | 1 | 1.4% |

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
