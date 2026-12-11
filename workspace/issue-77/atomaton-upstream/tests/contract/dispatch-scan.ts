/**
 * dispatch-scan.ts — the structural half of `dispatch-sites.test.ts`.
 *
 * Not a test itself: `bun test` runs `*.test.ts`, and this module is what the test
 * feeds synthetic sources to (to prove each rule refuses what it must) and then this
 * repository's own tree to (to prove nothing current does).
 *
 * ## Why the source is parsed rather than matched
 *
 * The rule is "a workflow run starts only through `dispatchWorkflow`", and the test
 * that held it read the text `"workflow", "run"` in every file under `src/`. A scan
 * for two words answers "was this typed", not "does this call dispatch": a REST call
 * to `.../actions/workflows/<file>/dispatches` starts the same run without either
 * word, and `const verb = "workflow"; gh(verb, "run", …)` splits them. Both are
 * call structures, so what is read here is the call structure.
 *
 * ## What it can and cannot see
 *
 * It resolves a call through the named import, a namespace import (`import * as gh`,
 * read as `ns.x` or `ns["x"]`) and a local alias (`const dispatch = dispatchWorkflow`),
 * and follows a value one to three hops through `const` declarations in the same file:
 * a literal, a template with no substitutions, an array (including spreads, `as const`
 * and conditional branches), and the argv of a call assembled from those. It does NOT
 * follow a value across functions or files, and it does not run anything, so an argv
 * built by a helper it cannot read is `undefined` here — reported only when the rest
 * of the argv is the dispatch shape (`?`, `"run"`).
 *
 * That is deliberate, and it is not the enforcement. `adapters/github/gh.ts` refuses
 * the argv at the spawn, whatever produced it, and `dispatchWorkflow` takes a
 * `DispatchableWorkflow` that only `domain/delivery/shipped-workflows.ts` can mint.
 * This scan is the review-time half: it says so before the code ships rather than
 * after a run stops.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";

/** Which interface invariant a finding breaks. Each is a test of its own. */
export type Rule =
  /** `dispatchWorkflow` called outside the stand-ins. */
  | "dispatch-caller"
  /** A workflow named inline instead of through its declaration. */
  | "dispatch-literal"
  /** `dispatchableWorkflow` called outside the places a name is chosen. */
  | "name-declaration"
  /** A `gh` argv that would start a workflow run. */
  | "dispatch-argv"
  /** The dispatch interface handed on to another module. */
  | "re-export"
  /** The type asserted rather than obtained. */
  | "assertion";

/** A place where a rule found what it refuses, phrased for the reviewer. */
export interface Finding {
  /** Repository-relative, POSIX separators — the path a reviewer opens. */
  file: string;
  line: number;
  rule: Rule;
  /** What is wrong, as the sentence the test prints. */
  because: string;
}

/**
 * The names that start a run, and so may only be called from the stand-ins.
 *
 * Two functions and not one: `dispatchWorkflow` answers "did it take" and
 * `dispatchWorkflowAttempt` also answers "and what did `gh` say", which is what the
 * retry in `dispatchRunner` classifies and quotes (#938). Naming only the first here
 * would have made the second a way around the rule this file exists to state.
 */
const DISPATCH_FUNCTIONS: readonly string[] = ["dispatchWorkflow", "dispatchWorkflowAttempt"];

/**
 * Every name that hands the dispatch interface on, and the one place it is listed.
 *
 * Both rules that name one of these read this list: the call rule above, and the
 * re-export rule below, where `export { dispatchWorkflowAttempt } from "…/gh.ts"` would
 * otherwise pass on a name this scan never resolves a call through. They were two lists
 * written out by hand, so the second one did not learn #938's new name on its own — a
 * reviewer did, and this is the list that keeps that from being a reviewer's job.
 */
const INTERFACE_NAMES: readonly string[] = [...DISPATCH_FUNCTIONS, "dispatchableWorkflow"];

/**
 * The modules that may call either dispatch function.
 *
 * The two stand-in modules and the validator: each is somewhere an agent's own
 * action has to stand in for an event GitHub did not deliver. A fourth is a decision
 * — a new stand-in belongs in `dispatch-targets.ts` — so adding one here is what a
 * reviewer is asked to agree with, not something a file can acquire by being written.
 */
export const STAND_INS: readonly string[] = [
  "src/adapters/actions/dispatch-targets.ts",
  "src/adapters/actions/dispatch.ts",
  "src/entrypoints/machinery/validate-pull-request.ts",
];

/**
 * The modules that may turn a string into a `DispatchableWorkflow`.
 *
 * Exactly the places a workflow name is CHOSEN: the shipped constants, a project's
 * `checks.your_workflow` / `deploy.your_workflow` as config.yaml is read, and the
 * runner's env seam. Everywhere else a name comes from one of those three already,
 * so a fourth caller is a name chosen without saying so.
 */
export const NAMERS: readonly string[] = [
  "src/domain/delivery/shipped-workflows.ts",
  "src/adapters/runner/config.ts",
  "src/adapters/actions/dispatch.ts",
];

/** `import { … } from "…/gh.ts"` — the module that holds the wrappers. */
const GH_MODULE = /(?:^|\/)gh\.ts$/;
/** `import { … } from "…/shipped-workflows.ts"` — the module that mints the type. */
const SHIPPED_MODULE = /(?:^|\/)shipped-workflows\.ts$/;

/**
 * The generic `gh` wrappers, and the leading arguments each takes before its argv.
 *
 * `ghAs` is first because it carries a token. Everything else is argparse-shaped:
 * position 0 is the verb. A wrapper added to `gh.ts` and not added here is not
 * invisible — the runtime refusal in `gh.ts` still holds — but it would not be
 * readable at review time, which is why the list is short and explicit.
 */
const GH_FAMILY: Readonly<Record<string, number>> = {
  gh: 0,
  ghAs: 1,
  ghRead: 0,
  ghBytes: 0,
  ghJson: 0,
  ghPaginated: 0,
  ghGraphql: 0,
  ghGraphqlRead: 0,
};

/** Every `.ts` under `src/`, excluding its own tests. */
export function sourceFiles(): string[] {
  return readdirSync("src", { recursive: true })
    .map(String)
    .map((name) => join("src", name).split("\\").join("/"))
    .filter((path) => path.endsWith(".ts") && !path.endsWith(".test.ts"));
}

/** Parse one file and say what it holds that the rules refuse. */
export function scanFile(file: string): Finding[] {
  return scanSource(file, readFileSync(file, "utf8"));
}

/** Every finding in this repository's own `src/`. */
export function scanTree(): Finding[] {
  return sourceFiles().flatMap(scanFile);
}

/**
 * The rules, over one source text.
 *
 * `file` is what the allowlists are read against, so a fixture passes the path it is
 * pretending to be.
 */
export function scanSource(file: string, text: string): Finding[] {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.ESNext, true, ts.ScriptKind.TS);
  const facts: Facts = {
    source,
    fromGh: new Map(),
    fromShipped: new Map(),
    namespaces: new Map(),
    constants: new Map(),
  };
  const findings: Finding[] = [];
  const report = (node: ts.Node, rule: Rule, because: string): void => {
    const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
    findings.push({ file, line: line + 1, rule, because });
  };

  for (const statement of source.statements) {
    readImport(statement, facts);
    readReExport(statement, report);
  }
  for (const statement of source.statements) {
    if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        if (ts.isIdentifier(declaration.name) && declaration.initializer) {
          facts.constants.set(declaration.name.text, declaration.initializer);
        }
      }
    }
  }

  walk(source, (node) => {
    if (ts.isAsExpression(node) || ts.isTypeAssertionExpression(node)) {
      const named = node.type.getText(source);
      if (named === "DispatchableWorkflow" && file !== "src/domain/delivery/shipped-workflows.ts") {
        report(
          node,
          "assertion",
          "asserts `DispatchableWorkflow` instead of taking the type from the one function that declares a name — " +
            "`dispatchableWorkflow` in `domain/delivery/shipped-workflows.ts`",
        );
      }
      return;
    }
    if (!ts.isCallExpression(node)) return;

    // A call names the function three ways and all three dispatch: the named import,
    // a property of a namespace import (`import * as machinery`), and a local alias
    // (`const dispatch = dispatchWorkflow`). Reading only the first is a rule with two
    // documented ways around it.
    const called = resolveCallee(node.expression, facts);
    if (called === undefined) return;

    if (called.from === "gh" && DISPATCH_FUNCTIONS.includes(called.name)) {
      if (!STAND_INS.includes(file)) {
        report(
          node,
          "dispatch-caller",
          "calls `" +
            called.name +
            "`, which only the stand-ins may: " +
            "`adapters/actions/dispatch-targets.ts`, `dispatch.ts` (an agent hand-off) and " +
            "`entrypoints/machinery/validate-pull-request.ts` (CI). A new stand-in belongs in dispatch-targets.ts.",
        );
      }
      const subject = node.arguments[1];
      if (subject && isPlainString(subject)) {
        report(
          node,
          "dispatch-literal",
          "names the workflow inline; a name is declared once, in `domain/delivery/shipped-workflows.ts` " +
            "or through `getWorkflowName`, and reaches here as a `DispatchableWorkflow`",
        );
      }
      return;
    }

    if (called.from === "shipped" && called.name === "dispatchableWorkflow") {
      if (!NAMERS.includes(file)) {
        report(
          node,
          "name-declaration",
          "declares a workflow name dispatchable outside the places a name is chosen: " +
            "`shipped-workflows.ts` (the constants), `runner/config.ts` (config.yaml) and " +
            "`dispatch.ts` (the env seam)",
        );
      }
      return;
    }

    const offset = called.from === "gh" ? GH_FAMILY[called.name] : undefined;
    if (offset === undefined) return;
    const shape = dispatchShape(argvOfCall(node, offset, facts));
    if (shape) {
      report(
        node,
        "dispatch-argv",
        `builds ${shape} instead of calling \`dispatchWorkflow\`: a dispatch written here skips the ` +
          "closed-target guard, the ops-log entry and the stand-in the event needs",
      );
    }
  });

  return findings;
}

interface Facts {
  source: ts.SourceFile;
  /** Local name → the name it was imported as, for `…/gh.ts`. */
  fromGh: Map<string, string>;
  /** Local name → the name it was imported as, for `…/shipped-workflows.ts`. */
  fromShipped: Map<string, string>;
  /** The local name of an `import * as ns` → the module it names everything in. */
  namespaces: Map<string, "gh" | "shipped">;
  /** File-level `const x = …`, by name, for the one-hop value reading below. */
  constants: Map<string, ts.Expression>;
}

function readImport(statement: ts.Statement, facts: Facts): void {
  if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) return;
  const module = statement.moduleSpecifier.text;
  const from = GH_MODULE.test(module) ? "gh" : SHIPPED_MODULE.test(module) ? "shipped" : undefined;
  const bindings = statement.importClause?.namedBindings;
  if (!from || !bindings) return;
  if (ts.isNamespaceImport(bindings)) {
    facts.namespaces.set(bindings.name.text, from);
    return;
  }
  if (!ts.isNamedImports(bindings)) return;
  const into = from === "gh" ? facts.fromGh : facts.fromShipped;
  for (const element of bindings.elements) {
    into.set(element.name.text, (element.propertyName ?? element.name).text);
  }
}

/**
 * A re-export is the same bypass one indirection out: `export { dispatchWorkflow }
 * from "…/gh.ts"` hands the function to a module this scan never resolves a call
 * through, and `export *` hands over everything.
 */
function readReExport(statement: ts.Statement, report: (node: ts.Node, rule: Rule, because: string) => void): void {
  if (!ts.isExportDeclaration(statement) || !statement.moduleSpecifier) return;
  if (!ts.isStringLiteral(statement.moduleSpecifier)) return;
  const module = statement.moduleSpecifier.text;
  if (!GH_MODULE.test(module) && !SHIPPED_MODULE.test(module)) return;
  const clause = statement.exportClause;
  if (clause === undefined) {
    report(statement, "re-export", `re-exports everything from ${module}, including the dispatch interface`);
    return;
  }
  if (!ts.isNamedExports(clause)) return;
  for (const element of clause.elements) {
    const name = (element.propertyName ?? element.name).text;
    if (INTERFACE_NAMES.includes(name)) {
      report(
        statement,
        "re-export",
        `re-exports \`${name}\`, which hands the dispatch interface to a module this scan does not follow — ` +
          "import it where it is called instead",
      );
    }
  }
}

/**
 * Which exported name a call names, following what the file imports and renames.
 *
 * A member is read whether it is written as a property (`ns.dispatchWorkflow`) or as
 * an element access (`ns["dispatchWorkflow"]`): TypeScript treats the second as the
 * same call, and a scan that reads only the first is a scan with a spelling around it.
 */
function resolveCallee(
  expression: ts.Expression,
  facts: Facts,
  seen: Set<string> = new Set(),
): { from: "gh" | "shipped"; name: string } | undefined {
  if (ts.isIdentifier(expression)) return importedBy(expression.text, facts, seen);
  if (ts.isPropertyAccessExpression(expression)) {
    const from = ts.isIdentifier(expression.expression) ? facts.namespaces.get(expression.expression.text) : undefined;
    return from === undefined ? undefined : { from, name: expression.name.text };
  }
  if (ts.isElementAccessExpression(expression)) {
    const from = ts.isIdentifier(expression.expression) ? facts.namespaces.get(expression.expression.text) : undefined;
    const key = expression.argumentExpression;
    if (from === undefined || key === undefined) return undefined;
    const name = textOf(key, facts, new Set(), 0);
    return name === undefined ? undefined : { from, name };
  }
  return undefined;
}

/**
 * The export a local name stands for, through `import { x }`, `import { x as y }`,
 * `const alias = x` and `const alias = ns.x`.
 *
 * `seen` bounds the walk: an alias of itself is a compile error, not a reason for a
 * scan to loop.
 */
function importedBy(
  name: string,
  facts: Facts,
  seen: Set<string>,
): { from: "gh" | "shipped"; name: string } | undefined {
  if (seen.has(name)) return undefined;
  seen.add(name);
  const fromGh = facts.fromGh.get(name);
  if (fromGh !== undefined) return { from: "gh", name: fromGh };
  const fromShipped = facts.fromShipped.get(name);
  if (fromShipped !== undefined) return { from: "shipped", name: fromShipped };
  const initializer = facts.constants.get(name);
  return initializer === undefined ? undefined : resolveCallee(unwrap(initializer), facts, seen);
}

function walk(node: ts.Node, visit: (node: ts.Node) => void): void {
  visit(node);
  ts.forEachChild(node, (child) => walk(child, visit));
}

/** A string the source spells out, as opposed to one built from parts. */
function isPlainString(node: ts.Expression): boolean {
  const expr = unwrap(node);
  return ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr);
}

function unwrap(node: ts.Expression): ts.Expression {
  let current = node;
  while (
    ts.isParenthesizedExpression(current) ||
    ts.isAsExpression(current) ||
    ts.isSatisfiesExpression(current) ||
    ts.isNonNullExpression(current) ||
    ts.isTypeAssertionExpression(current)
  ) {
    current = current.expression;
  }
  return current;
}

/**
 * The argv a call hands its wrapper, as far as this file can tell.
 *
 * `undefined` in a position means "not readable here" — a computed value, a call to a
 * helper, an import. The list itself is never `undefined`: an argument this cannot
 * read becomes one unknown position, so the positions after it stay aligned.
 */
function argvOfCall(call: ts.CallExpression, offset: number, facts: Facts): (string | undefined)[] {
  const argv: (string | undefined)[] = [];
  for (const argument of call.arguments.slice(offset)) {
    if (ts.isSpreadElement(argument)) {
      argv.push(...(argvOfArray(argument.expression, facts, new Set()) ?? [undefined]));
    } else {
      argv.push(...(argvOfArray(argument, facts, new Set()) ?? [textOf(argument, facts, new Set(), 0)]));
    }
  }
  return argv;
}

/** The elements of an array value, or `undefined` when this is not one it can read. */
function argvOfArray(
  node: ts.Expression,
  facts: Facts,
  seen: Set<ts.Node>,
): (string | undefined)[] | undefined {
  const expr = unwrap(node);
  if (ts.isArrayLiteralExpression(expr)) {
    const values: (string | undefined)[] = [];
    for (const element of expr.elements) {
      if (ts.isSpreadElement(element)) {
        values.push(...(argvOfArray(element.expression, facts, seen) ?? [undefined]));
        continue;
      }
      // A `.push()` after the literal only appends, so the prefix this rule reads is
      // the literal's — which is why the pushes are not followed.
      values.push(textOf(element, facts, seen, 0));
    }
    return values;
  }
  if (ts.isConditionalExpression(expr)) {
    // `...(cond ? ["-f", x] : [])`: both branches are elements of the same argv.
    return [
      ...(argvOfArray(expr.whenTrue, facts, seen) ?? [undefined]),
      ...(argvOfArray(expr.whenFalse, facts, seen) ?? [undefined]),
    ];
  }
  if (ts.isIdentifier(expr)) {
    const initializer = facts.constants.get(expr.text);
    if (initializer === undefined || seen.has(initializer)) return undefined;
    seen.add(initializer);
    return argvOfArray(initializer, facts, seen);
  }
  return undefined;
}

/** The string an expression certainly is, or `undefined`. */
function textOf(node: ts.Expression, facts: Facts, seen: Set<ts.Node>, depth: number): string | undefined {
  const expr = unwrap(node);
  if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) return expr.text;
  // A template with substitutions is built at run time: the parts are readable, the
  // value is not, and guessing from a part is how a scan starts refusing its own fixes.
  if (ts.isTemplateExpression(expr) || depth > 2) return undefined;
  if (ts.isIdentifier(expr)) {
    const initializer = facts.constants.get(expr.text);
    if (initializer === undefined || seen.has(initializer)) return undefined;
    seen.add(initializer);
    return textOf(initializer, facts, seen, depth + 1);
  }
  return undefined;
}

/**
 * What dispatch a `gh` argv would start, or `undefined` for an argv that starts none.
 *
 * Three shapes, in the order they were written:
 *
 * - `workflow` then `run` — the subcommand, wherever it sits: `gh --repo o/r workflow
 *   run …` is the same command with a persistent flag in front of it.
 * - an argument naming `…/dispatches` — REST, the same run without the two words.
 * - a verb this scan cannot read, then `run` — the assembled argv, which is what a
 *   scan for adjacent literals could not see and a runtime refusal cannot warn about.
 */
function dispatchShape(argv: readonly (string | undefined)[]): string | undefined {
  if (argv.some((value, index) => value === "workflow" && argv[index + 1] === "run")) return "`gh workflow run …`";
  const rest = argv.find((value) => value !== undefined && /\bdispatches\b/.test(value));
  if (rest !== undefined) return `\`gh api ${rest}\``;
  if (argv[0] === undefined && argv[1] === "run") {
    return "a dispatch whose verb this scan cannot read (`gh ? run …`)";
  }
  return undefined;
}
