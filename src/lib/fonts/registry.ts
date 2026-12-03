import type { FontId } from "@/lib/types";

/**
 * The font library — plain data, safe to import on the server (system prompt,
 * validator) and the client. The actual font files are loaded by
 * `lib/fonts/loaded.ts` (next/font); the AI only ever names an id from here.
 */

export interface FontDef {
  id: FontId;
  label: string;
  /** What it's for, in words the LLM (and the picker tooltip) understand. */
  description: string;
  /** Weights the font actually ships; anything else gets snapped. */
  weights: number[];
  /** Generic CSS fallback family. */
  fallback: "sans-serif" | "serif" | "monospace" | "cursive";
}

export const FONTS: FontDef[] = [
  { id: "inter", label: "Inter", description: "clean modern sans; neutral default", weights: [400, 500, 600, 700, 800, 900], fallback: "sans-serif" },
  { id: "bebas-neue", label: "Bebas Neue", description: "tall condensed all-caps display; streetwear headlines", weights: [400], fallback: "sans-serif" },
  { id: "anton", label: "Anton", description: "heavy condensed impact type; loud slogans", weights: [400], fallback: "sans-serif" },
  { id: "oswald", label: "Oswald", description: "sporty condensed sans; team names and numbers", weights: [400, 500, 600, 700], fallback: "sans-serif" },
  { id: "graduate", label: "Graduate", description: "collegiate varsity block letters", weights: [400], fallback: "serif" },
  { id: "archivo-black", label: "Archivo Black", description: "chunky wide grotesk; bold minimal logos", weights: [400], fallback: "sans-serif" },
  { id: "permanent-marker", label: "Permanent Marker", description: "hand-drawn marker; DIY, street, graffiti feel", weights: [400], fallback: "cursive" },
  { id: "playfair", label: "Playfair Display", description: "high-contrast elegant serif; premium, luxury", weights: [400, 500, 600, 700, 800, 900], fallback: "serif" },
  { id: "space-mono", label: "Space Mono", description: "techy monospace; cyber, code aesthetic", weights: [400, 700], fallback: "monospace" },
  { id: "blackletter", label: "UnifrakturMaguntia", description: "gothic blackletter; metal, old-english streetwear", weights: [400], fallback: "serif" },
];

export const DEFAULT_FONT: FontId = "inter";

export const FONT_IDS: ReadonlySet<string> = new Set(FONTS.map((f) => f.id));

/** Loose names users and models reach for. */
const ALIASES: Record<string, FontId> = {
  bebas: "bebas-neue",
  condensed: "bebas-neue",
  impact: "anton",
  varsity: "graduate",
  college: "graduate",
  collegiate: "graduate",
  archivo: "archivo-black",
  marker: "permanent-marker",
  "hand drawn": "permanent-marker",
  handwritten: "permanent-marker",
  graffiti: "permanent-marker",
  playfair: "playfair",
  "playfair display": "playfair",
  serif: "playfair",
  mono: "space-mono",
  monospace: "space-mono",
  unifraktur: "blackletter",
  unifrakturmaguntia: "blackletter",
  gothic: "blackletter",
  "old english": "blackletter",
  fraktur: "blackletter",
  sans: "inter",
  default: "inter",
};

/** Normalize a font name from untrusted input; null if unrecognized. */
export function normalizeFont(raw: unknown): FontId | null {
  if (typeof raw !== "string") return null;
  const key = raw.trim().toLowerCase().replace(/[_]+/g, " ");
  const dashed = key.replace(/\s+/g, "-");
  if (FONT_IDS.has(dashed)) return dashed as FontId;
  const byLabel = FONTS.find((f) => f.label.toLowerCase() === key);
  if (byLabel) return byLabel.id;
  return ALIASES[key] ?? null;
}

export function getFont(id: FontId | undefined): FontDef {
  return FONTS.find((f) => f.id === id) ?? FONTS[0];
}

/** Snap a requested weight to the nearest one the font actually has. */
export function snapWeight(font: FontId | undefined, weight: number): number {
  const { weights } = getFont(font);
  return weights.reduce((best, w) =>
    Math.abs(w - weight) < Math.abs(best - weight) ? w : best,
  );
}
