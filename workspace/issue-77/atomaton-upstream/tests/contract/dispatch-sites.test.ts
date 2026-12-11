/**
 * dispatch-sites.test.ts — nothing may start a workflow run behind the stand-ins.
 *
 * ## The failure this exists for
 *
 * One fact — **GitHub starts no workflow run for an event its own token triggered**
 * — is bridged by dispatching explicitly. `adapters/actions/dispatch-targets.ts` was written to
 * hold those bridges and to say why they exist. Its header said "All four" while the
 * module held five, and three more had been written elsewhere:
 *
 * - `scripts/dispatch-new-tags.ts` named `atomaton-deploy.yml` outright, so it did
 *   not know `deploy.your_workflow` existed;
 * - the runner's "Dispatch next agent" step and the validation workflow's
 *   "Dispatch the agent the result calls for" step each wrote their own
 *   `gh workflow run atomaton-runner.yml` in bash — bypassing `adapters/actions/dispatch.ts`,
 *   whose header says, of the closed-target guard it holds: *"a guard that each of
 *   them has to remember is one the fifth will not have. See #827."* Those two were
 *   the fifth and the sixth. Neither refused a closed target and neither wrote the
 *   ops-log dispatch entry.
 *
 * Every one of those was a correct-looking line of code. What made them wrong was
 * only visible from the whole set, and nothing could see the whole set — which is
 * what this test is: the place a seventh has to pass through.
 *
 * ## Why it reads calls now instead of text
 *
 * A test that matched `"workflow", "run"` answered "was this typed", not "does this
 * dispatch". `gh api …/actions/workflows/<file>/dispatches` starts the same run
 * without either word, and `const verb = "workflow"; gh(verb, "run", …)` splits
 * them. So this reads the call structure (`dispatch-scan.ts`) and the interface does
 * the rest: `dispatchWorkflow` takes a `DispatchableWorkflow` that only
 * `domain/delivery/shipped-workflows.ts` mints, and `adapters/github/gh.ts` refuses a
 * dispatch argv at the spawn, whatever produced it. There are three layers because
 * they answer different questions — `tsc` at the call site, a refusal at the process,
 * and this, at review time, on the whole tree.
 */
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { NAMERS, STAND_INS, scanSource, scanTree, type Rule } from "./dispatch-scan.ts";

/** Written this way for the reason `generated-workflows.test.ts` does: a literal newline in a source file here is a CRLF. */
const NEWLINE = String.fromCharCode(10);

/** The whole tree, parsed once: each test below holds one rule against it. */
const TREE = scanTree();
const breaks = (rule: Rule): string[] =>
  TREE.filter((finding) => finding.rule === rule).map((finding) => `${finding.file}:${finding.line} ${finding.because}`);

describe("the interface: who may write a dispatch", () => {
  /**
   * A dispatch is only sound where the stand-in knows which event it replaces, so
   * the set of modules that may call `dispatchWorkflow` is a decision. This is where
   * adding a fourth is agreed to: name it in `STAND_INS` in `dispatch-scan.ts` and in
   * the header of `dispatch-targets.ts`, or write the stand-in where the others are.
   */
  test("only the stand-ins call `dispatchWorkflow`", () => {
    expect(breaks("dispatch-caller"), "these dispatch from outside the stand-in modules").toEqual([]);
    expect(breaks("re-export"), "the dispatch interface may not be handed to another module").toEqual([]);
  });

  /** A name is declared once, where it is chosen, and reaches the call as a type. */
  test("no workflow name is written into a dispatch, or declared outside the places a name is chosen", () => {
    expect(breaks("dispatch-literal"), "these name the workflow where they dispatch it").toEqual([]);
    expect(breaks("name-declaration"), "these declare a dispatchable name outside the places a name is chosen").toEqual([]);
    expect(breaks("assertion"), "these assert the type instead of taking it from `dispatchableWorkflow`").toEqual([]);
  });

  /**
   * The remaining escape is the argv: a REST dispatch, or one assembled from parts.
   * `adapters/github/gh.ts` refuses both at the spawn, so this is the earlier answer —
   * a reviewer sees it rather than a run that stopped at 3am.
   */
  test("no `gh` call anywhere builds a workflow dispatch", () => {
    expect(breaks("dispatch-argv"), "these build their own dispatch instead of calling dispatchWorkflow").toEqual([]);
  });
});

describe("the workflows themselves", () => {
  /**
   * And the same for a workflow's own shell, which is where two of them hid. A step
   * that needs to start an agent calls `scripts/dispatch-agent.ts`; a step that needs
   * to start anything else has no business doing it from bash, where none of the
   * guards can reach.
   *
   * `dist/` is the build of every generated workflow, which is what ships; the copies
   * under `.github/workflows/` are the same files applied by a release. `release.yml`
   * is not generated and is not read here — `release.test.ts` holds it, and its
   * occurrences of `gh workflow run` are messages printed for a person.
   */
  test("no generated workflow starts a run from its own bash", () => {
    const dir = "dist/.github/workflows";
    // The step bodies, not the file: a `#` line saying why a run has no `--ref`
    // mentions the command without being one, and a test that cannot tell them apart
    // is one whose next fix is to stop explaining things in comments.
    const dispatchesFromBash = (yaml: string): boolean => {
      type Document = { jobs?: Record<string, { steps?: { run?: string }[] }> };
      const document = Bun.YAML.parse(yaml) as Document;
      return Object.values(document.jobs ?? {})
        .flatMap((job) => job.steps ?? [])
        .map((step) => step.run ?? "")
        .map((body) => body.split(NEWLINE).filter((line) => !line.trimStart().startsWith("#")).join(NEWLINE))
        .some(startsARun);
    };

    const withRawDispatch = readdirSync(dir)
      .filter((name) => name.endsWith(".yml"))
      .filter((name) => dispatchesFromBash(readFileSync(join(dir, name), "utf8")));

    expect(
      withRawDispatch,
      `these dispatch from bash, so nothing guards them: ${withRawDispatch.join(", ")}`,
    ).toEqual([]);
  });

  /**
   * The count that went stale. Every bridge the module exports has to appear in the
   * header that explains why bridges exist — so adding one without saying which
   * event it stands in for is a failing test rather than a comment that is quietly
   * wrong. The modules allowed to dispatch are named there too, so a reader looking
   * for "how does CI get started" is not left to find `validate-pull-request.ts` by
   * accident.
   */
  test("every bridge, and every module that may dispatch, is named in the header that explains them", () => {
    const source = readFileSync("src/adapters/actions/dispatch-targets.ts", "utf8");
    const header = source.slice(0, source.indexOf("*/"));
    const exported = [...source.matchAll(/export function (dispatch\w+)/g)].map((m) => m[1]);

    expect(exported.length, "this module is where the bridges live").toBeGreaterThan(1);
    const unexplained = exported.filter((name) => !header.includes(`\`${name}\``));
    expect(
      unexplained,
      `add these to the table in dispatch-targets.ts's header, with the event each replaces: ${unexplained.join(", ")}`,
    ).toEqual([]);
    // The ones that live next door, because each carries a guard the others do not.
    for (const elsewhere of ["`dispatchRunner`", "validate-pull-request.ts"]) {
      expect(header, `the header names ${elsewhere}, which dispatches too`).toContain(elsewhere);
    }
  });
});

/**
 * A shell body, read as words rather than as a regular expression: `gh \` + a line
 * continuation + `workflow run` is the same command, and a comment line has already
 * been dropped by the caller.
 */
function startsARun(bash: string): boolean {
  const words = bash.split(/[^A-Za-z0-9_./-]+/).filter(Boolean);
  const command = words.some(
    (word, index) => word === "gh" && words[index + 1] === "workflow" && words[index + 2] === "run",
  );
  const rest = words.some((word) => /(?:^|\/)actions\/workflows\/[^/]+\/dispatches$/.test(word));
  return command || rest;
}

/**
 * The rules, proved on sources that were written to break them.
 *
 * A scan nobody has seen refuse anything is a scan whose silence means nothing: the
 * shapes below are exactly the ones the old lexical test passed, and the last group
 * is the reads it would have had to be taught to allow.
 */
describe("the scan itself", () => {
  const GH = `import { gh, ghRead } from "../../adapters/github/gh.ts";`;

  const refused: { what: string; rule: Rule; source: string }[] = [
    {
      what: "the REST form of the same dispatch",
      rule: "dispatch-argv",
      source: `${GH}
gh("api", "--method", "POST", "repos/o/r/actions/workflows/atomaton-runner.yml/dispatches", "-f", "ref=main");`,
    },
    {
      what: "a verb held in a constant",
      rule: "dispatch-argv",
      source: `${GH}
const verb = "workflow";
gh(verb, "run", "atomaton-runner.yml");`,
    },
    {
      what: "an argv spread out of an array",
      rule: "dispatch-argv",
      source: `${GH}
gh(...["workflow", "run", "atomaton-runner.yml"]);`,
    },
    {
      what: "an argv spread out of an array it has to follow",
      rule: "dispatch-argv",
      source: `${GH}
const argv = ["workflow", "run", "atomaton-runner.yml"] as const;
gh(...argv);`,
    },
    {
      what: "a verb nothing can read, in the position `workflow` would be",
      rule: "dispatch-argv",
      source: `${GH}
const verb = process.argv[2] ?? "";
gh(verb, "run", "atomaton-runner.yml");`,
    },
    {
      what: "a dispatch called through a namespace import",
      rule: "dispatch-caller",
      source: `import * as machinery from "../../adapters/github/gh.ts";
import { RUNNER_WORKFLOW } from "../../domain/delivery/shipped-workflows.ts";
machinery.dispatchWorkflow("ctx", RUNNER_WORKFLOW);`,
    },
    {
      what: "a dispatch spelled as an element access",
      rule: "dispatch-caller",
      source: `import * as machinery from "../../adapters/github/gh.ts";
import { RUNNER_WORKFLOW } from "../../domain/delivery/shipped-workflows.ts";
machinery["dispatchWorkflow"]("ctx", RUNNER_WORKFLOW);`,
    },
    {
      what: "a dispatch called through a local alias",
      rule: "dispatch-caller",
      source: `import { dispatchWorkflow } from "../../adapters/github/gh.ts";
import { RUNNER_WORKFLOW } from "../../domain/delivery/shipped-workflows.ts";
const dispatch = dispatchWorkflow;
dispatch("ctx", RUNNER_WORKFLOW);`,
    },
    {
      what: "a dispatch with a flag in front of the subcommand",
      rule: "dispatch-argv",
      source: `${GH}
gh("--repo", "o/r", "workflow", "run", "atomaton-runner.yml");`,
    },
    {
      what: "a dispatch called from a module that is not a stand-in",
      rule: "dispatch-caller",
      source: `import { dispatchWorkflow } from "../../adapters/github/gh.ts";
import { SOME_WORKFLOW } from "../../domain/delivery/shipped-workflows.ts";
dispatchWorkflow("ctx", SOME_WORKFLOW);`,
    },
    {
      // The second name, which #938 added: a rule that named only `dispatchWorkflow`
      // would leave this call guarded by nothing.
      what: "a dispatch whose attempt an outsider reads the answer of",
      rule: "dispatch-caller",
      source: `import { dispatchWorkflowAttempt } from "../../adapters/github/gh.ts";
import { SOME_WORKFLOW } from "../../domain/delivery/shipped-workflows.ts";
dispatchWorkflowAttempt("ctx", SOME_WORKFLOW);`,
    },
    {
      what: "a dispatch that names its workflow inline",
      rule: "dispatch-literal",
      source: `import { dispatchWorkflow } from "../../adapters/github/gh.ts";
dispatchWorkflow("ctx", "atomaton-runner.yml");`,
    },
    {
      what: "a name declared dispatchable outside the places one is chosen",
      rule: "name-declaration",
      source: `import { dispatchableWorkflow } from "../../domain/delivery/shipped-workflows.ts";
const MINE = dispatchableWorkflow("my-deploy.yml");`,
    },
    {
      what: "the interface passed on by a re-export",
      rule: "re-export",
      source: `export { dispatchWorkflow } from "../../adapters/github/gh.ts";`,
    },
    {
      // The name a re-export rule written from memory would miss, and the review that
      // found the first gap did not have to be repeated to find this one (#938).
      what: "the attempt-reading half of the interface passed on by a re-export",
      rule: "re-export",
      source: `export { dispatchWorkflowAttempt } from "../../adapters/github/gh.ts";`,
    },
    {
      what: "the attempt-reading half passed on under another name",
      rule: "re-export",
      source: `export { dispatchWorkflowAttempt as dispatch } from "../../adapters/github/gh.ts";`,
    },
    {
      what: "the type asserted rather than obtained",
      rule: "assertion",
      source: `type DispatchableWorkflow = string;
const name = "my-deploy.yml" as DispatchableWorkflow;`,
    },
  ];

  for (const fixture of refused) {
    test(`refuses ${fixture.what}`, () => {
      const file = "src/adapters/example.ts";
      const findings = scanSource(file, fixture.source);
      expect(
        findings.map((finding) => finding.rule),
        `this source breaks ${fixture.rule}`,
      ).toContain(fixture.rule);
    });
  }

  test("reads the shapes that are not dispatches, so the rules do not refuse their own fixes", () => {
    const file = STAND_INS[0] as string;
    const findings = scanSource(
      file,
      `import { dispatchWorkflow, gh, ghAs, ghRead } from "../../adapters/github/gh.ts";
import { dispatchableWorkflow } from "../../domain/delivery/shipped-workflows.ts";
import { PR_VALIDATION_WORKFLOW } from "../../domain/delivery/shipped-workflows.ts";

// Reading a workflow is not starting one, and neither is asking for its runs.
ghRead("workflow", "view", PR_VALIDATION_WORKFLOW, "--yaml");
ghRead("api", \`repos/o/r/actions/workflows/\${PR_VALIDATION_WORKFLOW}/runs?per_page=100\`);
gh("run", "list", "--limit", "5");
ghAs("a-token", "api", "repos/o/r/issues/1/comments");
gh("issue", "comment", "1", "--body", "do not write \`gh workflow run\` here");

// The argv a helper returns is unreadable here and says nothing about a dispatch.
gh(...graphqlArgs("query", {}));

// And the two calls the stand-ins do make.
dispatchWorkflow("ctx", PR_VALIDATION_WORKFLOW, ["--repo", "o/r"]);
`,
    );
    expect(findings.map((finding) => `${finding.line} ${finding.because}`)).toEqual([]);
  });

  test("the allowlists name files that exist, so a rename cannot quietly stop a module being checked", () => {
    for (const path of [...STAND_INS, ...NAMERS]) {
      expect(readFileSync(path, "utf8").length, `${path} is named by the scan`).toBeGreaterThan(0);
    }
  });
});
