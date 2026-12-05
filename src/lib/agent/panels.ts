import type {
  DesignState,
  GarmentConstruction,
  GarmentType,
  GarmentView,
  PanelColors,
  PanelId,
} from "@/lib/types";
import { resolveConstruction } from "@/lib/garment/construction";

/**
 * Garment panels — the structural model of the garment itself.
 *
 * Panels are derived dynamically from the garment's active `GarmentConstruction`
 * so adding a yoke, pocket, cuffs, waistband, or placket immediately exposes it
 * as a colorable panel for both the AI and the manual UI.
 */

export interface PanelDef {
  id: PanelId;
  label: string;
  /** Words the LLM understands, for the system prompt. */
  description: string;
  /** Views the panel is visible in. */
  views: GarmentView[];
}

const ALL_PANEL_DEFS: Record<PanelId, PanelDef> = {
  body: { id: "body", label: "Body", description: "main torso fabric (the base color)", views: ["front", "back"] },
  sleeves: { id: "sleeves", label: "Sleeves", description: "both sleeves", views: ["front", "back"] },
  cuffs: { id: "cuffs", label: "Cuffs", description: "sleeve cuffs", views: ["front", "back"] },
  hood: { id: "hood", label: "Hood", description: "the hood", views: ["front", "back"] },
  collar: { id: "collar", label: "Collar", description: "neckline / collar band", views: ["front", "back"] },
  yoke: { id: "yoke", label: "Yoke", description: "cut-and-sew yoke / color-block panel", views: ["front", "back"] },
  placket: { id: "placket", label: "Placket", description: "front button placket or zipper tape", views: ["front"] },
  waistband: { id: "waistband", label: "Waistband", description: "ribbed hem at the bottom", views: ["front", "back"] },
  pocket: { id: "pocket", label: "Pocket", description: "front pocket(s)", views: ["front"] },
  drawstrings: { id: "drawstrings", label: "Drawstrings", description: "hood drawstrings", views: ["front"] },
};

export const PANEL_IDS: ReadonlySet<string> = new Set<PanelId>(
  Object.keys(ALL_PANEL_DEFS) as PanelId[],
);

/** Loose names users and models reach for, mapped onto real panel ids. */
const ALIASES: Record<string, PanelId> = {
  torso: "body",
  base: "body",
  main: "body",
  garment: "body",
  sleeve: "sleeves",
  arms: "sleeves",
  cuff: "cuffs",
  "sleeve cuffs": "cuffs",
  rib: "cuffs",
  hoodie: "body",
  "hood lining": "hood",
  hem: "waistband",
  "bottom band": "waistband",
  band: "waistband",
  "kangaroo pocket": "pocket",
  pockets: "pocket",
  "chest pocket": "pocket",
  strings: "drawstrings",
  drawstring: "drawstrings",
  "hood strings": "drawstrings",
  laces: "drawstrings",
  neck: "collar",
  neckline: "collar",
  "neck band": "collar",
  "shoulder yoke": "yoke",
  "chest band": "yoke",
  "color block": "yoke",
  "split": "yoke",
  zipper: "placket",
  "zipper tape": "placket",
  "button placket": "placket",
};

/** Normalize a panel name from untrusted input; null if unrecognized. */
export function normalizePanel(raw: unknown): PanelId | null {
  if (typeof raw !== "string") return null;
  const key = raw.trim().toLowerCase().replace(/[-_]+/g, " ");
  if (PANEL_IDS.has(key)) return key as PanelId;
  return ALIASES[key] ?? null;
}

/** Active panels for a garment + construction. */
export function getPanels(
  garment: GarmentType,
  construction?: GarmentConstruction,
): PanelDef[] {
  const c = resolveConstruction({ garment, construction });
  const out: PanelDef[] = [ALL_PANEL_DEFS.body];
  if (c.sleeves !== "none") out.push(ALL_PANEL_DEFS.sleeves);
  if (c.sleeves !== "none" && c.cuffs !== "none") out.push(ALL_PANEL_DEFS.cuffs);
  if (c.collar === "hood") out.push(ALL_PANEL_DEFS.hood);
  else out.push(ALL_PANEL_DEFS.collar);
  if (c.yoke !== "none") out.push(ALL_PANEL_DEFS.yoke);
  if (c.closure !== "none") out.push(ALL_PANEL_DEFS.placket);
  if (c.hem === "ribbed") out.push(ALL_PANEL_DEFS.waistband);
  if (c.pocket !== "none") out.push(ALL_PANEL_DEFS.pocket);
  if (c.collar === "hood") out.push(ALL_PANEL_DEFS.drawstrings);
  return out;
}

export function hasPanel(
  garment: GarmentType,
  panel: PanelId,
  construction?: GarmentConstruction,
): boolean {
  return getPanels(garment, construction).some((p) => p.id === panel);
}

/** The colors a garment renders with (body color + overrides). */
export interface GarmentColors {
  garmentColor: string;
  panelColors: PanelColors;
}

export function colorsOf(design: DesignState): GarmentColors {
  return { garmentColor: design.garmentColor, panelColors: design.panelColors };
}

/**
 * Effective color of a panel. Drawstrings default to null: they render in the
 * body's seam color rather than as fabric, until explicitly colored.
 */
export function panelColor(colors: GarmentColors, panel: PanelId): string | null {
  if (panel === "body") return colors.garmentColor;
  const override = colors.panelColors[panel];
  if (override) return override;
  return panel === "drawstrings" ? null : colors.garmentColor;
}
