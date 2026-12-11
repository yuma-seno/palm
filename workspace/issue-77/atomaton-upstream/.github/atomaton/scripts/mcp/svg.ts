#!/usr/bin/env bun
/**
 * svg.ts — draws an SVG file to a PNG, which is how a designer looks at what it
 * made.
 *
 * A vector mark is written as text: the `files` server writes the `.svg`, this
 * server paints it at the pixel size that matters and hands the picture back
 * inline, so the run can SEE the thing it is judging. `image.ts` beside this one
 * manufactures a picture from a prompt; this one only paints a picture the run
 * already wrote, which is the difference between generating a design and
 * designing one.
 *
 * ## WHY A PACKAGE AND NOT A HAND-ROLLED SCRIPT
 *
 * Rasterising SVG means Bézier curves, path fills, gradients, clipping, text
 * metrics — a renderer, not a utility, and one that has to agree with the
 * browsers the deliverable will be opened in. `@resvg/resvg-js` binds resvg, a
 * Rust renderer whose `usvg` parses the file, through N-API; it is declared in
 * `tools.packages.bun` in `.github/atomaton/config.yaml` and installed beside the
 * machinery checkout, which is where a library a tool server `import`s goes when
 * its native code cannot be bundled. No other dependency is taken: the stdio MCP
 * messages below are the same four this repository writes by hand everywhere
 * else.
 *
 * ## WHAT `render` RETURNS, AND WHY TWICE
 *
 *   - inline, as an MCP image content block, so a vision-capable caller sees the
 *     painted result and judges it — a design reviewed without looking is a
 *     claim, not a review;
 *   - on disk next to the SVG under `/tmp/atomaton-workspace/design/`, so the
 *     PNG can ship through `attachments`: `attach_file` takes a path, and the
 *     result text names the one it wrote.
 *
 * The SVG is the source and the PNG is derived, so rendering the same name at
 * the same width again OVERWRITES the earlier PNG. That is the opposite of
 * `image.ts`'s rule, and deliberately: a generation cannot be repeated, while a
 * render is exactly what the current SVG says, and refusing would make the
 * write-render-look loop refuse itself on its second turn.
 *
 * ## WHAT IT REFUSES TO BE QUIET ABOUT
 *
 * Two shapes render fine and still make a bad deliverable: an SVG that sizes
 * itself in pixels with no `viewBox` (it will not scale in a browser), and one
 * that paints a wordmark as `<text>` (it renders in whatever font the runner
 * happens to have, and a mark is not supposed to depend on that). Both are
 * reported as warnings in the result text rather than refusals — a draft is
 * allowed to be one, and the reason matters more than the block.
 */

import { readFile, mkdir, writeFile } from "node:fs/promises";
import { basename, isAbsolute, resolve } from "node:path";
import { Resvg, type RenderedImage } from "@resvg/resvg-js";

const SERVER_INFO = { name: "atomaton-svg-mcp", version: "1.0.0" } as const;
const PROTOCOL_VERSION = "2024-11-05";
const OUTPUT_DIR = (process.env.SVG_OUTPUT_DIR ?? "").trim() || "/tmp/atomaton-workspace/design";
/** An SVG over this is not a mark — it is a trace, or a base64 raster pasted
 * into one, and neither is what this tool is for. */
const MAX_SVG_BYTES = 2_000_000;
/** Output widths, in px. Above this a rasteriser is being used as a printer. */
const MIN_WIDTH = 8;
const MAX_WIDTH = 4096;
const DEFAULT_WIDTH = 512;
/** The same cap `image.ts` uses for an inline preview, in base64 characters: a
 * tool result lives again on every later turn, so a picture too big to be worth
 * re-reading is saved and named instead. */
const PREVIEW_CAP_CHARS = 4_000_000;

/** The whole request surface of the tool, in the shape advertised to the model. */
const INPUT_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  required: ["path"],
  properties: {
    path: {
      type: "string",
      description:
        "The `.svg` file to paint — absolute, or relative to the work tree. Write it with `write` first; this tool does not take SVG text, because an argument is resent on every later turn and a file is not.",
    },
    width: {
      type: "integer",
      minimum: MIN_WIDTH,
      maximum: MAX_WIDTH,
      default: DEFAULT_WIDTH,
      description:
        "Output width in pixels. The height follows the SVG's own `viewBox`, so a square mark at `48` is 48×48 and a 4:1 lockup is 48×12. Render once at the size the deliverable must survive, and once larger to judge the detail.",
    },
    background: {
      type: "string",
      description:
        "Optional CSS colour painted behind the mark, e.g. `#ffffff` or `#111111`. Omitted means transparent — which is what a logo file should be, and what makes a mark look right on a dark UI one moment and wrong the next. Render a copy over the colour it will sit on to check contrast.",
    },
    name: {
      type: "string",
      description:
        "Base name for the PNG; defaults to the SVG's own file name. The file is `<name>-<width>.png` under /tmp/atomaton-workspace/design, and rendering the same name at the same width again overwrites it — the SVG is the source, the PNG is what it currently says.",
    },
  },
};

interface RenderArgs {
  path: string;
  width: number;
  background?: string;
  name: string;
}

function log(message: string): void {
  console.error(`[atomaton-svg] ${message}`);
}

/**
 * A file name the filesystem accepts, keeping the name a person gave it.
 *
 * Unlike `image.ts`'s ASCII-only version, this keeps Unicode: the file is named
 * by the run that made it, often in Japanese, and a mark somebody cannot find
 * under its own name is worse than one with a character in its name. What goes is
 * what a path cannot hold — separators, control characters — and whitespace,
 * which becomes `-`.
 */
function safeName(raw: string): string {
  return raw
    .replace(/[/\\\u0000-\u001f]+/g, "-")
    .replace(/\s+/g, "-")
    .replace(/^-+|-+$/g, "") || "mark";
}

/**
 * Hand-checked arguments, in the same voice a schema library would use: the
 * field, then the reason, so the next call can be right rather than merely
 * different.
 */
function parseRenderArgs(input: unknown): RenderArgs {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new Error("(root): expected an object of named arguments");
  }
  const record = input as Record<string, unknown>;

  const unknownKey = Object.keys(record).find((key) => (INPUT_SCHEMA.properties as Record<string, unknown>)[key] === undefined);
  if (unknownKey !== undefined) {
    throw new Error(
      `${unknownKey}: not an argument this tool takes. Valid: ${Object.keys(INPUT_SCHEMA.properties as Record<string, unknown>).join(", ")}.`,
    );
  }

  const path = record.path;
  if (typeof path !== "string" || path.trim().length === 0) {
    throw new Error("path: expected the path of a `.svg` file, e.g. `/tmp/atomaton-workspace/design/mark.svg`.");
  }

  let width = DEFAULT_WIDTH;
  if (record.width !== undefined) {
    const number = typeof record.width === "string" && record.width.trim() !== "" ? Number(record.width) : record.width;
    if (typeof number !== "number" || !Number.isInteger(number) || number < MIN_WIDTH || number > MAX_WIDTH) {
      throw new Error(`width: expected an integer between ${MIN_WIDTH} and ${MAX_WIDTH}, sent ${JSON.stringify(record.width)}.`);
    }
    width = number;
  }

  let background: string | undefined;
  if (record.background !== undefined) {
    if (typeof record.background !== "string" || record.background.trim().length === 0) {
      throw new Error("background: expected a CSS colour such as `#ffffff`, or omit it for transparent.");
    }
    background = record.background.trim();
  }

  let name = "";
  if (record.name !== undefined) {
    if (typeof record.name !== "string" || record.name.trim().length === 0) {
      throw new Error("name: expected a short base name, or omit it to use the SVG's own file name.");
    }
    name = safeName(record.name);
  }

  return { path: path.trim(), width, background, name };
}

/** The path as the filesystem holds it: absolute as sent, otherwise from the work tree. */
function resolveSvgPath(raw: string): string {
  return isAbsolute(raw) ? raw : resolve(process.cwd(), raw);
}

/** The root `<svg …>` tag, since every check below is about what that tag declares. */
function rootTag(svg: string): string {
  return svg.match(/<svg\b[^>]*>/i)?.[0] ?? "";
}

/**
 * What renders and still makes a bad deliverable.
 *
 * Both are the mark surviving outside this run: a browser scales an SVG by its
 * `viewBox`, and a font is not something a logo file can carry.
 */
function warningsAbout(svg: string): string[] {
  const warnings: string[] = [];
  const tag = rootTag(svg);
  if (tag !== "" && !/\bviewBox\s*=/i.test(tag)) {
    warnings.push(
      "no `viewBox` on the root `<svg>`: this canvas is sized in pixels, so a browser shows it at that size and scaling the element does not scale the drawing. Put the canvas in `viewBox=\"0 0 W H\"` and leave `width`/`height` off.",
    );
  }
  if (/<text\b/i.test(svg)) {
    warnings.push(
      "`<text>` paints in whatever font the runner has, so the same file renders differently on another machine. Convert a wordmark to `<path>` (or outline the letters) before the mark ships.",
    );
  }
  return warnings;
}

function renderError(error: unknown, path: string): Error {
  const cause = error instanceof Error ? error.message : String(error);
  // resvg names the failure ("the root node was opened but never closed") but
  // not the file, and the caller may have several SVGs in front of it.
  return new Error(`Could not render \`${path}\`: ${cause}. The file was not painted; fix the SVG and call again.`);
}

/**
 * Whether the renderer understands a `background` value, asked of the renderer
 * itself on a 1×1 canvas.
 *
 * A list of "valid CSS colour" here would be a second, worse parser that
 * disagrees with resvg about named colours and `rgba()` — and the failure it
 * produces is `invalid value`, which names nothing. Painting one pixel is exact
 * and costs nothing.
 */
function assertBackground(background: string): void {
  const probe = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1"/></svg>`;
  try {
    new Resvg(probe, { background }).render();
  } catch {
    throw new Error(
      `background: \`${background}\` is not a colour the renderer understands. Give a CSS3 colour — \`#ffffff\`, \`#111111e6\`, \`rgba(0,0,0,0.4)\` — or leave it out for transparent.`,
    );
  }
}

/**
 * The tool's whole behaviour, exported so a test can drive it in-process: the
 * renderer is a native module the repository does not install, and `bun:test`'s
 * `mock.module` is the seam that lets the rest of this file be exercised without
 * it (see `src/entrypoints/tools/mcp/svg-tool.test.ts`). The protocol loop below
 * is the untested part, and it is the same loop `image.ts` runs.
 */
export async function renderSvg(args: unknown): Promise<{ text: string; data: string; previewed: boolean }> {
  const a = parseRenderArgs(args);
  const svgPath = resolveSvgPath(a.path);

  if (!svgPath.toLowerCase().endsWith(".svg")) {
    throw new Error(`path: \`${a.path}\` is not a \`.svg\` file. This tool paints SVG; for a raster picture the \`image\` server's \`generate\` is the one that makes one.`);
  }
  const file = Bun.file(svgPath);
  if (!(await file.exists())) {
    throw new Error(`path: \`${svgPath}\` does not exist. Write the SVG first (e.g. \`write(path: "${svgPath}", content: …)\`), then render it.`);
  }
  if (file.size > MAX_SVG_BYTES) {
    throw new Error(
      `path: \`${svgPath}\` is ${(file.size / 1024).toFixed(0)} KB, over the ${MAX_SVG_BYTES / 1024} KB an SVG for this tool may have. ` +
        "A mark is a few KB of paths; a file this size is a trace or an embedded raster — export it, and keep the mark itself as geometry.",
    );
  }
  const svg = await readFile(svgPath, "utf8");
  if (rootTag(svg) === "") {
    throw new Error(`path: \`${svgPath}\` has no root \`<svg>\` element. Check that it is SVG and not a PNG renamed to \`.svg\`.`);
  }

  const name = a.name || safeName(basename(svgPath).replace(/\.svg$/i, ""));
  const out = `${OUTPUT_DIR}/${name}-${a.width}.png`;

  if (a.background !== undefined) assertBackground(a.background);

  let painted: RenderedImage;
  try {
    painted = new Resvg(svg, {
      fitTo: { mode: "width", value: a.width },
      background: a.background,
    }).render();
  } catch (error) {
    throw renderError(error, svgPath);
  }
  const png = painted.asPng();
  await mkdir(OUTPUT_DIR, { recursive: true });
  await writeFile(out, png);

  const data = Buffer.from(png).toString("base64");
  const previewed = data.length <= PREVIEW_CAP_CHARS;
  const lines = [
    `Rendered \`${svgPath}\` at ${painted.width}×${painted.height} → \`${out}\` ` +
      `(${(png.byteLength / 1024).toFixed(1)} KB, image/png, ${previewed ? "shown inline below" : "too large to show inline — open the file"}).`,
  ];
  const warnings = warningsAbout(svg);
  if (warnings.length > 0) {
    lines.push("", "Warnings:", ...warnings.map((w) => `- ${w}`));
  }
  lines.push("", "Look at the picture, fix the SVG, and render again — the PNG is overwritten, the SVG is what you keep editing.");
  log(`render: ${svgPath} → ${out} at ${painted.width}×${painted.height}, ${png.byteLength} bytes`);
  return { text: lines.join("\n"), data, previewed };
}

// --- The stdio MCP server: the messages the protocol requires, and no others. ---

interface RpcRequest {
  jsonrpc: string;
  id?: string | number | null;
  method: string;
  params?: unknown;
}

const TOOLS: { name: string; description: string; inputSchema: Record<string, unknown> }[] = [
  {
    name: "render",
    description:
      "Paints an SVG file to a PNG at a chosen pixel width and returns the picture inline (for looking) and on disk (for attaching). " +
      "The height follows the SVG's own `viewBox`, so set the canvas there. Rendering the same name at the same width again overwrites the PNG — the SVG is the source. " +
      "The result warns when the SVG has no `viewBox`, or paints text with a font instead of paths.",
    inputSchema: INPUT_SCHEMA,
  },
];

async function handle(method: string, params: unknown): Promise<Record<string, unknown> | { __ignore__: true }> {
  switch (method) {
    case "initialize":
      return {
        protocolVersion: (params as { protocolVersion?: string } | undefined)?.protocolVersion ?? PROTOCOL_VERSION,
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
      };
    // A notification has no id and takes no response; the map above encodes
    // that as a return value rather than a silent fall-through, so a new
    // method is a decision this file makes once, here.
    case "notifications/initialized":
    case "notifications/cancelled":
      return { __ignore__: true };
    case "ping":
      return {};
    case "tools/list":
      return { tools: TOOLS };
    case "tools/call": {
      const { name, arguments: args } = (params ?? {}) as { name?: unknown; arguments?: unknown };
      /**
       * A tool failure is a RESULT with `isError: true`, never a JSON-RPC error:
       * the calling client discards a JSON-RPC error's cause and shows one line,
       * while a result's content reaches the model whole. This is the same
       * shape `image.ts` beside this file answers in.
       */
      const toolFailure = (message: string): Record<string, unknown> => ({
        content: [{ type: "text" as const, text: `Error: ${message}` }],
        isError: true,
      });
      if (name !== "render") {
        return toolFailure(`Unknown tool ${String(name)} on this server. Available: render.`);
      }
      try {
        const payload = await renderSvg(args);
        return {
          content: [
            { type: "text", text: payload.text },
            ...(payload.previewed ? [{ type: "image", data: payload.data, mimeType: "image/png" }] : []),
          ],
          isError: false,
        };
      } catch (error) {
        return toolFailure(error instanceof Error ? error.message : String(error));
      }
    }
    default:
      throw new McpError(-32601, `Method not found: ${method}. This server answers initialize, ping, tools/list and tools/call.`);
  }
}

/** An error that maps onto a JSON-RPC error code rather than a tool failure. */
class McpError extends Error {
  code: number;
  constructor(code: number, message: string) {
    super(message);
    this.code = code;
  }
}

async function reply(request: RpcRequest): Promise<string | null> {
  const hasId = !(request.id === undefined || request.id === null);
  const id = hasId ? request.id : null;
  try {
    const result = await handle(request.method, request.params);
    if ("__ignore__" in (result as object)) {
      return hasId ? JSON.stringify({ jsonrpc: "2.0", id, result: {} }) : null;
    }
    if (!hasId) {
      // A notification that got a result anyway — the protocol says drop it.
      return null;
    }
    return JSON.stringify({ jsonrpc: "2.0", id, result });
  } catch (error) {
    if (!hasId) return null;
    const code = error instanceof McpError ? error.code : -32000;
    const message = error instanceof Error ? error.message : String(error);
    return JSON.stringify({ jsonrpc: "2.0", id, error: { code, message } });
  }
}

async function main(): Promise<void> {
  log(`output ${OUTPUT_DIR}, renderer resvg (${SERVER_INFO.name})`);

  // MCP over stdio is newline-delimited JSON-RPC: read frames up to \n, answer
  // each on \n, and stop when the client closes the stream.
  const decoder = new TextDecoder();
  let buffer = "";

  for await (const chunk of Bun.stdin.stream()) {
    buffer += decoder.decode(chunk);
    for (;;) {
      const newlineAt = buffer.indexOf("\n");
      if (newlineAt === -1) break;
      const line = buffer.slice(0, newlineAt).trim();
      buffer = buffer.slice(newlineAt + 1);
      if (!line) continue;
      let request: RpcRequest;
      try {
        request = JSON.parse(line) as RpcRequest;
      } catch {
        // An unparseable frame carries no readable id, so the answer has none.
        process.stdout.write(
          JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error: not valid JSON." } }) + "\n",
        );
        continue;
      }
      const response = await reply(request);
      if (response !== null) process.stdout.write(response + "\n");
    }
  }
}

if (import.meta.main) void main();
