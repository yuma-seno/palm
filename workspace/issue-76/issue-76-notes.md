# Issue #76 — Dealer.tsx dead color tokens on atomaton/issue-46

## State after the first run (2026-12-11)

- Defect confirmed at the branch tip `aa7b5943be13d18c85310e47cc8ab0f88fe6930e`
  (the tip moved past the reported `8521703`; PR #70 merged in between — the
  defect part is untouched).
- `src/screens/Dealer.tsx` (blob `ae65f22a70d150f3562d35dcff562869cdf28c03`)
  uses `var(--ivory-64)` ×3, `var(--ivory-50)` ×10, `var(--brass)` ×5, and
  `rgba(242,237,223,0.16)` ×1 (board slot border). None are defined in the
  branch's `src/app.css`, which defines only `--bg-*`, `--fg`, `--fg-64`,
  `--fg-50`, `--acc`, `--acc-dim`, `--red`, `--ink`.
- Sweep of the whole branch src tree: every style-capable file was checked
  (all tsx, app.css, ui/design.ts) — via PR #75's diff for files it renamed
  (no old token appears in its post-image) and via raw fetch for the files it
  did not touch (`Dealer.tsx`, `ui/Felt.tsx`, `ui/InviteLink.tsx`,
  `ui/design.ts`, `table/OddsPanel.tsx`, `main.tsx`, `table/useBetDrag.ts`,
  `ui/share.ts`, `useDealer.ts`, `useRoom.ts`, `useSignIn.ts`). Only
  `Dealer.tsx` carries dead tokens.

## The fix (ready-made)

`/tmp/atomaton-workspace/fix/dealer-token-fix.patch` — unified diff against
`src/screens/Dealer.tsx` on `atomaton/issue-46`:

- `--ivory-64` → `--fg-64` (3)
- `--ivory-50` → `--fg-50` (10)
- `--brass` → `--acc` (5)
- `rgba(242,237,223,0.16)` → `rgba(241,241,239,0.16)` (matches `--fg`)

Verified: the patch applies cleanly (`patch -p1`, dry-run + real) onto a copy
of the exact branch blob and the result has zero old tokens. It was also
attached to the issue thread. Pure style-value substitution — typecheck/tests
unaffected (the issue's own note agrees).

## Why the run could not deliver it itself

#76 was filed as a ROOT issue ("Reported from #63 by reviewer"), so the
machinery checked this run out on `main`, where `src/screens/Dealer.tsx` does
not exist, and `commit_and_push` / `create_pr` resolve the run's branch and PR
base from the sub-issue link only — root issues cut from the configured base
(`main`). Nothing here can base work on `atomaton/issue-46` (git
fetch/checkout/push are shell-guarded away and no tool exposes them for a
non-run branch). Machinery gap filed separately.

## Plan for the next run once #76 is linked under #46

1. Confirm the parent link exists (get_issue 76 → parent #46).
2. Write the fixed `src/screens/Dealer.tsx` (the `fix/b` copy is byte-identical
   to what the patch produces) into the worktree at that path.
3. `commit_and_push` — it fetches `origin/atomaton/issue-46`, cuts
   `atomaton/issue-76-1` from it, and carries the worktree change; expect an
   add/add conflict on `Dealer.tsx` (branch side :2 = old file, ours :3 =
   fixed). Keep the fixed side, then `commit_and_push` with
   `resolved_paths: ["src/screens/Dealer.tsx"]`.
4. `create_pr` — base resolves to `atomaton/issue-46`; reviewer as usual.
5. Validation note for the PR: `/r/<code>/dealer` in landscape — room code,
   pot amount, BTN, bet amounts and 獲得 render in the accent white again;
   TAG / waiting / phase / blind / pot headings and error text are dimmed
   (fg-64 / fg-50).
