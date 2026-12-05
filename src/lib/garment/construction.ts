import type {
  CollarStyle,
  ClosureStyle,
  CuffStyle,
  CustomGarmentPart,
  DesignState,
  FitStyle,
  GarmentConstruction,
  GarmentType,
  HemStyle,
  PocketStyle,
  SleeveCut,
  SleeveLength,
  StitchStyle,
  TrimStyle,
  YokeStyle,
} from "@/lib/types";

/**
 * Parametric garment construction model & presets.
 *
 * Every garment (including the classic T-shirt and Hoodie) is described by the
 * same set of structural parameters: silhouette/fit, sleeves, collar, closure,
 * pockets, hem/cuffs, cut-and-sew yokes, topstitching, trim, and optional
 * clipped custom parts ("garment code").
 *
 * Single source of truth consumed by:
 *   - the parametric SVG renderer (garment/geometry.ts + export/garmentSvg.ts)
 *   - dynamic panels & print areas (agent/panels.ts, agent/printAreas.ts)
 *   - the AI prompt, validator, and action handler
 *   - the manual Construction UI and printable Design Sheet
 */

export const GARMENT_TYPES: GarmentType[] = [
  "tshirt",
  "hoodie",
  "crewneck",
  "longsleeve",
  "polo",
  "jacket",
  "workshirt",
  "tank",
];

export const GARMENT_LABELS: Record<GarmentType, string> = {
  tshirt: "T-Shirt",
  hoodie: "Hoodie",
  crewneck: "Crewneck",
  longsleeve: "Long Sleeve",
  polo: "Polo",
  jacket: "Jacket",
  workshirt: "Workshirt",
  tank: "Tank Top",
};

export const FIT_STYLES: FitStyle[] = ["regular", "boxy", "cropped", "oversized", "athletic"];
export const SLEEVE_LENGTHS: SleeveLength[] = ["none", "short", "three-quarter", "long"];
export const SLEEVE_CUTS: SleeveCut[] = ["set-in", "raglan", "dropped"];
export const COLLAR_STYLES: CollarStyle[] = ["crew", "vneck", "mock", "polo", "camp", "hood"];
export const CLOSURE_STYLES: ClosureStyle[] = ["none", "full-zip", "half-zip", "buttons", "snaps"];
export const POCKET_STYLES: PocketStyle[] = [
  "none",
  "kangaroo",
  "split-kangaroo",
  "chest-left",
  "chest-dual",
  "chest-flap",
  "welt",
];
export const HEM_STYLES: HemStyle[] = ["straight", "ribbed", "curved", "raw"];
export const CUFF_STYLES: CuffStyle[] = ["none", "ribbed", "banded"];
export const YOKE_STYLES: YokeStyle[] = [
  "none",
  "horizontal",
  "v-yoke",
  "western",
  "chest-band",
  "split-vertical",
];
export const STITCH_STYLES: StitchStyle[] = ["none", "single", "double", "flatlock", "piping"];
export const TRIM_STYLES: TrimStyle[] = ["none", "single-stripe", "varsity-double", "contrast-binding"];

export const GARMENT_PRESETS: Record<GarmentType, GarmentConstruction> = {
  tshirt: {
    fit: "regular",
    sleeves: "short",
    sleeveCut: "set-in",
    collar: "crew",
    closure: "none",
    pocket: "none",
    hem: "straight",
    cuffs: "none",
    yoke: "none",
    stitching: { style: "none" },
    trim: { style: "none" },
    customParts: [],
  },
  hoodie: {
    fit: "regular",
    sleeves: "long",
    sleeveCut: "raglan",
    collar: "hood",
    closure: "none",
    pocket: "kangaroo",
    hem: "ribbed",
    cuffs: "ribbed",
    yoke: "none",
    stitching: { style: "none" },
    trim: { style: "none" },
    customParts: [],
  },
  crewneck: {
    fit: "boxy",
    sleeves: "long",
    sleeveCut: "dropped",
    collar: "crew",
    closure: "none",
    pocket: "none",
    hem: "ribbed",
    cuffs: "ribbed",
    yoke: "none",
    stitching: { style: "double" },
    trim: { style: "none" },
    customParts: [],
  },
  longsleeve: {
    fit: "regular",
    sleeves: "long",
    sleeveCut: "set-in",
    collar: "crew",
    closure: "none",
    pocket: "none",
    hem: "straight",
    cuffs: "ribbed",
    yoke: "none",
    stitching: { style: "none" },
    trim: { style: "none" },
    customParts: [],
  },
  polo: {
    fit: "regular",
    sleeves: "short",
    sleeveCut: "set-in",
    collar: "polo",
    closure: "buttons",
    pocket: "none",
    hem: "straight",
    cuffs: "banded",
    yoke: "none",
    stitching: { style: "single" },
    trim: { style: "single-stripe" },
    customParts: [],
  },
  jacket: {
    fit: "boxy",
    sleeves: "long",
    sleeveCut: "set-in",
    collar: "mock",
    closure: "full-zip",
    pocket: "welt",
    hem: "ribbed",
    cuffs: "ribbed",
    yoke: "none",
    stitching: { style: "double" },
    trim: { style: "none" },
    customParts: [],
  },
  workshirt: {
    fit: "boxy",
    sleeves: "short",
    sleeveCut: "dropped",
    collar: "camp",
    closure: "buttons",
    pocket: "chest-flap",
    hem: "straight",
    cuffs: "none",
    yoke: "horizontal",
    stitching: { style: "double" },
    trim: { style: "none" },
    customParts: [],
  },
  tank: {
    fit: "athletic",
    sleeves: "none",
    sleeveCut: "set-in",
    collar: "crew",
    closure: "none",
    pocket: "none",
    hem: "straight",
    cuffs: "none",
    yoke: "none",
    stitching: { style: "none" },
    trim: { style: "contrast-binding" },
    customParts: [],
  },
};

/** Deep-clone a preset so callers can safely store/mutate it. */
export function presetConstruction(garment: GarmentType): GarmentConstruction {
  const base = GARMENT_PRESETS[garment] ?? GARMENT_PRESETS.tshirt;
  return {
    ...base,
    stitching: { ...base.stitching },
    trim: { ...base.trim },
    customParts: [...(base.customParts ?? [])],
  };
}

/**
 * Resolve the effective construction for a design, filling any missing fields
 * from the garment's preset (guarantees backward compatibility with older JSON).
 */
export function resolveConstruction(
  designOrGarment: Pick<DesignState, "garment" | "construction"> | GarmentType,
): GarmentConstruction {
  if (typeof designOrGarment === "string") {
    return presetConstruction(designOrGarment);
  }
  const base = presetConstruction(designOrGarment.garment);
  const c = designOrGarment.construction;
  if (!c) return base;
  return {
    ...base,
    ...c,
    stitching: { ...base.stitching, ...(c.stitching ?? {}) },
    trim: { ...base.trim, ...(c.trim ?? {}) },
    customParts: Array.isArray(c.customParts) ? c.customParts : [],
  };
}

/** Normalize a garment type string from untrusted input. */
export function normalizeGarmentType(raw: unknown): GarmentType | null {
  if (typeof raw !== "string") return null;
  const k = raw.trim().toLowerCase().replace(/[\s_-]+/g, "");
  if (k === "tshirt" || k === "tee" || k === "shirt") return "tshirt";
  if (k === "hoodie" || k === "hoody") return "hoodie";
  if (k === "crewneck" || k === "sweatshirt" || k === "sweater" || k === "pullover") return "crewneck";
  if (k === "longsleeve" || k === "longsleevetee" || k === "ls") return "longsleeve";
  if (k === "polo" || k === "poloshirt") return "polo";
  if (k === "jacket" || k === "bomber" || k === "varsity" || k === "zipup" || k === "trackjacket" || k === "windbreaker") return "jacket";
  if (k === "workshirt" || k === "chorejacket" || k === "overshirt" || k === "buttonup" || k === "buttondown" || k === "campshirt") return "workshirt";
  if (k === "tank" || k === "tanktop" || k === "singlet" || k === "sleeveless" || k === "vest") return "tank";
  return null;
}

/**
 * Validate an SVG path `d` attribute for custom garment parts.
 * Permits only standard SVG path commands and numbers — no scripts, quotes,
 * or attribute-injection characters.
 */
export function isSafeSvgPath(d: unknown): d is string {
  if (typeof d !== "string") return false;
  const trimmed = d.trim();
  if (trimmed.length < 4 || trimmed.length > 2000) return false;
  // Must start with M or m and contain only path commands, numbers, spaces, commas, dots, +/-.
  return /^[Mm]\s*[-+.\d\s,MmLlHhVvCcSsQqTtAaZz]+$/.test(trimmed);
}

/** Compact one-line summary of construction (for prompts & design sheet). */
export function summarizeConstruction(c: GarmentConstruction): string {
  const parts: string[] = [
    `fit:${c.fit}`,
    `sleeves:${c.sleeves}${c.sleeves !== "none" ? `(${c.sleeveCut})` : ""}`,
    `collar:${c.collar}`,
  ];
  if (c.closure !== "none") parts.push(`closure:${c.closure}`);
  if (c.pocket !== "none") parts.push(`pocket:${c.pocket}`);
  if (c.hem !== "straight") parts.push(`hem:${c.hem}`);
  if (c.cuffs !== "none") parts.push(`cuffs:${c.cuffs}`);
  if (c.yoke !== "none") parts.push(`yoke:${c.yoke}`);
  if (c.stitching.style !== "none") {
    parts.push(`stitching:${c.stitching.style}${c.stitching.color ? `(${c.stitching.color})` : ""}`);
  }
  if (c.trim.style !== "none") {
    parts.push(`trim:${c.trim.style}${c.trim.color ? `(${c.trim.color})` : ""}`);
  }
  if (c.hardwareColor) parts.push(`hardware:${c.hardwareColor}`);
  if (c.customParts?.length) {
    parts.push(`customParts:[${c.customParts.map((p: CustomGarmentPart) => `${p.id}(${p.kind},${p.view})`).join(", ")}]`);
  }
  return parts.join(", ");
}
