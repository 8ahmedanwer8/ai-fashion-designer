import type {
  DesignState,
  GarmentType,
  GarmentView,
  PanelColors,
  PanelId,
} from "@/lib/types";

/**
 * Garment panels — the structural model of the garment itself.
 *
 * Print areas say WHERE artwork can go; panels say WHAT the garment is made
 * of. Each panel is separately colorable, which is what makes colorways
 * ("black body, cream hood, red cuffs") expressible as data the AI can edit.
 *
 * Single source of truth for: the renderer (garmentSvg), the validator, the
 * system prompt / design snapshot, and the colors UI.
 */

export interface PanelDef {
  id: PanelId;
  label: string;
  /** Words the LLM understands, for the system prompt. */
  description: string;
  /** Views the panel is visible in. */
  views: GarmentView[];
}

const PANELS: Record<GarmentType, PanelDef[]> = {
  tshirt: [
    { id: "body", label: "Body", description: "main torso fabric (the base color)", views: ["front", "back"] },
    { id: "sleeves", label: "Sleeves", description: "both short sleeves", views: ["front", "back"] },
    { id: "collar", label: "Collar", description: "ribbed neckline band", views: ["front", "back"] },
  ],
  hoodie: [
    { id: "body", label: "Body", description: "main torso fabric (the base color)", views: ["front", "back"] },
    { id: "sleeves", label: "Sleeves", description: "both long sleeves", views: ["front", "back"] },
    { id: "cuffs", label: "Cuffs", description: "ribbed sleeve cuffs", views: ["front", "back"] },
    { id: "hood", label: "Hood", description: "the hood", views: ["front", "back"] },
    { id: "waistband", label: "Waistband", description: "ribbed hem at the bottom", views: ["front", "back"] },
    { id: "pocket", label: "Pocket", description: "front kangaroo pocket", views: ["front"] },
    { id: "drawstrings", label: "Drawstrings", description: "hood drawstrings", views: ["front"] },
  ],
};

export const PANEL_IDS: ReadonlySet<string> = new Set<PanelId>([
  "body",
  "sleeves",
  "cuffs",
  "hood",
  "waistband",
  "pocket",
  "drawstrings",
  "collar",
]);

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
  strings: "drawstrings",
  drawstring: "drawstrings",
  "hood strings": "drawstrings",
  laces: "drawstrings",
  neck: "collar",
  neckline: "collar",
  "neck band": "collar",
};

/** Normalize a panel name from untrusted input; null if unrecognized. */
export function normalizePanel(raw: unknown): PanelId | null {
  if (typeof raw !== "string") return null;
  const key = raw.trim().toLowerCase().replace(/[-_]+/g, " ");
  if (PANEL_IDS.has(key)) return key as PanelId;
  return ALIASES[key] ?? null;
}

export function getPanels(garment: GarmentType): PanelDef[] {
  return PANELS[garment];
}

export function hasPanel(garment: GarmentType, panel: PanelId): boolean {
  return PANELS[garment].some((p) => p.id === panel);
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
