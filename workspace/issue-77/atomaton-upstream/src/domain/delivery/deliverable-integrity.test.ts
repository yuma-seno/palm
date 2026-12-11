/**
 * deliverable-integrity.test.ts — the rules that decide whether a `.github/atomaton/`
 * can start a run.
 *
 * Every case here is a name that resolves to nothing, or a setting that would be
 * read as absent. That is the shape of the whole class: none of it fails loudly on
 * its own, which is why it needed a check.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { readConfigDeclaration, type ConfigDeclaration } from "./declared-config.ts";
import {
  DEPLOYED_CONFIG_DECLARATION,
  configDeclaration,
  configProblems,
  knownConfigKeys,
} from "./deliverable-integrity.ts";
import { DEFAULT_CD_WORKFLOW, DEFAULT_CI_WORKFLOW } from "./shipped-workflows.ts";

/**
 * The shipped configuration, near enough: consistent, and the baseline for each case.
 *
 * Grouped the way `config.yaml` groups it — by who consumes the value — so a case
 * that replaces one section replaces everything that section decides, and nothing
 * else.
 */
const SOUND = {
  base_branch: "",
  environment: { setup_commands: [] },
  checks: { jobs: [] },
  deploy: { on_merge: [], on_tag: [], on_demand: [] },
  merge: { policy: "auto" },
  chain: { labels: { in_progress: "atomaton/in-progress" } },
  agents: { on_config_finding: "engineer", on_agent_issue: "atomaton" },
  tools: { secrets: [] },
};

const facts = (config: unknown, declaration?: ConfigDeclaration) => ({
  config,
  agentNames: ["engineer", "atomaton", "reviewer"],
  workflowFiles: [DEFAULT_CI_WORKFLOW, DEFAULT_CD_WORKFLOW, "atomaton-runner.yml"],
  ...(declaration === undefined ? {} : { declaration }),
});

const problemsFor = (config: unknown, declaration?: ConfigDeclaration) => configProblems(facts(config, declaration));

describe("a sound deliverable", () => {
  test("reports nothing", () => {
    expect(problemsFor(SOUND)).toEqual([]);
  });

  // The shipped file sets almost nothing. Absent is not the same as invalid, and a
  // check that could not tell them apart would fail every fresh adoption.
  //
  // `agents` is the exception, and it is the one section that is required: a
  // workflow reacting to a condition has no thread to read a name from, so an
  // absent key is a run for nobody. Everything else may be absent.
  test("an almost-empty config is sound apart from the required agents section", () => {
    const problems = problemsFor({});
    expect(problems).toHaveLength(2);
    expect(problems[0]).toContain("`agents.on_config_finding`");
    expect(problems[1]).toContain("`agents.on_agent_issue`");
  });
});

describe("keys nothing reads", () => {
  test("a misspelled top-level key is reported", () => {
    const problems = problemsFor({ ...SOUND, enviroment: { setup_commands: ["bun install"] } });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("`enviroment`");
  });

  // The nested form is exactly as silent and rather more likely: the reader asks
  // for `checks.jobs`, finds nothing, and runs no commands.
  test("a misspelled nested key is reported with its path", () => {
    const problems = problemsFor({ ...SOUND, checks: { jobs: [{ name: "x", command: ["bun test"] }] } });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("unknown key");
  });

  // `chain.labels` has an index signature: a project may name labels of its own, and
  // those are not typos.
  test("a project's own label name is legal", () => {
    expect(problemsFor({ ...SOUND, chain: { labels: { in_progress: "wip", needs_design: "design" } } })).toEqual([]);
  });

  /**
   * The one level the schema deliberately stops naming keys at.
   *
   * `tools.servers.<name>` is handed to the core verbatim — this is where
   * `tools/tools.yaml` went — so what may be inside one is the core's vocabulary
   * and not this project's: `url` and `headers` for a remote server, and whatever a
   * later release adds. Reporting those as typos is the opposite failure to the one
   * this module exists for, and the only one of the two an adopter cannot work
   * around: a setting the core accepts, held out of the repository by a check.
   */
  test("a key inside a server entry is the core's to recognise, not this module's", () => {
    const problems = problemsFor({
      ...SOUND,
      tools: {
        secrets: [],
        servers: {
          search: {
            url: "https://example.invalid/mcp",
            headers: { Authorization: "Bearer x" },
            settings: { reranker_model: "onnx-community/bge-reranker-v2-m3-ONNX" },
          },
        },
      },
    });
    expect(problems).toEqual([]);
  });

  test("a config that is not a mapping is reported once", () => {
    expect(problemsFor([])).toHaveLength(1);
    expect(problemsFor("x")).toHaveLength(1);
  });
});

/**
 * A list and `your_workflow` are alternatives, and the structure says so by
 * putting them side by side. The check says it again in a sentence, because "both
 * are set" is otherwise a precedence puzzle: one of the two is being ignored, and
 * nothing anywhere says which.
 */
describe("the lists, and exactly one of them", () => {
  test("declaring both is reported, in either section", () => {
    for (const [section, arm] of [["checks", "jobs"], ["deploy", "on_tag"]] as const) {
      const problems = problemsFor({ ...SOUND, [section]: { [arm]: [], your_workflow: DEFAULT_CI_WORKFLOW } });
      expect(problems, section).toHaveLength(1);
      expect(problems[0], section).toContain(`\`${section}\``);
    }
  });

  /**
   * `deploy` has three lists. One sentence naming every one that is set, not three
   * sentences saying the same thing about a section with one `your_workflow`.
   */
  test("several lists beside one your_workflow is one problem naming them all", () => {
    const problems = problemsFor({
      ...SOUND,
      deploy: { on_merge: [], on_tag: [], your_workflow: DEFAULT_CD_WORKFLOW },
    });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("`on_merge`");
    expect(problems[0]).toContain("`on_tag`");
  });

  test("either arm on its own is sound", () => {
    expect(problemsFor({ ...SOUND, checks: { your_workflow: DEFAULT_CI_WORKFLOW } })).toEqual([]);
    expect(problemsFor({ ...SOUND, deploy: { your_workflow: DEFAULT_CD_WORKFLOW } })).toEqual([]);
  });
});

/**
 * The resolvers this module runs are the ones that already run — just later. Each
 * case here is a configuration that resolves to "nothing configured" today, at
 * merge, deploy or credential-handout time, with nothing said at pull-request time.
 */
describe("the resolvers, run early", () => {

  test("a malformed merge gate is reported", () => {
    expect(
      problemsFor({ ...SOUND, merge: { gates: [{ reason: "r", when: { title_match: "^x" } }] } }).length,
    ).toBeGreaterThan(0);
  });

  test("a malformed deployment is reported", () => {
    expect(problemsFor({ ...SOUND, deploy: { on_merge: [{ name: "Prod" }] } }).length).toBeGreaterThan(0);
  });

  /**
   * The key that only exists in one list. `tags:` on a merge deployment is a
   * deployment that never happens, and this is where a pull request writing one
   * finds out.
   */
  test("a key in the wrong deploy list is reported", () => {
    const problems = problemsFor({ ...SOUND, deploy: { on_merge: [{ name: "p", commands: ["a"], tags: ["v*"] }] } });
    expect(problems[0]).toContain("unknown key");
  });

  // A declared credential that collides with one the run needs for itself would
  // replace it. Today that fails the run; here it fails the pull request.
  //
  // The declaration sits at a different depth in each place: `tools.secrets` is the
  // agent's own list, and a check or a deployment names its own on the entry that
  // uses them.
  test("a reserved credential name is reported wherever it is declared", () => {
    for (const [what, declaration] of [
      ["tools", { tools: { secrets: ["GH_TOKEN"] } }],
      ["deploy", { deploy: { on_merge: [{ name: "p", commands: ["a"], secrets: ["GH_TOKEN"] }] } }],
      [
        "checks",
        { checks: { jobs: [{ name: "c", commands: ["a"], secrets: ["ATOMATON_MACHINERY_ROOT"] }] } },
      ],
    ] as const) {
      const problems = problemsFor({ ...SOUND, ...declaration });
      expect(problems.length, what).toBeGreaterThan(0);
    }
  });
});

describe("names that have to resolve to a file", () => {
  /**
   * `auto_triggers` was removed because nothing read it: the one consumer went when
   * opening a pull request stopped starting anyone by itself, and the single shipped
   * entry named a condition this project handles by parsing the comment body.
   *
   * An adopter's config may still carry it, and silence would be the wrong answer --
   * they wrote a setting believing it did something. The unknown-key rule already
   * says so, and this pins that it keeps saying so for this key in particular.
   */
  test("a config still carrying auto_triggers is told nothing reads it", () => {
    const problems = problemsFor({
      ...SOUND,
      auto_triggers: [{ event: "pull_request.opened", agent: "reviewer" }],
    });
    expect(problems.join(" ")).toContain("auto_triggers");
    expect(problems.join(" ")).toContain("not a setting Atomaton reads");
  });

  // The key an adopter is most likely to still have: it configured a per-agent
  // iteration budget, and nothing has read it since a run stopped being bounded by
  // turns. `agents` is a real section now, so the misspelled inner key is what is
  // reported rather than the section itself.
  test("a per-agent iteration budget is reported as a key nothing reads", () => {
    const problems = problemsFor({
      ...SOUND,
      agents: { on_config_finding: "engineer", on_agent_issue: "atomaton", engineer: { max_iterations: 200 } },
    });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("`agents.engineer`");
  });

  // Required, and the reason is the whole point of the section: a default would be
  // this file naming an agent, which is the hardcoding `agents` exists to remove.
  test("a missing required agent key is reported", () => {
    const problems = problemsFor({ ...SOUND, agents: {} });
    expect(problems).toHaveLength(2);
    expect(problems[0]).toContain("`agents.on_config_finding`");
    expect(problems[0]).toContain("required");
    expect(problems[1]).toContain("`agents.on_agent_issue`");
    expect(problems[1], "and names the value that starts nobody").toContain("`off`");
  });

  // The one key in this section with an off switch, and the reason it has one: an
  // issue the machinery filed is a report nobody asked to be acted on, so a project
  // may mean "file it and start nobody". A name is still a name, and `off` is not one.
  test("`on_agent_issue` accepts `off`", () => {
    expect(
      problemsFor({ ...SOUND, agents: { on_config_finding: "engineer", on_agent_issue: "off" } }),
      "off is a decision, not a missing name",
    ).toEqual([]);
  });

  // And a value that is neither is reported rather than quietly read as `off`, which
  // is what the runtime does with it: an issue filed and nobody told why no run came.
  test("`on_agent_issue` naming neither an agent nor `off` is reported", () => {
    const problems = problemsFor({
      ...SOUND,
      agents: { on_config_finding: "engineer", on_agent_issue: "start_issue" },
    });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("`agents.on_agent_issue`");
    expect(problems[0]).toContain("agent-definitions/start_issue.md");
    expect(problems[0], "and names the edit that starts nobody").toContain("`off`");
  });

  // A name that resolves to no definition is the same failure one step later, and
  // it would surface on a workflow reacting to a condition -- the one place nobody
  // is watching.
  test("a required agent key naming no definition is reported", () => {
    const problems = problemsFor({ ...SOUND, agents: { on_config_finding: "nobody", on_agent_issue: "atomaton" } });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("agent-definitions/nobody.md");
  });

  // Without definitions there is nothing to resolve against, and reporting every
  // name as missing would bury the one problem that matters.
  test("no agent definitions at all is one problem, not one per name", () => {
    const problems = configProblems({ ...facts(SOUND), agentNames: [] });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("agent-definitions");
  });

  /**
   * `update.on_new_release` and the agent it names, which is the only requirement in
   * this file that is conditional.
   *
   * The reader answers an unrecognised value with the default, so a typo is not a
   * broken run -- it is the notice-only behaviour the project did not ask for, in
   * silence. That is the failure these rules exist to turn into a sentence.
   */
  test("a mode that is not one of the three is reported", () => {
    const problems = problemsFor({ ...SOUND, update: { on_new_release: "pr_agent" } });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("`update.on_new_release`");
    expect(problems[0], "and says what a mode can be").toContain("`pr-agent`");
  });

  test("`pr-agent` with no agent named is reported against both keys", () => {
    const problems = problemsFor({ ...SOUND, update: { on_new_release: "pr-agent" } });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("`update.on_new_release`");
    expect(problems[0], "either key is the edit that fixes it").toContain("`agents.on_update_conflict`");
  });

  test("`pr-agent` naming an agent with no definition is reported", () => {
    const problems = problemsFor({
      ...SOUND,
      update: { on_new_release: "pr-agent" },
      agents: { on_config_finding: "engineer", on_agent_issue: "atomaton", on_update_conflict: "nobody" },
    });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("agent-definitions/nobody.md");
  });

  // `pr` starts a run, and starts nobody: the name is needed by the mode that starts
  // an agent, and required by nothing else.
  test("`pr` needs no agent", () => {
    expect(problemsFor({ ...SOUND, update: { on_new_release: "pr" } })).toEqual([]);
  });

  // The scope is the same silence in its own place: the reader answers a value it does
  // not recognise with `all`, so a project that meant `marked` would be told about
  // every release and never learn that its own setting was not read.
  test("a detection scope that is not one of the two is reported", () => {
    const problems = problemsFor({ ...SOUND, update: { detection_scope: "important" } });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("`update.detection_scope`");
    expect(problems[0], "and says what a scope can be").toContain("`marked`");
  });

  test("both scopes are sound, and so is naming neither", () => {
    expect(problemsFor({ ...SOUND, update: { detection_scope: "marked" } })).toEqual([]);
    expect(problemsFor({ ...SOUND, update: { detection_scope: "all" } })).toEqual([]);
    expect(problemsFor({ ...SOUND, update: {} })).toEqual([]);
  });

  // Checked with the mode off as well: the name is read the moment somebody turns the
  // mode on, and a name that resolves to nothing is the same failure then.
  test("an agent named for a mode that is off is still checked", () => {
    const problems = problemsFor({
      ...SOUND,
      agents: { on_config_finding: "engineer", on_agent_issue: "atomaton", on_update_conflict: "nobody" },
    });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("`agents.on_update_conflict`");
  });
});

/**
 * `merge.policy` is the same silence as an unknown mode, landing on the other side:
 * the reader answers a value it does not recognise with `manual`, so a project that
 * meant `auto` would have every delivery merge stop for a person and no sentence
 * anywhere saying why.
 */
describe("merge.policy", () => {
  test("a policy that is not one of the two is reported", () => {
    const problems = problemsFor({ ...SOUND, merge: { policy: "Manual" } });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("`merge.policy`");
    expect(problems[0], "and says what a policy can be").toContain("`manual`");
  });

  test("both policies are sound, and so is naming neither", () => {
    expect(problemsFor({ ...SOUND, merge: { policy: "auto" } })).toEqual([]);
    expect(problemsFor({ ...SOUND, merge: { policy: "manual" } })).toEqual([]);
    expect(problemsFor({ ...SOUND, merge: {} })).toEqual([]);
  });
});

describe("the workflows a dispatch names", () => {
  test("a configured workflow that is not a file is reported", () => {
    const problems = problemsFor({ ...SOUND, checks: { your_workflow: "ci.yml" } });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("ci.yml");
  });

  test("the shipped defaults are what an unset value resolves to", () => {
    const problems = configProblems({ ...facts(SOUND), workflowFiles: ["atomaton-runner.yml"] });
    expect(problems).toHaveLength(2);
    expect(problems.join(" ")).toContain(DEFAULT_CI_WORKFLOW);
    expect(problems.join(" ")).toContain(DEFAULT_CD_WORKFLOW);
  });

  // A repository whose workflows were not listed — because this ran somewhere the
  // directory does not exist — must not report both defaults as missing.
  test("an unreadable workflow directory checks nothing", () => {
    expect(configProblems({ ...facts(SOUND), workflowFiles: [] })).toEqual([]);
  });
});

describe("labels", () => {
  test("an empty label is reported", () => {
    for (const value of ["", "   ", 3, null]) {
      const problems = problemsFor({ ...SOUND, chain: { labels: { in_progress: value } } });
      expect(problems, String(value)).toHaveLength(1);
      expect(problems[0], String(value)).toContain("chain.labels.in_progress");
    }
  });
});

describe("knownConfigKeys", () => {
  // The projection `config-contract.test.ts` compares against the interface. Held
  // here too, because a shape change there would otherwise be diagnosed as a
  // mismatch with the type rather than as a change to this function.
  test("renders a wildcard level as `*` and descends through it", () => {
    const keys = knownConfigKeys();
    expect(keys).toContain("chain.labels.*");
    expect(keys).toContain("chain.labels.in_progress");
    expect(keys).toContain("checks.jobs");
    expect(keys).toEqual([...keys].sort());
  });

  // A server entry is two wildcard levels and no names at all: the name of the
  // server is this project's, everything inside it is the core's. An enumeration
  // here would be one program guessing at another's vocabulary, and going stale
  // every time that other program ships a key.
  test("a server entry's interior is a wildcard, not an enumeration", () => {
    const keys = knownConfigKeys();
    expect(keys).toContain("tools.servers.*.*");
    expect(keys.filter((key) => key.startsWith("tools.servers.*.") && key !== "tools.servers.*.*")).toEqual([]);
  });
});

/**
 * The rules are the DECLARATION's, not this file's.
 *
 * `validate-deliverable.ts` judges a pull request's tree by the release that tree says
 * it is. An update pull request carries a release newer than the validator on the
 * default branch, and before this the older validator called every key the newer
 * release had added a typo — so the update could never get the check its own merge
 * required (#1150, which sat red for a whole release window and was merged with the
 * `patrol` block deleted as the workaround).
 *
 * The cases below are that failure and the line it must not cross: the same tree, judged
 * by a declaration that has the key, passes; with a typo or an illegal value it still
 * fails. Nothing here needs the newer release to exist — the declaration is the data a
 * release ships, and these are written by hand the way one would be.
 */
describe("a tree judged by another release's declaration", () => {
  /** The deployed rules with one top-level key taken out: a release before `patrol`. */
  function withoutPatrol(): ConfigDeclaration {
    const { patrol: _removed, ...children } = DEPLOYED_CONFIG_DECLARATION.schema.children ?? {};
    return { ...DEPLOYED_CONFIG_DECLARATION, schema: { children } };
  }

  /** A release that declares one key more than this one does, and one more job key. */
  function newerRelease(): ConfigDeclaration {
    return {
      ...DEPLOYED_CONFIG_DECLARATION,
      version: "v99.0.0",
      schema: {
        children: { ...DEPLOYED_CONFIG_DECLARATION.schema.children, future_setting: null },
      },
      entryKeys: {
        ...DEPLOYED_CONFIG_DECLARATION.entryKeys,
        checks: [...DEPLOYED_CONFIG_DECLARATION.entryKeys.checks, "timeout"],
      },
    };
  }

  // The exact shape of #1150: a key a newer release reads, written in that release's
  // tree, judged by the release before it.
  test("an older declaration reports the newer release's key as a typo", () => {
    const problems = problemsFor({ ...SOUND, patrol: { mode: "off" } }, withoutPatrol());
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("`patrol`");
    expect(problems[0]).toContain("not a setting Atomaton reads");
  });

  test("the declaration that has the key judges the same tree consistent", () => {
    expect(problemsFor({ ...SOUND, patrol: { mode: "off" } }, configDeclaration())).toEqual([]);
    expect(problemsFor({ ...SOUND, future_setting: true }, newerRelease())).toEqual([]);
  });

  // And the line: driving the judgement from data must not turn it into a rubber stamp.
  test("a misspelt key still fails under the newer declaration", () => {
    const problems = problemsFor({ ...SOUND, futre_setting: true }, newerRelease());
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("`futre_setting`");
  });

  test("a value the newer declaration does not carry still fails", () => {
    const problems = problemsFor({ ...SOUND, patrol: { mode: "disabled" } }, newerRelease());
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("`patrol.mode` is 'disabled', which is not a mode.");
  });

  // The vocabulary of an ENTRY is version data too: a key a newer release's job entries
  // accept is a key, and one that is not declared anywhere is a typo.
  test("an entry key is judged by the newer declaration's vocabulary", () => {
    const job = { name: "c", commands: ["bun test"], timeout: 10 };
    expect(problemsFor({ ...SOUND, checks: { jobs: [job] } }, newerRelease())).toEqual([]);
    expect(problemsFor({ ...SOUND, checks: { jobs: [{ ...job, comand: "x" }] } }, newerRelease()).length).toBeGreaterThan(
      0,
    );
  });
});

/**
 * The file a release ships and the rules this code judges by are the same rules.
 *
 * Two copies exist on purpose — a validator must be able to judge its own release with
 * nothing downloaded, and a validator of an older release has to read a newer one's
 * rules out of its asset — and they are both produced by `configDeclaration` at build
 * time. This holds the built artifact to that: if the shipped file ever stops describing
 * what the deployed validator would do with the same config, every update pull request
 * would be judged by rules nobody wrote.
 */
describe("the shipped declaration", () => {
  test("reads back as this code's own rules", () => {
    const shipped = readConfigDeclaration(
      JSON.parse(readFileSync("dist/.github/atomaton-runtime/config-declaration.json", "utf8")),
    );
    expect(shipped).not.toBeNull();
    const { version, ...rules } = shipped as ConfigDeclaration;
    expect(version).toBeTruthy();
    expect(rules).toEqual(DEPLOYED_CONFIG_DECLARATION);
  });

  // A declaration is data from outside this source tree when it arrives in an asset, so
  // every field is checked before it can steer anything.
  test("a document that is not one is refused rather than half-read", () => {
    for (const value of [null, [], {}, { version: "v1.0.0" }, { schema: {} }, "declaration"]) {
      expect(readConfigDeclaration(value), JSON.stringify(value)).toBeNull();
    }
  });
});
