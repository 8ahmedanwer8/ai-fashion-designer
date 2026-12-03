import type { GarmentType, GarmentView, PanelId } from "@/lib/types";
import { panelColor, type GarmentColors } from "@/lib/agent/panels";

/**
 * Single source of truth for garment geometry AND its SVG rendering.
 *
 * The garment is a stack of named panels (see lib/agent/panels.ts), each
 * filled with its own color. Both the on-screen mockup (GarmentMockup.tsx) and
 * the export pipeline (designToSvg.ts) render through `garmentMarkup`, so an
 * exported PNG always matches the canvas, colorways included.
 * Everything is expressed in the canvas's logical 600x700 coordinate space.
 */

export interface PanelShape {
  panel: PanelId;
  d: string;
  /** "stroke" panels (drawstrings) are lines colored by the panel color. */
  kind: "fill" | "stroke";
  /** Apply the soft fabric sheen on top (large fabric areas). */
  sheen?: boolean;
}

export interface GarmentGeometry {
  /** Panel shapes in paint order (back to front). */
  panels: PanelShape[];
  /** Seam lines drawn over everything, in the body's seam color. */
  details: string[];
}

// --- t-shirt -------------------------------------------------------------

const TSHIRT_TORSO =
  "M180 150 L420 150 L440 280 L440 560 Q440 580 420 580 " +
  "L180 580 Q160 580 160 560 L160 280 Z";
const TSHIRT_SLEEVE_L = "M180 150 L120 175 L70 250 L110 300 L160 280 Z";
const TSHIRT_SLEEVE_R = "M420 150 L480 175 L530 250 L490 300 L440 280 Z";
const TSHIRT_COLLAR_FRONT = "M248 150 Q300 197 352 150 L338 150 Q300 181 262 150 Z";
const TSHIRT_COLLAR_BACK = "M248 150 Q300 174 352 150 L338 150 Q300 164 262 150 Z";

// --- hoodie --------------------------------------------------------------

// Long raglan-ish sleeves down to ribbed cuffs, so the hoodie reads as a
// hoodie rather than a t-shirt with a hood.
const HOODIE_TORSO =
  "M175 200 L425 200 L435 340 L435 590 Q435 612 412 612 " +
  "L188 612 Q165 612 165 590 L165 340 Z";
const HOODIE_SLEEVE_L =
  "M175 200 L112 222 Q78 300 62 400 L48 548 L106 556 L128 420 L165 340 Z";
const HOODIE_SLEEVE_R =
  "M425 200 L488 222 Q522 300 538 400 L552 548 L494 556 L472 420 L435 340 Z";
const HOODIE_CUFF_L = "M49.7 530 L108.9 538 L106 556 L48 548 Z";
const HOODIE_CUFF_R = "M550.3 530 L491.1 538 L494 556 L552 548 Z";
const HOODIE_HOOD =
  "M205 205 Q300 120 395 205 Q360 245 300 248 Q240 245 205 205 Z";
const HOODIE_WAISTBAND =
  "M171 586 L429 586 Q435 586 435 592 L435 606 Q435 612 429 612 " +
  "L171 612 Q165 612 165 606 L165 592 Q165 586 171 586 Z";
const HOODIE_POCKET = "M230 470 L370 470 L350 545 L250 545 Z";
const HOODIE_DRAWSTRINGS = "M278 235 L278 300 M322 235 L322 300";

export function getGarmentGeometry(
  garment: GarmentType,
  view: GarmentView,
): GarmentGeometry {
  if (garment === "tshirt") {
    return {
      panels: [
        { panel: "sleeves", d: TSHIRT_SLEEVE_L, kind: "fill", sheen: true },
        { panel: "sleeves", d: TSHIRT_SLEEVE_R, kind: "fill", sheen: true },
        { panel: "body", d: TSHIRT_TORSO, kind: "fill", sheen: true },
        {
          panel: "collar",
          d: view === "front" ? TSHIRT_COLLAR_FRONT : TSHIRT_COLLAR_BACK,
          kind: "fill",
        },
      ],
      details: [],
    };
  }

  const panels: PanelShape[] = [
    // Hood sits behind the body; only its crown shows above the shoulders.
    { panel: "hood", d: HOODIE_HOOD, kind: "fill" },
    { panel: "sleeves", d: HOODIE_SLEEVE_L, kind: "fill", sheen: true },
    { panel: "sleeves", d: HOODIE_SLEEVE_R, kind: "fill", sheen: true },
    { panel: "cuffs", d: HOODIE_CUFF_L, kind: "fill" },
    { panel: "cuffs", d: HOODIE_CUFF_R, kind: "fill" },
    { panel: "body", d: HOODIE_TORSO, kind: "fill", sheen: true },
    { panel: "waistband", d: HOODIE_WAISTBAND, kind: "fill" },
  ];
  if (view === "front") {
    panels.push(
      { panel: "pocket", d: HOODIE_POCKET, kind: "fill" },
      { panel: "drawstrings", d: HOODIE_DRAWSTRINGS, kind: "stroke" },
    );
  }
  return {
    panels,
    // Back view: the hood's lower edge drapes over the shoulders.
    details: view === "back" ? ["M205 205 Q300 150 395 205"] : [],
  };
}

/**
 * Render the garment as SVG markup (defs + one group), for embedding inside an
 * <svg> of the canvas's 600x700 viewBox. `idPrefix` keeps filter/gradient ids
 * unique if several garments share a document.
 */
export function garmentMarkup(
  garment: GarmentType,
  view: GarmentView,
  colors: GarmentColors,
  idPrefix = "g",
): string {
  const geo = getGarmentGeometry(garment, view);
  const body = safeColor(colors.garmentColor);
  const bodySeam = seamColor(body);
  const shadow = isDarkColor(body) ? "rgba(0,0,0,0.45)" : "rgba(0,0,0,0.12)";
  const shadowId = `${idPrefix}-shadow`;
  const sheenId = `${idPrefix}-sheen`;

  const shapes = geo.panels
    .map((shape) => {
      const color = panelColor(colors, shape.panel);
      if (shape.kind === "stroke") {
        const stroke = color ? safeColor(color) : bodySeam;
        return `<path data-panel="${shape.panel}" d="${shape.d}" fill="none" stroke="${stroke}" stroke-width="3" stroke-linecap="round" />`;
      }
      const fill = safeColor(color ?? body);
      const fabric = `<path data-panel="${shape.panel}" d="${shape.d}" fill="${fill}" stroke="${seamColor(fill)}" stroke-width="2" stroke-linejoin="round" />`;
      return shape.sheen
        ? `${fabric}<path d="${shape.d}" fill="url(#${sheenId})" pointer-events="none" />`
        : fabric;
    })
    .join("");

  const details = geo.details
    .map((d) => `<path d="${d}" fill="none" stroke="${bodySeam}" stroke-width="3" />`)
    .join("");

  return (
    `<defs>` +
    `<filter id="${shadowId}" x="-20%" y="-20%" width="140%" height="140%">` +
    `<feDropShadow dx="0" dy="24" stdDeviation="40" flood-color="${shadow}" flood-opacity="0.9" />` +
    `</filter>` +
    `<linearGradient id="${sheenId}" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0%" stop-color="#ffffff" stop-opacity="0.07" />` +
    `<stop offset="55%" stop-color="#ffffff" stop-opacity="0" />` +
    `<stop offset="100%" stop-color="#000000" stop-opacity="0.08" />` +
    `</linearGradient>` +
    `</defs>` +
    `<g filter="url(#${shadowId})">${shapes}${details}</g>`
  );
}

/**
 * Colors end up inside SVG markup, and imported files are untrusted: allow only
 * hex, rgb()/rgba() and plain color keywords.
 */
export function safeColor(color: string): string {
  const c = color.trim();
  if (/^#[0-9a-f]{3,8}$/i.test(c)) return c;
  if (/^rgba?\(\s*[\d.\s,%]+\)$/i.test(c)) return c;
  if (/^[a-z]{3,20}$/i.test(c)) return c;
  return "#888888";
}

/** Perceived-luminance check used to pick contrasting seam colors. */
export function isDarkColor(color: string): boolean {
  let c = color.trim().replace("#", "");
  if (c.length === 3) c = c.split("").map((ch) => ch + ch).join("");
  if (!/^[0-9a-f]{6}/i.test(c)) return true;
  const r = parseInt(c.slice(0, 2), 16);
  const g = parseInt(c.slice(2, 4), 16);
  const b = parseInt(c.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.5;
}

export function seamColor(color: string): string {
  return isDarkColor(color) ? "rgba(255,255,255,0.14)" : "rgba(0,0,0,0.18)";
}
