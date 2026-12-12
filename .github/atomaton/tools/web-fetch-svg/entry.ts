/**
 * The entry the config overrides the shipped web server with (#136).
 *
 * The shipped web.ts has no argv and no patch hook: any argument bun hands it
 * is ignored, so pointing config at web.ts with arguments does nothing — which
 * is what the first cut of this fix got wrong. This entry reads the shipped
 * module as text, runs the patch over it, writes the result beside this file
 * in the OS temp dir, and imports that instead. The shipped module itself is
 * never edited, so an upgrade replaces it wholesale and this entry re-patches
 * the new source on the next start.
 */
import { mkdtempSync, writeFileSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { pathToFileURL } from "url";
import { applyPatches } from "./patch";

const machineryRoot = process.env.ATOMATON_MACHINERY_ROOT ?? ".";
const shipped = join(machineryRoot, ".github/atomaton-runtime/tools/mcp/web.ts");

const patched = applyPatches(await Bun.file(shipped).text());
const dir = mkdtempSync(join(tmpdir(), "palm-web-"));
const patchedPath = join(dir, "web-patched.ts");
writeFileSync(patchedPath, patched.code);
await import(pathToFileURL(patchedPath).href);
