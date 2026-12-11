/**
 * Types for `@resvg/resvg-js`, declared rather than depended on.
 *
 * The package is not a build-time dependency and deliberately is not one: it is a
 * native N-API binding that a JavaScript bundler cannot carry, so it is installed
 * on the runner from `tools.packages.bun` in `.github/atomaton/config.yaml`
 * instead — the same arrangement `@huggingface/transformers` has, and the same
 * reason. Adding it to `package.json` would put a platform binary into every CI
 * run to type-check one class.
 *
 * So the shape is written here instead, covering only what
 * `.github/atomaton/scripts/mcp/svg.ts` uses. If that file starts using more of
 * the library, this grows with it — and if the two ever disagree, the failure
 * shows up at the first render rather than at compile time. That is the trade
 * being made.
 */
declare module "@resvg/resvg-js" {
  /** How the painted image is sized. `width` is the mode the render tool uses. */
  export type ResvgFitTo =
    | { mode: "original" }
    | { mode: "width"; value: number }
    | { mode: "height"; value: number }
    | { mode: "zoom"; value: number };

  export interface ResvgRenderOptions {
    fitTo?: ResvgFitTo;
    /** A CSS colour painted behind the drawing; omitted means transparent. */
    background?: string;
  }

  /** The painted image: its pixel size, and the bytes of one PNG encoding of it. */
  export interface RenderedImage {
    readonly width: number;
    readonly height: number;
    asPng(): Uint8Array;
  }

  export class Resvg {
    constructor(svg: string | Uint8Array, options?: ResvgRenderOptions | null);
    render(): RenderedImage;
  }
}
