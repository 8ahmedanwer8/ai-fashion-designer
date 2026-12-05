import type { GarmentConstruction, GarmentType, GarmentView } from "@/lib/types";
import { resolveConstruction } from "@/lib/garment/construction";
import { getTorsoMetrics } from "@/lib/garment/geometry";

/**
 * Named print areas — computed dynamically from the garment's construction
 * geometry (fit, collar/hood height, waistband, pockets) so cropped/oversized
 * silhouettes and pocketed garments always have accurate print bounds.
 */

export type PrintAreaId =
  | "front-center"
  | "left-chest"
  | "front-neck"
  | "back-center"
  | "back-neck";

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PrintArea {
  id: PrintAreaId;
  /** Human-readable name (overlay label). */
  label: string;
  view: GarmentView;
  /** What this placement is for, in words the LLM understands. */
  description: string;
  /** Resolved rectangle for the given garment + construction. */
  rect: Rect;
}

interface AreaMeta {
  id: PrintAreaId;
  label: string;
  view: GarmentView;
  description: string;
}

const AREA_META: AreaMeta[] = [
  {
    id: "front-center",
    label: "Front Center",
    view: "front",
    description: "large chest print, centered on the front",
  },
  {
    id: "left-chest",
    label: "Left Chest",
    view: "front",
    description: "small logo, upper-left of the chest",
  },
  {
    id: "front-neck",
    label: "Front Neck",
    view: "front",
    description: "tiny text just under the front collar",
  },
  {
    id: "back-center",
    label: "Back Center",
    view: "back",
    description: "large back print, centered on the back",
  },
  {
    id: "back-neck",
    label: "Back Neck",
    view: "back",
    description: "small text just under the back collar",
  },
];

/** All valid area ids (for validating untrusted model output). */
export const PRINT_AREA_IDS: ReadonlySet<string> = new Set(
  AREA_META.map((a) => a.id),
);

function computeAreaRect(
  id: PrintAreaId,
  garment: GarmentType,
  construction?: GarmentConstruction,
): Rect {
  const c = resolveConstruction({ garment, construction });
  const m = getTorsoMetrics(c);
  const { cx, topY, bottomY, chestHalf, waistbandH } = m;

  const usableBottom = bottomY - waistbandH - 18;
  const hasLowerPocket = c.pocket === "kangaroo" || c.pocket === "split-kangaroo";
  const frontBottom = hasLowerPocket ? usableBottom - 96 : usableBottom - 44;

  const collarClearFront = c.collar === "hood" ? 86 : c.collar === "vneck" ? 72 : 56;
  const collarClearBack = c.collar === "hood" ? 64 : 38;

  const frontWidth = Math.min(240, Math.round(chestHalf * 1.56));
  const backWidth = Math.min(260, Math.round(chestHalf * 1.72));

  switch (id) {
    case "front-center": {
      const y = topY + collarClearFront + 32;
      const height = Math.max(110, Math.min(230, frontBottom - y));
      return { x: Math.round(cx - frontWidth / 2), y: Math.round(y), width: frontWidth, height: Math.round(height) };
    }
    case "left-chest": {
      const y = topY + collarClearFront + 18;
      const x = Math.round(cx - chestHalf + 18);
      return { x, y: Math.round(y), width: 85, height: 70 };
    }
    case "front-neck": {
      const y = topY + collarClearFront - 14;
      return { x: cx - 50, y: Math.round(y), width: 100, height: 32 };
    }
    case "back-center": {
      const y = topY + collarClearBack + 48;
      const height = Math.max(120, Math.min(265, usableBottom - 30 - y));
      return { x: Math.round(cx - backWidth / 2), y: Math.round(y), width: backWidth, height: Math.round(height) };
    }
    case "back-neck": {
      const y = topY + collarClearBack;
      return { x: cx - 50, y: Math.round(y), width: 100, height: 32 };
    }
  }
}

/** Resolve an area id to its garment- and construction-specific rectangle. */
export function findArea(
  id: PrintAreaId,
  garment: GarmentType,
  construction?: GarmentConstruction,
): PrintArea | null {
  const def = AREA_META.find((a) => a.id === id);
  if (!def) return null;
  return {
    ...def,
    rect: computeAreaRect(def.id, garment, construction),
  };
}

/** All areas available for a garment + view (canvas overlay uses this). */
export function getPrintAreas(
  garment: GarmentType,
  view: GarmentView,
  construction?: GarmentConstruction,
): PrintArea[] {
  return AREA_META.filter((a) => a.view === view).map((a) =>
    findArea(a.id, garment, construction)!,
  );
}

/**
 * Placement for a TEXT element in an area: the element spans the area's full
 * width (rendered centered via textAlign) and is vertically centered based on
 * the estimated text height.
 */
export function textAreaPlacement(
  area: PrintArea,
  estimatedHeight: number,
): { x: number; y: number; width: number } {
  const r = area.rect;
  return {
    x: r.x,
    y: r.y + Math.max(0, Math.round((r.height - estimatedHeight) / 2)),
    width: r.width,
  };
}

export function estimateTextHeight(
  text: string,
  fontSize: number,
  width: number,
  letterSpacing = 0.02,
): number {
  const charWidth = fontSize * (0.62 + letterSpacing);
  const perLine = Math.max(1, Math.floor(width / charWidth));
  let lines = 0;
  for (const para of text.toUpperCase().split("\n")) {
    let current = 0;
    lines += 1;
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const len = word.length;
      if (current === 0) current = len;
      else if (current + 1 + len <= perLine) current += 1 + len;
      else {
        lines += 1;
        current = len;
      }
      while (current > perLine) {
        lines += 1;
        current -= perLine;
      }
    }
  }
  return Math.ceil(lines * fontSize * 1.05 + 8);
}

export function graphicAreaPlacement(
  area: PrintArea,
  size?: number,
): { x: number; y: number; size: number } {
  const r = area.rect;
  const fit = Math.min(r.width, r.height);
  const s = size !== undefined ? Math.min(size, fit) : fit;
  return {
    size: Math.round(s),
    x: Math.round(r.x + (r.width - s) / 2),
    y: Math.round(r.y + (r.height - s) / 2),
  };
}

export function findContainingPrintArea(
  box: Rect,
  garment: GarmentType,
  view: GarmentView,
  construction?: GarmentConstruction,
): PrintArea | null {
  return (
    getPrintAreas(garment, view, construction).find((area) =>
      rectsIntersect(box, area.rect),
    ) ?? null
  );
}

export function intersectsAnyPrintArea(
  box: Rect,
  garment: GarmentType,
  view: GarmentView,
  construction?: GarmentConstruction,
): boolean {
  return findContainingPrintArea(box, garment, view, construction) !== null;
}

export function rectsIntersect(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}
