# The person-ward paths, and what each reads

The inventory #1070 asks for: every path that writes to a person, moves a turn
label, or hands the turn over — with the judgment's entry point, the sentence it
writes, and where the evidence for that sentence was read. The next inventory
starts from this list.

The principle it is checked against is the one #1057 states: the thread's state
alone is the truth, so every judgment and every sentence about the present is
derived from a thread read made at the moment of the act — `readThreadStanding`
(`src/domain/work/thread-standing.ts`) over `shapedThread`
(`src/domain/work/thread.ts`) — not from a snapshot taken earlier, a hand-local
view, or the caller's own word about what it just wrote.

A row says `AT THE ACT` when the read happens where the judgment is made, and
`FIXED (#1070)` where the path violated the principle and was repaired in the
same change as this document.

## The canonical read

| Path | Judgment entry | Evidence |
| --- | --- | --- |
| The thread as it stands | `readThreadStanding` — `src/domain/work/thread-standing.ts:142` | The comment walk (`shapedThread`) plus closure and checks, made when the judgment is asked; a failed read is a fact (`readable: false`), never an answer guessed at |
| Machinery-side wrapper | `threadStandingOn` — `src/entrypoints/machinery/lib/thread-standing.ts` | Makes the adapter reads at the call |

## Run-ending paths

| Path | Judgment entry | Sentence written | Evidence |
| --- | --- | --- | --- |
| Run result posted | `post-result-comment.ts` (`threadStandingOn` imported at :88) | The run's report and its ending | Thread standing read at the act; the run's own hold via `ownHold` |
| Turn-label move | `manage-turn-labels.ts` (:61) | The labels themselves | Standing read at the act; a closed target strips both labels (#352) |
| Ending reconciliation | `reconcile-run-ending.ts` (:183) | The handover notice (`handoverFailureNotice`, `src/domain/work/handover.ts:263`) | Standing read at the act; the notice names no step it cannot know |
| Cancelled run | `report-cancelled-run.ts` (:59) | Cancellation notice | Standing read at the act |
| Pre-claim failure | `report-pre-claim-failure.ts` (:89) | Failure notice | Standing read at the act |
| Checks expiry / wait | `expire-checks-wait.ts` (:113) | Wait and expiry notices | Standing read at the act, checks included |
| Handback of a kept ask | `src/domain/work/handback.ts` | The handback sentences | Standing taken as input; every caller passes one read at the act |

## Dispatch · validation · waiting paths

| Path | Judgment entry | Sentence written | Evidence |
| --- | --- | --- | --- |
| Agent dispatch | `dispatch-agent.ts` (:50) | The dispatch-failure notice | Standing read at the act |
| Validation entry | `validate-pull-request.ts` (:158) | Waiting / verdict notices | Standing read at the act |
| PR validation judgment | `src/domain/work/pr-validation.ts` | Verdict routing | Standing carried in `ValidationInput` |
| Dispatch adapter | `src/adapters/actions/dispatch.ts` (:52) | Dispatch outcome notices | Standing read at the dispatch |
| Closed-target refusals | `src/domain/work/closed-target.ts` (`dispatchFailedNotice`, `DispatchNoticeStanding`) | "was not started" vs "may have been started" (#1052) | The standing is read at the notice; a lost answer is not turned into "was not started" |
| A person's run request on a closed node | `guard-command-on-closed.ts:63` | `commandOnClosedNotice` | `readTargetState` at the act |
| A person's comment during a run | `guard-comment-during-run.ts` | The removal notice, naming whose turn it is | `commentWouldBeRemoved` (the shaping) at the act; run liveness from `stale-lock.ts` |
| Validation dispatch from a comment | `dispatch-pr-validation.ts:131` | `validationNotDispatchedNotice` on a refused branch | Head branch resolved at the act through the three gates |
| The turn claimed by a run | `claim-turn.ts` (`claimCommentBody`, `CLAIM_NOTICE` at :238, posted at :508) | "Atomaton: claimed this turn.", under `atomaton:took` and the dispatch marker | The claim IS the turn event: the body is written from the ask and run id this run holds, and the post is followed by a read-back race check (:511 onward) before the claim is trusted |
| Post-merge re-invocation | `dispatch-post-merge.ts:93` (`dispatchPostMergeAgent`) | The dispatch itself; no person-ward sentence | `decidePostMergeHandoff` at the act, from the parent's state read just above (`readTargetState`, :72) and the origin-agent tag — the same signals the merge-side judgement everywhere else reads |

## Person-notify · stop · close paths

| Path | Judgment entry | Sentence written | Evidence |
| --- | --- | --- | --- |
| Notify fallback | `src/adapters/github/notify.ts` (`resolveNotify`) | Who is mentioned | The thread's participants, read where the tag is read; recovery only, never policy |
| Notify limit | `notify-limit-reached.ts` (:67) | The limit notice | Standing read at the act |
| Stop request | `request-stop.ts` (:102) | The stop receipt | Standing read at the act |
| Stop on issue close | `stop-on-close.ts:113` | `stopOnCloseNotice`, `closedTheTreeNotice` | Work tree read at the act before anything is decided |
| Stop on pull-request close | `stop-on-pr-close.ts:125` | `stopOnPullRequestCloseNotice` | `openClaimStopState` at the act, re-read before the one retry |
| Close notice for a rejected pull request | `notify-pr-rejected.ts` (`notify-person` case) | `rejectionResumeSentence` — `src/domain/work/handoff.ts` | Issue state read at the act (`readTargetState`, :96); branch read at the act through `resolvePrHeadBranch` and mapped by what was measured — present / gone (`not-on-origin`) / unreadable — FIXED (#1070): the sentence used to assert "the branch still exists" from the origin-agent tag alone |
| Release notice | `notify-new-release.ts` | The release table | Versions and the dry run read at the act; not a thread judgment |
| Unattended pull requests, loop and stalled continuation | `src/domain/work/unattended-pull-request.ts`, `loop-continuation.ts`, `stalled-continuation.ts` | Prompt-side sentences only | No person-ward write of their own; their callers read the thread at the act (#1067–#1069) |

## What was found and fixed

One violation, in the close notice for a pull request closed without merging:
`notify-pr-rejected.ts` told a person "the branch the pull request came from
still exists" without reading the branch — the origin-agent tag was its only
evidence, and a deleted branch or an unreadable answer would have made the
sentence false. The branch is now read at the act through
`resolvePrHeadBranch`, and `rejectionResumeSentence`
(`src/domain/work/handoff.ts`) writes the confirmed and the unconfirmed resume
sentence from that read, so the notice says only what it measured.
