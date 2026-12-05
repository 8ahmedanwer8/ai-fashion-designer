import type { GarmentConstruction, GarmentType, GarmentView } from "@/lib/types";
import { panelColor, type GarmentColors } from "@/lib/agent/panels";
import { isSafeSvgPath, resolveConstruction } from "@/lib/garment/construction";
import { buildGarmentGeometry } from "@/lib/garment/geometry";

/**
 * Single source of truth for garment SVG rendering.
 *
 * Delegates all silhouette & detail geometry to `buildGarmentGeometry`, then
 * renders panels, cut-and-sew yokes, topstitching, trim stripes, hardware, and
 * clipped AI-authored custom garment parts. Shared by the live canvas
 * (`GarmentMockup.tsx`) and exports (`designToSvg.ts`).
 */

export function garmentMarkup(
  garment: GarmentType,
  view: GarmentView,
  colors: GarmentColors,
  idPrefix = "g",
  construction?: GarmentConstruction,
): string {
  const c = resolveConstruction({ garment, construction });
  const geo = buildGarmentGeometry(c, view);
  const body = safeColor(colors.garmentColor);
  const bodySeam = seamColor(body);
  const shadow = isDarkColor(body) ? "rgba(0,0,0,0.45)" : "rgba(0,0,0,0.12)";
  const shadowId = `${idPrefix}-shadow`;
  const sheenId = `${idPrefix}-sheen`;
  const torsoClipId = `${idPrefix}-clip-torso`;
  const sleevesClipId = `${idPrefix}-clip-sleeves`;
  const garmentClipId = `${idPrefix}-clip-garment`;

  const clipAttr = (clipTo?: "torso" | "sleeves" | "garment" | "none") => {
    if (clipTo === "torso") return ` clip-path="url(#${torsoClipId})"`;
    if (clipTo === "sleeves") return ` clip-path="url(#${sleevesClipId})"`;
    if (clipTo === "garment") return ` clip-path="url(#${garmentClipId})"`;
    return "";
  };

  // 1. Built-in structural panels (body, sleeves, cuffs, hood, yoke, waistband, pocket, placket, collar, drawstrings)
  const panelMarkup = geo.panels
    .map((shape) => {
      const color = panelColor(colors, shape.panel);
      const clip = clipAttr(shape.clipTo);
      if (shape.kind === "stroke") {
        const stroke = color ? safeColor(color) : bodySeam;
        return `<path data-panel="${shape.panel}" d="${shape.d}" fill="none" stroke="${stroke}" stroke-width="${shape.strokeWidth ?? 3}" stroke-linecap="round"${clip} />`;
      }
      const fill = safeColor(color ?? body);
      const fabric = `<path data-panel="${shape.panel}" d="${shape.d}" fill="${fill}" stroke="${seamColor(fill)}" stroke-width="2" stroke-linejoin="round"${clip} />`;
      return shape.sheen
        ? `${fabric}<path d="${shape.d}" fill="url(#${sheenId})" pointer-events="none"${clip} />`
        : fabric;
    })
    .join("");

  // 2. Custom cut-and-sew panels ("panel" kind) — clipped to garment silhouette
  const customParts = (c.customParts ?? []).filter(
    (p) => (p.view === "both" || p.view === view) && isSafeSvgPath(p.path),
  );
  const customPanelMarkup = customParts
    .filter((p) => p.kind === "panel")
    .map((p) => {
      const fill = safeColor(p.color ?? body);
      const clip = clipAttr(p.clipTo);
      return (
        `<path data-custom-part="${escapeAttr(p.id)}" d="${p.path}" fill="${fill}" stroke="${seamColor(fill)}" stroke-width="1.8" stroke-linejoin="round"${clip} />` +
        `<path d="${p.path}" fill="url(#${sheenId})" pointer-events="none"${clip} />`
      );
    })
    .join("");

  // 3. Structural details
  const detailsMarkup = geo.details
    .map((d) => {
      const stroke = d.stroke ? safeColor(d.stroke) : bodySeam;
      const dash = d.dasharray ? ` stroke-dasharray="${d.dasharray}"` : "";
      const clip = clipAttr(d.clipTo);
      return `<path d="${d.d}" fill="${d.fill ?? "none"}" stroke="${stroke}" stroke-width="${d.strokeWidth ?? 2.5}" stroke-linecap="round"${dash}${clip} />`;
    })
    .join("");

  // 4. Topstitching (single / double / flatlock / piping)
  let stitchMarkup = "";
  if (c.stitching.style !== "none") {
    const stitchColor = c.stitching.color
      ? safeColor(c.stitching.color)
      : isDarkColor(body)
        ? "rgba(255,255,255,0.42)"
        : "rgba(0,0,0,0.38)";

    if (c.stitching.style === "piping") {
      stitchMarkup = geo.stitchPaths
        .map(
          (d) =>
            `<path d="${d}" fill="none" stroke="${stitchColor}" stroke-width="3.2" stroke-linecap="round" />`,
        )
        .join("");
    } else if (c.stitching.style === "flatlock") {
      stitchMarkup = geo.stitchPaths
        .map(
          (d) =>
            `<path d="${d}" fill="none" stroke="${stitchColor}" stroke-width="3.5" stroke-dasharray="2 3" stroke-linecap="butt" />`,
        )
        .join("");
    } else {
      const dash = 'stroke-dasharray="5 3.5"';
      const primary = geo.stitchPaths
        .map(
          (d) =>
            `<path d="${d}" fill="none" stroke="${stitchColor}" stroke-width="1.4" ${dash} stroke-linecap="round" />`,
        )
        .join("");
      const secondary =
        c.stitching.style === "double"
          ? geo.doubleStitchPaths
              .map(
                (d) =>
                  `<path d="${d}" fill="none" stroke="${stitchColor}" stroke-width="1.4" ${dash} stroke-linecap="round" />`,
              )
              .join("")
          : "";
      stitchMarkup = primary + secondary;
    }
  }

  // 5. Trim stripes / binding
  let trimMarkup = "";
  if (c.trim.style !== "none" && geo.trimPaths.length) {
    const trimColor = c.trim.color
      ? safeColor(c.trim.color)
      : isDarkColor(body)
        ? "#f5f5f4"
        : "#18181b";
    trimMarkup = geo.trimPaths
      .map(
        (t) =>
          `<path d="${t.d}" fill="none" stroke="${trimColor}" stroke-width="${t.strokeWidth ?? 3}" stroke-linecap="round" />`,
      )
      .join("");
  }

  // 6. Hardware (zipper teeth, puller, buttons, snaps, eyelets)
  const hwColor = c.hardwareColor
    ? safeColor(c.hardwareColor)
    : isDarkColor(body)
      ? "#d4d4d8"
      : "#27272a";
  const hardwareMarkup = geo.hardware
    .map((h) => {
      const fill = h.fill === "current" ? hwColor : h.fill ?? "none";
      const dash = h.dasharray ? ` stroke-dasharray="${h.dasharray}"` : "";
      return `<path d="${h.d}" fill="${fill}" stroke="${hwColor}" stroke-width="${h.strokeWidth ?? 1.5}" stroke-linecap="round"${dash} />`;
    })
    .join("");

  // 7. Custom stitch / trim paths
  const customOverlayMarkup = customParts
    .filter((p) => p.kind !== "panel")
    .map((p) => {
      const stroke = safeColor(
        p.color ?? (isDarkColor(body) ? "rgba(255,255,255,0.55)" : "rgba(0,0,0,0.45)"),
      );
      const sw = p.strokeWidth ?? (p.kind === "stitch" ? 1.8 : 4);
      const dash = p.dashed || p.kind === "stitch" ? ' stroke-dasharray="5 3.5"' : "";
      const clip = clipAttr(p.clipTo);
      return `<path data-custom-part="${escapeAttr(p.id)}" d="${p.path}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round"${dash}${clip} />`;
    })
    .join("");

  const sleevesClipContent = geo.sleevesClipPaths.map((d) => `<path d="${d}" />`).join("");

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
    `<clipPath id="${torsoClipId}"><path d="${geo.torsoClipPath}" /></clipPath>` +
    `<clipPath id="${sleevesClipId}">${sleevesClipContent}</clipPath>` +
    `<clipPath id="${garmentClipId}"><path d="${geo.torsoClipPath}" />${sleevesClipContent}</clipPath>` +
    `</defs>` +
    `<g filter="url(#${shadowId})">${panelMarkup}${customPanelMarkup}${detailsMarkup}${stitchMarkup}${trimMarkup}${hardwareMarkup}${customOverlayMarkup}</g>`
  );
}

function escapeAttr(s: string): string {
  return s.replace(/[^a-zA-Z0-9_-]/g, "_");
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
