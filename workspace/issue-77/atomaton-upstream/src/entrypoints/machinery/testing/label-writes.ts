/**
 * label-writes.ts — the label writes in a `gh` call log, in every shape this repository
 * writes them.
 *
 * Two writers, two roads. `applyTurnLabels` moves the turn labels through the REST issues
 * endpoints — `api --method POST .../issues/<n>/labels -f labels[]=<name>` and
 * `api --method DELETE .../issues/<n>/labels/<URL-encoded name>` (#1154) — while a
 * sub-issue launch still adds its own with `gh issue edit <n> --add-label`
 * (`dispatch-sub-agent.ts`). The fake `gh` applies what it saw to the state reads it
 * answers with, and the tests ask which labels a run put on and took off: the same
 * question about the same grammar, asked twice, so it is answered once, here.
 *
 * Only the shapes the machinery itself writes are read. This is not a model of the API:
 * `PUT .../labels` (which replaces every label on the node) is not one of them, and a
 * call this cannot read is a call no writer here makes.
 */
export interface LabelWrite {
  /** The node the write names, as the number the path or argv carries. */
  number: string;
  label: string;
  add: boolean;
}

/** `.../issues/<n>/labels`, and the `/<label>` a removal appends to it. */
const API_LABELS = /\/issues\/(\d+)\/labels(?:\/([^/?#]+))?/;

/** Every label write `call` is, in order: none, one, or several labels in one flag. */
export function labelWrites(call: readonly string[]): LabelWrite[] {
  if (call[0] === "issue" && call[1] === "edit") return issueEditWrites(call);
  if (call[0] === "api") return apiWrites(call);
  return [];
}

function issueEditWrites(call: readonly string[]): LabelWrite[] {
  const number = call[2];
  if (number === undefined || !/^\d+$/.test(number)) return [];
  const writes: LabelWrite[] = [];
  for (let at = 3; at < call.length; at += 1) {
    const flag = call[at];
    const add = flag === "--add-label" || flag === "-a";
    if (!add && flag !== "--remove-label" && flag !== "-r") continue;
    // `gh` takes a comma-separated list in one flag; the machinery writes one label.
    for (const label of (call[at + 1] ?? "").split(",")) {
      if (label.trim() !== "") writes.push({ number, label: label.trim(), add });
    }
  }
  return writes;
}

function apiWrites(call: readonly string[]): LabelWrite[] {
  const path = call.find((arg) => arg.includes("/issues/"));
  const at = path === undefined ? null : API_LABELS.exec(path);
  if (at === null) return [];
  const number = at[1] ?? "";

  // The label named in the path is the removal's: one label, URL-encoded because a label
  // name may carry a slash (`atomaton/in-progress`).
  const named = at[2];
  if (named !== undefined) return [{ number, label: decodeURIComponent(named), add: false }];

  // The rest is the addition's: the names travel in the body, one `-f` per label.
  const writes: LabelWrite[] = [];
  for (const arg of call) {
    const field = /^labels(?:\[\])?=(.*)$/.exec(arg);
    if (field === null) continue;
    for (const label of (field[1] ?? "").split(",")) {
      if (label.trim() !== "") writes.push({ number, label: label.trim(), add: true });
    }
  }
  return writes;
}

/** Every label `calls` put on, in the order they were put on. */
export function addedLabels(calls: readonly (readonly string[])[]): string[] {
  return calls.flatMap((call) =>
    labelWrites(call)
      .filter((write) => write.add)
      .map((write) => write.label),
  );
}

/** Every label `calls` took off, in the order they came off. */
export function removedLabels(calls: readonly (readonly string[])[]): string[] {
  return calls.flatMap((call) =>
    labelWrites(call)
      .filter((write) => !write.add)
      .map((write) => write.label),
  );
}

/** Whether `call` puts any label on a node — for the tests that assert on the order. */
export function isLabelAdd(call: readonly string[]): boolean {
  return labelWrites(call).some((write) => write.add);
}
