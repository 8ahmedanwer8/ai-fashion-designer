import type {
  Colorway,
  CustomGarmentPart,
  DesignElement,
  DesignState,
  GarmentConstruction,
  GarmentType,
  GarmentView,
  PanelColors,
} from "@/lib/types";
import { normalizePanel } from "@/lib/agent/panels";
import { normalizeFont } from "@/lib/fonts/registry";
import {
  CLOSURE_STYLES,
  COLLAR_STYLES,
  CUFF_STYLES,
  FIT_STYLES,
  HEM_STYLES,
  isSafeSvgPath,
  normalizeGarmentType,
  POCKET_STYLES,
  presetConstruction,
  SLEEVE_CUTS,
  SLEEVE_LENGTHS,
  STITCH_STYLES,
  TRIM_STYLES,
  YOKE_STYLES,
} from "@/lib/garment/construction";
import type { DesignFile } from "./exportJson";

/**
 * Parse + validate an imported project file. Accepts either the versioned
 * `DesignFile` wrapper or a bare `DesignState` object (lenient on purpose).
 * Throws a descriptive error if the shape is invalid.
 */
export function parseDesignFile(raw: string): DesignState {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error("File is not valid JSON.");
  }

  const design = unwrapDesign(data);
  return validateDesign(design);
}

function unwrapDesign(data: unknown): unknown {
  if (data && typeof data === "object" && "design" in data) {
    return (data as DesignFile).design;
  }
  return data;
}

function validateDesign(value: unknown): DesignState {
  if (!value || typeof value !== "object") {
    throw new Error("Design data is missing or malformed.");
  }
  const d = value as Record<string, unknown>;

  const garment = normalizeGarmentType(d.garment);
  if (!garment) {
    throw new Error(`Invalid garment type: ${String(d.garment)}`);
  }

  const view = d.view;
  if (view !== "front" && view !== "back") {
    throw new Error(`Invalid view: ${String(view)}`);
  }

  if (typeof d.garmentColor !== "string") {
    throw new Error("Missing garmentColor.");
  }

  if (!Array.isArray(d.elements)) {
    throw new Error("elements must be an array.");
  }

  const elements = d.elements.map((el, i) => validateElement(el, i));

  return {
    garment,
    view: view as GarmentView,
    ...(d.construction ? { construction: parseConstruction(d.construction, garment) } : {}),
    garmentColor: d.garmentColor,
    // Older files predate panels/colorways: default to none.
    panelColors: parsePanelColors(d.panelColors),
    colorways: Array.isArray(d.colorways)
      ? d.colorways.flatMap((c, i) => parseColorway(c, i))
      : [],
    elements,
  };
}

function parseConstruction(value: unknown, garment: GarmentType): GarmentConstruction {
  const base = presetConstruction(garment);
  if (!value || typeof value !== "object") return base;
  const c = value as Record<string, unknown>;
  const pick = <T extends string>(val: unknown, allowed: readonly T[], fallback: T): T =>
    typeof val === "string" && (allowed as readonly string[]).includes(val) ? (val as T) : fallback;

  const stRaw = c.stitching && typeof c.stitching === "object" ? (c.stitching as Record<string, unknown>) : {};
  const trRaw = c.trim && typeof c.trim === "object" ? (c.trim as Record<string, unknown>) : {};

  const customParts: CustomGarmentPart[] = Array.isArray(c.customParts)
    ? c.customParts.flatMap((p, i): CustomGarmentPart[] => {
        if (!p || typeof p !== "object") return [];
        const obj = p as Record<string, unknown>;
        if (!isSafeSvgPath(obj.path)) return [];
        const kind = obj.kind === "panel" || obj.kind === "stitch" || obj.kind === "trim" ? obj.kind : "panel";
        const view = obj.view === "front" || obj.view === "back" || obj.view === "both" ? obj.view : "front";
        const clipTo =
          obj.clipTo === "torso" || obj.clipTo === "sleeves" || obj.clipTo === "garment" || obj.clipTo === "none"
            ? obj.clipTo
            : "torso";
        return [
          {
            id: typeof obj.id === "string" && obj.id ? obj.id : `part_${i}`,
            name: typeof obj.name === "string" && obj.name ? obj.name : `Part ${i + 1}`,
            kind,
            view,
            clipTo,
            path: obj.path.trim(),
            ...(typeof obj.color === "string" ? { color: obj.color } : {}),
            ...(typeof obj.strokeWidth === "number" ? { strokeWidth: obj.strokeWidth } : {}),
            ...(typeof obj.dashed === "boolean" ? { dashed: obj.dashed } : {}),
          },
        ];
      })
    : [];

  return {
    fit: pick(c.fit, FIT_STYLES, base.fit),
    sleeves: pick(c.sleeves, SLEEVE_LENGTHS, base.sleeves),
    sleeveCut: pick(c.sleeveCut, SLEEVE_CUTS, base.sleeveCut),
    collar: pick(c.collar, COLLAR_STYLES, base.collar),
    closure: pick(c.closure, CLOSURE_STYLES, base.closure),
    pocket: pick(c.pocket, POCKET_STYLES, base.pocket),
    hem: pick(c.hem, HEM_STYLES, base.hem),
    cuffs: pick(c.cuffs, CUFF_STYLES, base.cuffs),
    yoke: pick(c.yoke, YOKE_STYLES, base.yoke),
    stitching: {
      style: pick(stRaw.style, STITCH_STYLES, base.stitching.style),
      ...(typeof stRaw.color === "string" ? { color: stRaw.color } : {}),
    },
    trim: {
      style: pick(trRaw.style, TRIM_STYLES, base.trim.style),
      ...(typeof trRaw.color === "string" ? { color: trRaw.color } : {}),
    },
    ...(typeof c.hardwareColor === "string" ? { hardwareColor: c.hardwareColor } : {}),
    customParts,
  };
}

function parsePanelColors(value: unknown): PanelColors {
  const out: PanelColors = {};
  if (!value || typeof value !== "object") return out;
  for (const [key, color] of Object.entries(value as Record<string, unknown>)) {
    const panel = normalizePanel(key);
    if (panel && panel !== "body" && typeof color === "string") out[panel] = color;
  }
  return out;
}

function parseColorway(value: unknown, index: number): Colorway[] {
  if (!value || typeof value !== "object") return [];
  const c = value as Record<string, unknown>;
  if (typeof c.garmentColor !== "string") return [];
  return [
    {
      id: typeof c.id === "string" ? c.id : `colorway_imported_${index}`,
      name: typeof c.name === "string" ? c.name : `Colorway ${index + 1}`,
      garmentColor: c.garmentColor,
      panelColors: parsePanelColors(c.panelColors),
    },
  ];
}

function validateElement(value: unknown, index: number): DesignElement {
  if (!value || typeof value !== "object") {
    throw new Error(`Element #${index} is malformed.`);
  }
  const el = value as Record<string, unknown>;

  const num = (k: string, fallback: number): number =>
    typeof el[k] === "number" ? (el[k] as number) : fallback;
  const str = (k: string, fallback: string): string =>
    typeof el[k] === "string" ? (el[k] as string) : fallback;

  const view = el.view === "back" ? "back" : "front";
  const base = {
    id: str("id", `imported_${index}_${Date.now()}`),
    view: view as GarmentView,
    x: num("x", 0),
    y: num("y", 0),
    width: num("width", 100),
    height: num("height", 100),
    zIndex: num("zIndex", index + 1),
    ...(typeof el.rotation === "number" && el.rotation ? { rotation: el.rotation as number } : {}),
    ...(el.technique === "embroidery" ? { technique: "embroidery" as const } : {}),
    ...(Array.isArray(el.threads)
      ? { threads: (el.threads as unknown[]).filter((t): t is string => typeof t === "string").slice(0, 24) }
      : {}),
  };

  if (el.type === "image") {
    if (typeof el.src !== "string") {
      throw new Error(`Image element #${index} missing src.`);
    }
    return {
      ...base,
      type: "image",
      src: el.src,
      name: str("name", "Imported image"),
      ...(typeof el.originalSrc === "string" ? { originalSrc: el.originalSrc } : {}),
      ...(typeof el.printSrc === "string" ? { printSrc: el.printSrc } : {}),
    };
  }

  // default to text
  return {
    ...base,
    type: "text",
    text: str("text", "TEXT"),
    ...(normalizeFont(el.font) ? { font: normalizeFont(el.font)! } : {}),
    fontSize: num("fontSize", 32),
    color: str("color", "#ffffff"),
    fontWeight: num("fontWeight", 700),
    letterSpacing: num("letterSpacing", 0.02),
    textAlign:
      el.textAlign === "left" || el.textAlign === "right"
        ? (el.textAlign as "left" | "right")
        : "center",
  };
}

/** Read a File (from an <input type=file>) and parse it into a DesignState. */
export function readDesignFile(file: File): Promise<DesignState> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        resolve(parseDesignFile(reader.result as string));
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = () => reject(new Error("Could not read file."));
    reader.readAsText(file);
  });
}
