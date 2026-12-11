import { afterAll, beforeEach, describe, expect, mock, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * The render tool, driven in-process.
 *
 * `@resvg/resvg-js` is a native module installed on the runner from
 * `tools.packages` and deliberately not a devDependency — see
 * `types/resvg-js.d.ts` — so the test replaces it with `mock.module`. The fake
 * reproduces the contract this server actually uses, no more: `render()` answers a
 * pixel size and PNG bytes, an unparseable SVG throws what resvg throws, and an
 * unreadable `background` throws `invalid value`. What it does not reproduce is
 * resvg's own rasterisation; that was checked against the real module, and the
 * picture was looked at, when the tool was written.
 */

/** A 1×1 PNG: the smallest bytes that are a picture, and all the fake needs. */
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

/** Where the tool writes, fixed before the module reads it at import time. */
const OUTPUT_DIR = mkdtempSync(join(tmpdir(), "atomaton-svg-out-"));
const INPUT_DIR = mkdtempSync(join(tmpdir(), "atomaton-svg-in-"));
process.env.SVG_OUTPUT_DIR = OUTPUT_DIR;

class FakeResvg {
  /** Every render the server asked for, in order, so overwrite behaviour is visible. */
  static calls: { svg: string; options: Record<string, any> | undefined }[] = [];
  /** The bytes the next render answers; a test may swap in a large one. */
  static png: Uint8Array = PNG;

  constructor(
    private readonly svg: string,
    private readonly options?: Record<string, any>,
  ) {
    if (!/<svg\b/i.test(svg) || !/<\/svg>\s*$/i.test(svg)) {
      throw new Error("SVG data parsing failed cause the root node was opened but never closed");
    }
    if (options?.background !== undefined && !/^(#[0-9a-f]{3,8}|rgba?\(|hsla?\(|transparent$)/i.test(String(options.background))) {
      throw new Error("invalid value");
    }
    FakeResvg.calls.push({ svg, options });
  }

  render(): { width: number; height: number; asPng(): Uint8Array } {
    const fitTo = this.options?.fitTo as { mode?: string; value?: number } | undefined;
    const width = fitTo?.mode === "width" ? Number(fitTo.value) : 100;
    return { width, height: Math.round(width / 2), asPng: () => FakeResvg.png };
  }
}
mock.module("@resvg/resvg-js", () => ({ Resvg: FakeResvg }));

const { renderSvg } = await import("../../../../.github/atomaton/scripts/mcp/svg.ts");

/** A mark with the canvas in `viewBox`, which is what the tool wants to see. */
function mark(fill: string): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">` +
    `<circle cx="48" cy="48" r="40" fill="${fill}"/></svg>`
  );
}

/** Writes one input file and answers its path. */
function input(name: string, content: string): string {
  const path = join(INPUT_DIR, name);
  writeFileSync(path, content);
  return path;
}

beforeEach(() => {
  FakeResvg.calls = [];
  FakeResvg.png = PNG;
});

afterAll(() => {
  rmSync(OUTPUT_DIR, { recursive: true, force: true });
  rmSync(INPUT_DIR, { recursive: true, force: true });
});

describe("render: the picture a run looks at", () => {
  test("paints at the requested width and names the file for the SVG and the width", async () => {
    const path = input("mark.svg", mark("#2f6fed"));
    const out = await renderSvg({ path, width: 48 });

    expect(out.text).toContain(`${OUTPUT_DIR}/mark-48.png`);
    expect(out.text).toContain("at 48×24");
    expect(out.text).not.toContain("Warnings:");
    expect(out.previewed).toBe(true);
    expect(Buffer.from(out.data, "base64").equals(PNG)).toBe(true);
    expect(readFileSync(join(OUTPUT_DIR, "mark-48.png")).equals(PNG)).toBe(true);
    expect(FakeResvg.calls.at(-1)?.options?.fitTo).toEqual({ mode: "width", value: 48 });
  });

  test("keeps one file per width, so the shipped size and the judged size both exist", async () => {
    const path = input("lockup.svg", mark("#111111"));
    await renderSvg({ path, width: 24 });
    await renderSvg({ path, width: 512 });

    expect(readdirSync(OUTPUT_DIR).filter((f) => f.startsWith("lockup-")).sort()).toEqual([
      "lockup-24.png",
      "lockup-512.png",
    ]);
  });

  test("re-rendering the same width overwrites, because the SVG is the source", async () => {
    const path = input("iter.svg", mark("#2f6fed"));
    await renderSvg({ path, width: 96 });
    writeFileSync(path, mark("#c0392b"));
    await renderSvg({ path, width: 96 });

    // Two renders, one file: the second read the edited SVG rather than refusing.
    expect(FakeResvg.calls).toHaveLength(2);
    expect(FakeResvg.calls[1]?.svg).toContain("#c0392b");
    expect(readdirSync(OUTPUT_DIR).filter((f) => f.startsWith("iter-"))).toEqual(["iter-96.png"]);
  });

  test("a name keeps its Unicode, so a file can be found under the name it was given", async () => {
    const path = input("マーク.svg", mark("#111111"));
    const out = await renderSvg({ path, width: 48 });

    expect(out.text).toContain("マーク-48.png");
    expect(readdirSync(OUTPUT_DIR)).toContain("マーク-48.png");
  });

  test("a picture too large to show inline is still saved, and the text says so", async () => {
    FakeResvg.png = new Uint8Array(3_000_001); // base64 of this is over the 4M-character cap
    const path = input("huge.svg", mark("#111111"));
    const out = await renderSvg({ path, width: 1024 });

    expect(out.previewed).toBe(false);
    expect(out.text).toContain("too large to show inline");
    expect(readFileSync(join(OUTPUT_DIR, "huge-1024.png")).byteLength).toBe(3_000_001);
  });
});

describe("render: what it refuses, and why", () => {
  test("warns about the two shapes that render and still make a bad deliverable", async () => {
    const sized = input(
      "sized.svg",
      `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="40"><rect width="80" height="40"/></svg>`,
    );
    const out = await renderSvg({ path: sized, width: 80 });
    expect(out.text).toContain("no `viewBox`");
    expect(out.text).not.toContain("`<text>` paints");

    const wordmark = input(
      "wordmark.svg",
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><text x="4" y="60">acme</text></svg>`,
    );
    const onlyText = await renderSvg({ path: wordmark, width: 96 });
    expect(onlyText.text).toContain("<text>");
    expect(onlyText.text).not.toContain("no `viewBox`");
  });

  test("a missing file, a non-SVG path and a file with no <svg> each name the fix", async () => {
    await expect(renderSvg({ path: join(INPUT_DIR, "absent.svg") })).rejects.toThrow(/does not exist/);
    await expect(renderSvg({ path: input("mark.png", "not an svg") })).rejects.toThrow(/not a `\.svg` file/);
    await expect(renderSvg({ path: input("empty.svg", "<html></html>") })).rejects.toThrow(/no root `<svg>`/);
    // What the renderer says about a malformed file is resvg's; that the server
    // hands it back with the path in front and the fix named is ours.
    const broken = input("broken.svg", "<svg><oops>");
    await expect(renderSvg({ path: broken })).rejects.toThrow(/Could not render `.*broken\.svg`: SVG data parsing failed/);
  });

  test("a bad argument names the field rather than only the value", async () => {
    const path = input("args.svg", mark("#111111"));
    await expect(renderSvg({ path, width: 2 })).rejects.toThrow(/width: expected an integer between 8 and 4096/);
    await expect(renderSvg({ path, colour: "red" })).rejects.toThrow(/colour: not an argument this tool takes/);
    await expect(renderSvg({ path, background: "nope" })).rejects.toThrow(/background: `nope` is not a colour/);
  });
});
