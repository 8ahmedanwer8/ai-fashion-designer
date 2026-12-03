import type { FontId } from "@/lib/types";
import { estimateTextHeight } from "@/lib/agent/printAreas";
import { fontStack } from "./loaded";

/**
 * Client-side text metrics with the REAL library font, so AI-placed text gets
 * a box that actually fits it (a condensed Bebas line is half the width of the
 * same line in Archivo Black).
 */

let measureCtx: CanvasRenderingContext2D | null | undefined;

/**
 * Rendered width of one line of uppercase text. Uses an offscreen canvas with
 * the real font in the browser; falls back to an average glyph width (~0.68em
 * for bold uppercase sans) where there's no DOM or the font isn't loaded yet.
 */
export function measureTextWidth(
  text: string,
  fontSize: number,
  fontWeight = 700,
  letterSpacing = 0.02,
  font?: FontId,
): number {
  const upper = text.toUpperCase();
  const tracking = upper.length * letterSpacing * fontSize;
  if (typeof document !== "undefined") {
    if (measureCtx === undefined) {
      measureCtx = document.createElement("canvas").getContext("2d");
    }
    if (measureCtx) {
      measureCtx.font = `${fontWeight} ${fontSize}px ${fontStack(font)}`;
      return measureCtx.measureText(upper).width + tracking;
    }
  }
  return upper.length * fontSize * 0.68 + tracking;
}

export interface TextFit {
  fontSize: number;
  height: number;
}

/**
 * Fit text into a box width: shrink the font size (never grow it) until a
 * single line fits, so slogans stay on one line inside their print area
 * instead of wrapping into whatever sits below. Gives up at `minSize` and lets
 * it wrap, sizing the box height for the wrapped lines.
 */
export function fitTextBox(
  text: string,
  opts: {
    fontSize: number;
    width: number;
    fontWeight?: number;
    letterSpacing?: number;
    font?: FontId;
    minSize?: number;
  },
): TextFit {
  const { width, fontWeight, letterSpacing, font, minSize = 16 } = opts;
  let fontSize = opts.fontSize;
  const usable = width * 0.94; // breathing room at the edges
  if (!text.includes("\n")) {
    const w = measureTextWidth(text, fontSize, fontWeight, letterSpacing, font);
    if (w > usable) fontSize = Math.max(minSize, Math.floor((fontSize * usable) / w));
  }
  const oneLine =
    !text.includes("\n") &&
    measureTextWidth(text, fontSize, fontWeight, letterSpacing, font) <= width;
  const height = oneLine
    ? Math.ceil(fontSize * 1.05 + 8)
    : estimateTextHeight(text, fontSize, width, letterSpacing);
  return { fontSize, height };
}

/** Ask the browser to load every weight a set of fonts uses (fire and forget). */
export function warmFonts(fonts: { font?: FontId; fontWeight: number }[]): Promise<unknown> {
  if (typeof document === "undefined" || !document.fonts) return Promise.resolve();
  return Promise.all(
    fonts.map(({ font, fontWeight }) =>
      document.fonts.load(`${fontWeight} 32px ${fontStack(font)}`).catch(() => null),
    ),
  );
}
