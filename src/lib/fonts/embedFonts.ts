import type { DesignState, FontId } from "@/lib/types";
import { DEFAULT_FONT } from "./registry";
import { generatedFamilies } from "./loaded";

/**
 * Self-contained @font-face CSS for exports.
 *
 * An SVG rendered as an image (PNG export) or opened in another window (design
 * sheet) can't reach the page's fonts, so text silently fell back to a system
 * font. Instead we find the @font-face rules next/font already put on this
 * page, fetch those exact font files and inline them as data URLs, under the
 * same generated family names the canvas uses. Exports then render with the
 * identical fonts.
 */

const fileCache = new Map<string, Promise<string>>();

/** Fonts the design's text actually uses (always including the default). */
export function fontsUsed(design: DesignState): FontId[] {
  const ids = new Set<FontId>([DEFAULT_FONT]);
  for (const el of design.elements) {
    if (el.type === "text") ids.add(el.font ?? DEFAULT_FONT);
  }
  return Array.from(ids);
}

export async function fontFaceCss(fonts: FontId[]): Promise<string> {
  if (typeof document === "undefined") return "";
  // next/font's primary generated family per font (the "_Fallback" family is
  // a local() metric shim, nothing to embed).
  const wanted = new Set(fonts.map((f) => generatedFamilies(f)[0]));

  const faces: Promise<string | null>[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue; // cross-origin stylesheet
    }
    for (const rule of Array.from(rules)) {
      if (!(rule instanceof CSSFontFaceRule)) continue;
      const family = rule.style.getPropertyValue("font-family").trim().replace(/^['"]|['"]$/g, "");
      if (!wanted.has(family)) continue;
      // Latin is all the canvas renders (text is uppercased ASCII); skip the
      // cyrillic/greek/vietnamese subsets to keep exports small.
      const range = rule.style.getPropertyValue("unicode-range");
      if (range && !/U\+0+-0*FF\b/i.test(range)) continue;
      const url = rule.style.getPropertyValue("src").match(/url\(["']?([^"')]+)["']?\)/)?.[1];
      if (!url) continue;
      const abs = new URL(url, sheet.href ?? window.location.href).href;
      const weight = rule.style.getPropertyValue("font-weight") || "400";
      const style = rule.style.getPropertyValue("font-style") || "normal";
      faces.push(
        dataUrl(abs)
          .then(
            (data) =>
              `@font-face{font-family:'${family}';src:url(${data}) format('woff2');` +
              `font-weight:${weight};font-style:${style};}`,
          )
          .catch(() => null),
      );
    }
  }
  return (await Promise.all(faces)).filter(Boolean).join("\n");
}

function dataUrl(url: string): Promise<string> {
  let cached = fileCache.get(url);
  if (!cached) {
    cached = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`font fetch ${res.status}`);
        return res.blob();
      })
      .then(
        (blob) =>
          new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as string);
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(blob);
          }),
      );
    // Don't cache failures.
    cached.catch(() => fileCache.delete(url));
    fileCache.set(url, cached);
  }
  return cached;
}
