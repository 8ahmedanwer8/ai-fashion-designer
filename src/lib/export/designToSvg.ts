import type { DesignElement, DesignState, GarmentView } from "@/lib/types";
import { CANVAS_HEIGHT, CANVAS_WIDTH } from "@/lib/store/designStore";
import { colorsOf } from "@/lib/agent/panels";
import { fontStack } from "@/lib/fonts/loaded";
import { garmentMarkup } from "./garmentSvg";
import { embroideryFilterMarkup } from "./embroideryFilter";

/** XML-escape text content for safe SVG embedding. */
function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** Element markup, rotated around its box center like the canvas. */
const EXPORT_EMBROIDERY_FILTER = "export-embroidery";

function renderElement(el: DesignElement): string {
  let markup = renderElementBody(el);
  if (el.technique === "embroidery") {
    markup = `<g filter="url(#${EXPORT_EMBROIDERY_FILTER})">${markup}</g>`;
  }
  if (!el.rotation) return markup;
  const cx = el.x + el.width / 2;
  const cy = el.y + el.height / 2;
  return `<g transform="rotate(${el.rotation} ${cx} ${cy})">${markup}</g>`;
}

function renderElementBody(el: DesignElement): string {
  if (el.type === "image") {
    // src is a base64 data URL, embeds directly.
    return `<image x="${el.x}" y="${el.y}" width="${el.width}" height="${el.height}" href="${el.src}" preserveAspectRatio="xMidYMid meet" />`;
  }

  // Text: SVG text is baseline-anchored, so emulate the DOM's centered box.
  const anchor =
    el.textAlign === "center" ? "middle" : el.textAlign === "right" ? "end" : "start";
  const tx =
    el.textAlign === "center"
      ? el.x + el.width / 2
      : el.textAlign === "right"
        ? el.x + el.width
        : el.x;
  // Vertically center within the element box.
  const ty = el.y + el.height / 2 + el.fontSize * 0.35;
  const letterSpacingPx = el.letterSpacing * el.fontSize;

  return (
    `<text x="${tx}" y="${ty}" ` +
    `font-family="${escapeXml(fontStack(el.font))}" ` +
    `font-size="${el.fontSize}" font-weight="${el.fontWeight}" ` +
    `letter-spacing="${letterSpacingPx}" ` +
    `fill="${el.color}" text-anchor="${anchor}" ` +
    `style="text-transform:uppercase">${escapeXml(el.text)}</text>`
  );
}

interface DesignSvgOptions {
  /** Override which view to render (defaults to design.view). */
  view?: GarmentView;
  /** Draw a backdrop rectangle (useful for PNG so it isn't transparent). */
  background?: string | null;
  /**
   * Inlined @font-face CSS (see fonts/embedFonts) so text renders in its real
   * font even where the page's fonts aren't reachable.
   */
  fontCss?: string;
}

/**
 * Render the full design (garment + the elements for one view) to a
 * standalone SVG string. Shared by PNG export and the design sheet.
 */
export function designToSvg(
  design: DesignState,
  options: DesignSvgOptions = {},
): string {
  const view = options.view ?? design.view;
  const { background = null, fontCss = "" } = options;
  const elements = design.elements
    .filter((el) => el.view === view)
    .sort((a, b) => a.zIndex - b.zIndex)
    .map(renderElement)
    .join("\n    ");

  const bg = background
    ? `<rect width="${CANVAS_WIDTH}" height="${CANVAS_HEIGHT}" fill="${background}" />`
    : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CANVAS_WIDTH}" height="${CANVAS_HEIGHT}" viewBox="0 0 ${CANVAS_WIDTH} ${CANVAS_HEIGHT}">
  <defs>${fontCss ? `<style>${fontCss}</style>` : ""}${
    design.elements.some((el) => el.view === view && el.technique === "embroidery")
      ? embroideryFilterMarkup(EXPORT_EMBROIDERY_FILTER)
      : ""
  }</defs>
  ${bg}
  ${garmentMarkup(design.garment, view, colorsOf(design), "export-garment", design.construction)}
  <g>
    ${elements}
  </g>
</svg>`;
}
