/**
 * deliverable-facts.test.ts — the two listings `configProblems` judges a config against.
 *
 * The state worth pinning is the third one: not absent, not a directory. A tree that
 * keeps no agent definitions and a tree that keeps a file named `agent-definitions` are
 * different facts. Reading the second as the first tells the config check that every
 * agent name it resolves is missing, which is a clean-looking report about a tree
 * nothing could actually be read from.
 */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { removeTemp } from "../../entrypoints/machinery/testing/harness.ts";
import { agentNamesIn, workflowFilesIn } from "./deliverable-facts.ts";

/** A temp directory holding a regular file called `name`, and that file's path. */
function fileNamed(name: string): { dir: string; path: string } {
  const dir = mkdtempSync(join(tmpdir(), "atomaton-facts-"));
  const path = join(dir, name);
  writeFileSync(path, "not a directory\n");
  return { dir, path };
}

describe("the directory listings", () => {
  test("agent names are the .md files, sorted", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-facts-"));
    try {
      for (const name of ["reviewer.md", "atomaton.md", "notes.txt"]) writeFileSync(join(dir, name), "");
      expect(agentNamesIn(dir)).toEqual(["atomaton", "reviewer"]);
    } finally {
      removeTemp(dir);
    }
  });

  test("workflow files are the .yml and .yaml ones", () => {
    const dir = mkdtempSync(join(tmpdir(), "atomaton-facts-"));
    try {
      for (const name of ["check.yml", "deploy.yaml", "README.md"]) writeFileSync(join(dir, name), "");
      expect(workflowFilesIn(dir)).toEqual(["check.yml", "deploy.yaml"]);
    } finally {
      removeTemp(dir);
    }
  });

  // Absence is the ordinary state of a tree that keeps none, and stays an answer.
  test("a directory that is not there holds nothing", () => {
    const absent = join(tmpdir(), "atomaton-facts-absent", "definitions");
    expect(agentNamesIn(absent)).toEqual([]);
    expect(workflowFilesIn(absent)).toEqual([]);
  });

  // Corruption is not absence: the path is there and it is not a listing. The sentence
  // carries the path and what cannot be read, because every caller puts it in front of a
  // person and `ENOTDIR` alone says neither.
  test("a file where a directory belongs fails with the path and what cannot be read", () => {
    const agent = fileNamed("agent-definitions");
    const workflows = fileNamed("workflows");
    try {
      expect(() => agentNamesIn(agent.path)).toThrow(
        `\`${agent.path}\` exists but is not a directory, so agent definitions cannot be read`,
      );
      expect(() => workflowFilesIn(workflows.path)).toThrow(
        `\`${workflows.path}\` exists but is not a directory, so workflow files cannot be listed`,
      );
    } finally {
      removeTemp(agent.dir);
      removeTemp(workflows.dir);
    }
  });
});
