#!/usr/bin/env bun
/**
 * image.ts — draws a picture, which none of the shipped tool servers can do.
 *
 * `web` surfaces a picture that already exists at a URL. This one takes a
 * prompt and manufactures the bytes — the auxiliary path for when a picture
 * needs photographic texture. `designer` makes a mark with the `svg` server
 * first, and reaches for this one only when the picture wants that texture.
 *
 * ## THE BACKEND
 *
 * OrcaRouter's `/v1/images/generations`, in OpenAI's image API shape
 * (https://docs.orcarouter.ai/other-apis/images). OrcaRouter is this template's
 * shipped provider and the one credential every run is handed —
 * `ORCAROUTER_API_KEY` is in the run credentials before anything else is — so
 * the key reaches this process the way every credentialed server gets one: an
 * entry under `tools.servers` in `.github/atomaton/config.yaml` whose `env`
 * block expands `${ORCAROUTER_API_KEY}`. The value itself is never logged;
 * `present` or `absent`, and no more.
 *
 * `ORCAROUTER_BASE_URL` and `IMAGE_OUTPUT_DIR` are honoured when set. The run
 * machinery never puts either in a server environment, so in practice only a
 * test does — the default endpoint and the default output directory are
 * constants, like every shipped provider's endpoint is.
 *
 * ## WHY THERE ARE NO IMPORTS
 *
 * The servers a run starts live inside a clone of the DEFAULT BRANCH that
 * holds no node_modules, which is why the shipped ones are bundles with all
 * their dependencies inlined and run standalone. A server a project adds is
 * checked out there the same way, and Bun would fail to resolve `zod` or the
 * MCP SDK from this directory — so this file is written against Bun's
 * standard library alone: the four JSON-RPC messages a stdio MCP server must
 * answer, a hand-checked argument schema that produces the same
 * "field: reason" errors the schema-checked servers produce, and nothing
 * else. If it grows a dependency, it must grow a build step with it, and
 * neither is this project's bargain.
 *
 * ## WHAT `generate` RETURNS, AND WHY TWICE
 *
 *   - inline, as MCP image content blocks, so a vision-capable caller SEES
 *     what was drawn and can judge it — which is what makes the second
 *     generation a revision rather than another guess;
 *   - on disk, under the output directory above, so the same bytes can ship
 *     as a deliverable through `attachments`: `attach_file` takes a path, and
 *     the result text names every path it wrote. The two lives are kept
 *     apart in that text — one is for looking, the other for attaching.
 *
 * An image over the preview cap is still saved and shipped; the text says it
 * was not previewed, because the cap exists for the cost of one tool result on
 * every later turn, not because a big picture is forbidden.
 */

/** Both pieces of `fs` this file touches. `node:fs/promises` is a runtime
 * builtin, not a node_modules dependency, so it is the one import this file
 * keeps. */
import { mkdir, writeFile } from "node:fs/promises";

const SERVER_INFO = { name: "atomaton-image-mcp", version: "1.0.0" } as const;
const PROTOCOL_VERSION = "2024-11-05";
/** How long one call to the images API may take. `n` at `high` is several
 * minutes of upstream work; the server entry in `config.yaml` sits above
 * this, as `attachments`' does over its own budget. */
const REQUEST_TIMEOUT_MS = 540_000;

const ORCA_BASE = (process.env.ORCAROUTER_BASE_URL ?? "").trim() || "https://api.orcarouter.ai/v1";
const ORCA_IMAGES_PATH = "/images/generations";
const OUTPUT_DIR = (process.env.IMAGE_OUTPUT_DIR ?? "").trim() || "/tmp/atomaton-workspace/design";

/** Suffix so the extension follows the bytes, not the spelling of the model. */
const EXTENSIONS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

/** The whole request surface of the tool, in the shape advertised to the model. */
const INPUT_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  required: ["prompt"],
  properties: {
    prompt: {
      type: "string",
      description:
        "What to draw. English reads best on most image models; name the subject, the style, the palette and what must NOT be there.",
    },
    n: {
      type: "integer",
      minimum: 1,
      maximum: 10,
      default: 1,
      description: "How many candidates to draw in one call. Drafts want 3-4; a final does well at 1-2.",
    },
    size: {
      type: "string",
      enum: ["1024x1024", "1536x1024", "1024x1536", "1792x1024", "1024x1792", "auto"],
      default: "1024x1024",
      description: "Pixel size in OpenAI shape. `auto` lets the model choose.",
    },
    quality: {
      type: "string",
      enum: ["auto", "low", "medium", "high", "standard", "hd"],
      default: "medium",
      description: "Draft with `low` or `medium`; spend `high` on the one picture that ships.",
    },
    background: {
      type: "string",
      enum: ["transparent", "opaque", "auto"],
      description:
        "For models that take it (the gpt-image-1 family): `transparent` puts the mark on an empty background — what a logo or a sticker wants. The gateway's documented schema does not list it yet; if its error names `background`, draw without it. Omitted unless you ask.",
    },
    model: {
      type: "string",
      default: "openai/gpt-image-1",
      description:
        "Provider-prefixed model on /v1/images/generations: `openai/gpt-image-1`, `google/imagen-4.0-…`, `grok/grok-imagine-image`.",
    },
    name: {
      type: "string",
      default: "image",
      description:
        "Base name for the saved files; each round gets its own (mascot-round1, mascot-round2). A second candidate within one call gets `-2` appended. A name whose files are already on disk is refused, never overwritten.",
    },
  },
};

interface GenerateArgs {
  prompt: string;
  n: number;
  size: string;
  quality: string;
  background?: string;
  model: string;
  name: string;
}

function log(message: string): void {
  console.error(`[atomaton-image] ${message}`);
}

function credentialState(): { key: string; present: boolean } {
  const key = (process.env.ORCAROUTER_API_KEY ?? "").trim();
  return { key, present: key.length > 0 };
}

/** A file name the filesystem accepts, whatever string came in. */
function safeName(raw: string): string {
  return raw.replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "") || "image";
}

/**
 * Hand-checked arguments, in the same voice a schema library would use: the
 * field, then the reason, so the next call can be right rather than merely
 * different.
 */
function parseGenerateArgs(input: unknown): GenerateArgs {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new Error("(root): expected an object of named arguments");
  }
  const record = input as Record<string, unknown>;

  const unknownKey = Object.keys(record).find((key) => !((INPUT_SCHEMA.properties as Record<string, unknown>)[key] !== undefined));
  if (unknownKey !== undefined) {
    throw new Error(
      `${unknownKey}: not an argument this tool takes. Valid: ${Object.keys(INPUT_SCHEMA.properties as Record<string, unknown>).join(", ")}.`,
    );
  }

  const prompt = record.prompt;
  if (typeof prompt !== "string" || prompt.trim().length === 0) {
    throw new Error("prompt: expected a non-empty string describing what to draw.");
  }
  const size = (record.size ?? "1024x1024") as string;
  const quality = (record.quality ?? "medium") as string;
  const model = (record.model ?? "openai/gpt-image-1") as string;
  const name = (record.name ?? "image") as string;
  if (typeof size !== "string" || !(INPUT_SCHEMA.properties as Record<string, { enum?: string[] }>).size?.enum?.includes(size)) {
    throw new Error(`size: expected one of ${((INPUT_SCHEMA.properties as Record<string, { enum?: string[] }>).size?.enum ?? []).join(", ")}.`);
  }
  if (
    typeof quality !== "string" ||
    !((INPUT_SCHEMA.properties as Record<string, { enum?: string[] }>).quality?.enum ?? []).includes(quality)
  ) {
    throw new Error(`quality: expected one of ${((INPUT_SCHEMA.properties as Record<string, { enum?: string[] }>).quality?.enum ?? []).join(", ")}.`);
  }
  if (typeof model !== "string" || model.trim().length === 0) {
    throw new Error("model: expected a provider-prefixed model name, e.g. `openai/gpt-image-1`.");
  }
  if (typeof name !== "string" || name.trim().length === 0) {
    throw new Error("name: expected a short file base name.");
  }
  let background: string | undefined;
  if (record.background !== undefined) {
    if (typeof record.background !== "string") throw new Error("background: expected `transparent`, `opaque` or `auto`.");
    if (!["transparent", "opaque", "auto"].includes(record.background)) {
      throw new Error(`background: \`${record.background}\` is not one of transparent, opaque, auto.`);
    }
    background = record.background;
  }

  let n = 1;
  const rawN = record.n;
  if (rawN !== undefined) {
    const number = typeof rawN === "string" && rawN.trim() !== "" ? Number(rawN) : rawN;
    if (typeof number !== "number" || !Number.isInteger(number) || number < 1 || number > 10) {
      throw new Error(`n: expected an integer between 1 and 10, sent ${JSON.stringify(rawN)}.`);
    }
    n = number;
  }

  return { prompt, n, size, quality, background, model, name };
}

interface ApiImage {
  url?: string;
  b64_json?: string;
  revised_prompt?: string;
}

interface SavedImage {
  path: string;
  bytes: number;
  mimeType: string;
  data: string;
  revised_prompt?: string;
  /** True when the image was too big to preview and was saved anyway. */
  withheld: boolean;
}

function apiError(response: Response, body: string): Error {
  return new Error(
    `HTTP ${response.status} ${response.statusText} from POST ${ORCA_BASE}${ORCA_IMAGES_PATH}: ` +
      body.slice(0, 2000) +
      " — nothing was drawn.",
  );
}

/**
 * One call to the images API. The request body is the documented shape; the
 * response's per-image entries are accepted in EITHER form the gateway is
 * documented to return — `b64_json` for the OpenAI family, `data[].url` for the
 * others, fetched here so the caller's bytes and saved path are the same shape
 * whatever the model answered.
 */
async function callImagesApi(a: GenerateArgs): Promise<{ images: ApiImage[] }> {
  const { key, present } = credentialState();
  if (!present) {
    throw new Error(
      "No image credential: ORCAROUTER_API_KEY is absent from this server's environment. " +
        "It enters only through `tools.servers` in .github/atomaton/config.yaml; the image server entry's `env` " +
        "holds `ORCAROUTER_API_KEY: \"${ORCAROUTER_API_KEY}\"`, and the repository must hold a secret of that name. " +
        "Until one is set, no picture can be drawn — report this to the caller instead of retrying.",
    );
  }
  log(`generate: ${a.n} × ${a.model} @ ${a.size}/${a.quality}`);

  let response: Response;
  try {
    response = await fetch(`${ORCA_BASE}${ORCA_IMAGES_PATH}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: a.model,
        prompt: a.prompt,
        n: a.n,
        size: a.size,
        quality: a.quality,
        response_format: "b64_json",
        ...(a.background !== undefined ? { background: a.background } : {}),
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    throw new Error(
      `Could not reach the image API at ${ORCA_BASE}: ${(error as Error).message}. ` +
        "The endpoint moved, the network is down, or the request ran past its own " +
        `${Math.round(REQUEST_TIMEOUT_MS / 1000)}s limit — report which instead of retrying the same call.`,
    );
  }

  if (!response.ok) {
    let body = "";
    try {
      body = await response.text();
    } catch {}
    // The two failures a caller can act on get their own words. Everything
    // else carries enough of the gateway's own message to be told apart.
    if (response.status === 401 || response.status === 403) {
      throw new Error(
        apiError(response, body).message +
          " The credential this server was handed was refused. It is the run's own ORCAROUTER_API_KEY — " +
          "the key may be empty, expired, or out of wallet credit; report it rather than retrying.",
      );
    }
    if (response.status === 404) {
      throw new Error(apiError(response, body).message + ` The model may not serve this endpoint: ${a.model}.`);
    }
    throw apiError(response, body);
  }

  let parsed: unknown;
  try {
    parsed = await response.json();
  } catch {
    throw new Error("The image API's response was not JSON; the call did not draw anything reliable.");
  }
  const data = (parsed as { data?: unknown }).data;
  if (!Array.isArray(data) || data.length === 0) {
    throw new Error("The image API answered with no images in `data`. Nothing was drawn; the response is intact — report it.");
  }
  return { images: data as ApiImage[] };
}

/** The bytes behind one API entry: already base64 for `b64_json`, fetched for `url`. */
async function decodeEntry(entry: ApiImage): Promise<{ bytes: Uint8Array; mimeType: string; data: string }> {
  if (typeof entry.b64_json === "string" && entry.b64_json.length > 0) {
    const raw = Buffer.from(entry.b64_json, "base64");
    const mimeType = sniffMimeType(raw);
    if (!mimeType) {
      throw new Error("The image API returned bytes that are not an image format that can be shown; the base64 was kept whole.");
    }
    return { bytes: new Uint8Array(raw), mimeType, data: raw.toString("base64") };
  }
  if (typeof entry.url === "string" && entry.url.length > 0) {
    // The gateway's other images come back as a URL. Their bytes are fetched
    // here rather than handed to the caller as an address: the caller's two
    // consumers — the inline preview and `attach_file` — both want bytes or a
    // local path, and neither can follow a URL that expires.
    const response = await fetch(entry.url, { signal: AbortSignal.timeout(60_000) });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} fetching the generated image at ${entry.url}.`);
    }
    const raw = new Uint8Array(await response.arrayBuffer());
    const mimeType = sniffMimeType(raw);
    if (!mimeType) {
      throw new Error(`The response from ${entry.url} is not an image format that can be shown.`);
    }
    return { bytes: raw, mimeType, data: Buffer.from(raw).toString("base64") };
  }
  throw new Error("The image API returned an entry with neither `b64_json` nor `url` — nothing usable to show or save.");
}

/** The media type of some image bytes, read from the bytes rather than the name the API gave them. */
function sniffMimeType(bytes: Uint8Array): string {
  const starts = (...sig: number[]) => sig.every((b, i) => bytes[i] === b);
  if (starts(0x89, 0x50, 0x4e, 0x47)) return "image/png";
  if (starts(0xff, 0xd8, 0xff)) return "image/jpeg";
  if (starts(0x47, 0x49, 0x46, 0x38)) return "image/gif";
  // RIFF....WEBP — the size sits between the two markers.
  if (starts(0x52, 0x49, 0x46, 0x46) && [0x57, 0x45, 0x42, 0x50].every((b, i) => bytes[8 + i] === b)) {
    return "image/webp";
  }
  return "";
}

/** An image over this many base64 characters is saved and shipped but not
 * previewed inline: the number is the same 4,000,000 cap the machinery's
 * inline-image plumbing already uses (src/adapters/github/issue-images.ts),
 * because a tool result lives again on every later turn. A `high`-quality
 * 1024px PNG sits under it; ten of them may not. */
const PREVIEW_CAP_BYTES = 4_000_000;

/** The extensions a saved file can take, since which one the bytes take is
 * known only after the draw — a collision is looked for on the base, across
 * every extension. */
const SAVED_EXTENSIONS = ["png", "jpg", "webp", "gif"];

/**
 * Refuses a base name whose slots are already taken on disk, BEFORE the draw —
 * a refusal after the API call would discard a picture the gateway already
 * charged for. What it protects is the earlier result's own text: its paths
 * are what the model has already quoted, and what `attach_file` may still be
 * pointing at, so a second generation must not overwrite them.
 */
async function assertNameIsFree(base: string, n: number): Promise<void> {
  const taken: string[] = [];
  for (let i = 0; i < n; i++) {
    const stem = i === 0 ? base : `${base}-${i + 1}`;
    for (const ext of SAVED_EXTENSIONS) {
      const path = `${OUTPUT_DIR}/${stem}.${ext}`;
      if (await Bun.file(path).exists()) taken.push(path);
    }
  }
  if (taken.length > 0) {
    throw new Error(
      `Refusing to draw: \`${base}\` names pictures already on disk — ${taken[0]}` +
        (taken.length > 1 ? ` and ${taken.length - 1} more` : "") +
        `. A second generate must not overwrite what an earlier result quoted, so pass a ` +
        `different \`name\` for this round (e.g. \`${base}-round2\`) and call again. ` +
        `Nothing was drawn and nothing was spent.`,
    );
  }
}

function fileName(base: string, index: number, mimeType: string): string {
  const ext = EXTENSIONS[mimeType] ?? "png";
  return index === 0 ? `${base}.${ext}` : `${base}-${index + 1}.${ext}`;
}

async function generateImage(args: unknown): Promise<{ text: string; images: { type: "image"; data: string; mimeType: string }[] }> {
  const a = parseGenerateArgs(args);
  const base = safeName(a.name);
  // Before the draw, so a refusal costs nothing: after the API call it would
  // be a picture paid for and thrown away.
  await assertNameIsFree(base, a.n);
  const started = Date.now();

  const { images } = await callImagesApi(a);
  await mkdir(OUTPUT_DIR, { recursive: true });

  const saved: SavedImage[] = [];
  for (const [i, entry] of images.entries()) {
    const { bytes, mimeType, data } = await decodeEntry(entry);
    const path = `${OUTPUT_DIR}/${fileName(base, i, mimeType)}`;
    await writeFile(path, bytes);
    saved.push({
      path,
      bytes: bytes.byteLength,
      mimeType,
      data,
      withheld: data.length > PREVIEW_CAP_BYTES,
      revised_prompt: entry.revised_prompt,
    });
  }

  const lines = saved.map((s) => {
    const preview = s.withheld
      ? "not previewed inline — over the preview cap; look at the attached copy"
      : "previewed inline";
    return `- ${s.path} | ${s.mimeType}, ${(s.bytes / 1024).toFixed(0)} KB | ${preview}` +
      (s.revised_prompt ? `\n  revised_prompt: ${s.revised_prompt}` : "");
  });
  log(`generate: ${saved.length} image(s) saved, ${Date.now() - started}ms`);

  return {
    text:
      `${saved.length} image(s) drawn with ${a.model} at ${a.size}/${a.quality}.\n\n` +
      lines.join("\n") +
      `\n\nSaved under ${OUTPUT_DIR}. Attach the ones the deliverable needs with ` +
      "`attach_file` (alt text in this thread's language), and judge them from the inline preview above.",
    images: saved
      .filter((s) => !s.withheld)
      .map((s) => ({ type: "image" as const, data: s.data, mimeType: s.mimeType })),
  };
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
    name: "generate",
    description:
      "Generates images from a prompt and returns them inline (for looking) and on disk (for attaching). " +
      "Calls OrcaRouter's /v1/images/generations in OpenAI shape; the OpenAI, Google Imagen and Grok Imagine families serve that endpoint. " +
      "A call that fails names what failed — a credential, a model that does not serve the endpoint, the gateway's own error — " +
      "and failing calls draw nothing, so retrying a refused credential is calling the tool again on purpose.",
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
       * the calling client (atoma) maps a JSON-RPC error response to a one-line
       * `Failed to call tool 'x' on MCP server 'y'` and discards the cause with
       * it (observed on v0.7.0 during #775's trial), while a result's content
       * reaches the model whole. It is also what every shipped server reports
       * through the runtime's own toolkit (`serveMcpServer`'s catch), so this
       * server answers in the same shape the rest of the tree does.
       */
      const toolFailure = (message: string): Record<string, unknown> => ({
        content: [{ type: "text" as const, text: `Error: ${message}` }],
        isError: true,
      });
      if (name !== "generate") {
        return toolFailure(`Unknown tool ${String(name)} on this server. Available: generate.`);
      }
      // A tool result is MCP's `content` array — the text first, then the
      // pictures as image blocks, in the same order the text names them.
      try {
        const payload = await generateImage(args);
        return {
          content: [
            { type: "text", text: payload.text },
            ...payload.images.map((block) => ({ type: "image", data: block.data, mimeType: block.mimeType })),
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
  const { present } = credentialState();
  log(`${ORCA_BASE}${ORCA_IMAGES_PATH}, credential ORCAROUTER_API_KEY: ${present ? "present" : "absent"}`);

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
