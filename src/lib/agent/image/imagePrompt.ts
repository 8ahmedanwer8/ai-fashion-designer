/**
 * Refines a raw user request into a clean, model-ready image prompt.
 *
 * In mock mode this is a lightweight local cleanup (the example flow:
 * "Generate a chrome cyberpunk cricket logo for the back" -> a focused subject
 * prompt). A real text model can produce richer prompts via the /api/agent
 * route, but generation must work fully offline, so we keep a solid local
 * fallback here.
 */
import type { GarmentType } from "@/lib/types";
import { GARMENT_LABELS } from "@/lib/garment/construction";

export interface PrintContext {
  garment: GarmentType;
  /** Hex color of the panel the art is printed on. */
  fabricColor: string;
  /** Human placement, e.g. "back center". */
  placement?: string;
  /** Embroidered art needs flat colors and bold shapes. */
  technique?: "print" | "embroidery";
}

export function buildImagePrompt(userRequest: string, ctx?: PrintContext): string {
  let p = userRequest.trim();

  // Strip the imperative + placement boilerplate so the subject is the focus.
  p = p.replace(
    /\b(please|can you|could you|generate|create|make|design|add|put|place|draw)\b/gi,
    " ",
  );
  p = p.replace(
    /\b(for|on|to|onto)\s+(the\s+)?(back|front|chest|garment|hoodie|t-?shirt|tee|left chest|right chest)\b/gi,
    " ",
  );
  p = p.replace(/\b(a|an|the)\b/gi, " ");
  p = p.replace(/\s+/g, " ").trim();

  if (!p) p = "abstract graphic";
  if (!ctx) {
    return `${p}, high-detail vector-style graphic, centered composition, isolated on a plain flat background, suitable for apparel print`;
  }

  // Garment-aware: the model designs FOR the fabric, and returns the art on a
  // flat key background (black for dark fabric, white for light) that the
  // client cuts away (lib/image/removeBackground). Leftover edge pixels then
  // sit close to the fabric color instead of haloing.
  const dark = isDark(ctx.fabricColor);
  const fabric = `${describeColor(ctx.fabricColor)} (${ctx.fabricColor})`;
  const garment = (GARMENT_LABELS[ctx.garment] ?? ctx.garment).toLowerCase();
  const key = dark ? "pure black (#000000)" : "pure white (#FFFFFF)";
  const method =
    ctx.technique === "embroidery"
      ? `designed to be EMBROIDERED, drawn as clean FLAT vector artwork: solid color areas only, at most 6 colors, ` +
        `bold simple shapes with thick outlines, no gradients, no shading, no thin lines, no small text. ` +
        `Do NOT draw stitches, thread texture, fabric or any embroidery effect: the stitching is applied afterwards. ` +
        `Colors chosen to stand out on that fabric. `
      : `bold, clean, high-contrast colors chosen to stand out on that fabric, crisp edges suitable for screen printing. `;
  return (
    `${p}. Apparel ${ctx.technique === "embroidery" ? "embroidery" : "print"} artwork for the ${ctx.placement ?? "front"} of a ${fabric} ${garment}: ` +
    method +
    `One isolated graphic, centered, filling most of the frame, on a perfectly flat solid ${key} background: ` +
    `no scene, no texture, no gradient, no shadow, no frame, no border, no garment mockup, ` +
    `and no square or rectangular panel behind the subject; the subject's own silhouette is the edge of the print.`
  );
}

/** Rough perceived darkness (mirrors garmentSvg.isDarkColor, no import cycle). */
function isDark(hex: string): boolean {
  const c = hex.replace("#", "");
  const full = c.length === 3 ? c.split("").map((x) => x + x).join("") : c;
  if (!/^[0-9a-f]{6}$/i.test(full)) return true;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.5;
}

/** "dark green", "light grey", ... — words an image model understands. */
export function describeColor(hex: string): string {
  const c = hex.replace("#", "");
  const full = c.length === 3 ? c.split("").map((x) => x + x).join("") : c;
  if (!/^[0-9a-f]{6}$/i.test(full)) return "colored";
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const sat = max === min ? 0 : (max - min) / (1 - Math.abs(2 * l - 1));
  const tone = l < 0.25 ? "dark " : l > 0.75 ? "light " : "";
  if (sat < 0.15) return l < 0.12 ? "black" : l > 0.92 ? "white" : `${tone}grey`;
  let hue = 0;
  if (max === r) hue = ((g - b) / (max - min)) % 6;
  else if (max === g) hue = (b - r) / (max - min) + 2;
  else hue = (r - g) / (max - min) + 4;
  hue = (hue * 60 + 360) % 360;
  const names: [number, string][] = [
    [15, "red"], [45, "orange"], [70, "yellow"], [160, "green"], [200, "teal"],
    [255, "blue"], [290, "purple"], [335, "pink"], [360, "red"],
  ];
  const name = names.find(([limit]) => hue < limit)![1];
  return `${tone}${name}`;
}

/** Detect which view the user wants the graphic placed on. */
export function detectGenerationView(
  userRequest: string,
): "front" | "back" | null {
  const msg = userRequest.toLowerCase();
  if (/\bback\b/.test(msg) && !/background/.test(msg)) return "back";
  if (/\b(front|chest)\b/.test(msg)) return "front";
  return null;
}

/**
 * Does this message ask to GENERATE new artwork (vs. a cheap canvas edit)?
 * Generation is expensive, so we only trigger it on explicit intent.
 */
export function isGenerationRequest(userRequest: string): boolean {
  const msg = userRequest.toLowerCase();
  const subject =
    "(graphic|art|artwork|logo|image|illustration|design|print|picture|pattern)";
  // Strong verbs always mean "produce new artwork".
  if (new RegExp(`\\b(generate|create|draw|design)\\b[\\w\\s]*\\b${subject}\\b`).test(msg)) {
    return true;
  }
  // "make" is ambiguous ("make this a black hoodie with a small logo" is a
  // garment edit). Only treat it as generation when it directly introduces the
  // artwork: "make a/an/me a ... logo", with no garment noun in between.
  return new RegExp(
    `\\bmake\\s+(?:me\\s+)?(?:a|an)\\b(?:(?!hoodie|t-?shirt|tee|garment)[\\w\\s])*\\b${subject}\\b`,
  ).test(msg);
}
